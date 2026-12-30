"""PV-Prognose und PV-Ueberschuss: Tage, Rest von heute, Bedingungen, Meldung."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel.const import DOMAIN
from custom_components.home_panel.surplus import by_day, rest_of_day

TZ = ZoneInfo("Europe/Berlin")


def at(day, hour, minute=0):
    return datetime(2026, 6, day, hour, minute, tzinfo=TZ)


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def sun(hass, freezer, hass_storage, monkeypatch):
    await hass.config.async_set_time_zone("Europe/Berlin")
    freezer.move_to(at(10, 11).astimezone(ZoneInfo("UTC")))
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)

    class Sun:
        hours = [(at(d, h), 1.0) for d in (10, 11) for h in range(8, 20)]
        need, soc, push = 10.0, 95, []
        prefs = {
            "energy_sources": [{"type": "battery", "stat_soc": "sensor.soc", "capacity": 12.8}],
            "device_consumption": [{"stat_consumption": "sensor.x", "stat_rate": "sensor.spueler", "name": "Geschirrspüler"}],
        }

        def show(self, watt="0"):
            hass.states.async_set("sensor.soc", str(self.soc))
            hass.states.async_set("sensor.spueler", watt, {"unit_of_measurement": "W"})

        async def wait(self, minutes=1):
            for _ in range(minutes):
                freezer.tick(timedelta(minutes=1))
                async_fire_time_changed(hass, dt_util.utcnow())
                await hass.async_block_till_done(wait_background_tasks=True)

        async def rule(self, **values):
            hass.data[DOMAIN]["config"]["surplus"] = values
            await self.wait()

        def state(self):
            return hass.data[DOMAIN]["surplus"].describe()

    s = Sun()
    s.push = []
    battery = hass.data[DOMAIN]["battery"]

    async def forecast():
        return s.hours

    async def average(days):
        if s.need is None:
            raise RuntimeError("Recorder startet noch")
        return s.need, 28

    async def manager(_hass):
        return type("M", (), {"data": s.prefs})

    async def notify(call):
        s.push.append(call.data["message"])

    monkeypatch.setattr(battery, "read_forecast", forecast)
    monkeypatch.setattr(battery, "read_average", average)
    monkeypatch.setattr("homeassistant.components.energy.data.async_get_manager", manager)
    hass.services.async_register("notify", "mobile_app_t", notify)
    s.show()
    return s


async def test_days_and_rest(hass):
    await hass.config.async_set_time_zone("Europe/Berlin")
    hours = [(at(d, h), 0.5) for d in (9, 10, 11) for h in range(8, 20)] + [(at(12, h), 0.5) for h in range(8, 12)]
    assert by_day(hours, date(2026, 6, 10)) == [["2026-06-10", 6.0], ["2026-06-11", 6.0]]      # gestern und der halbe Tag fehlen
    left, power = rest_of_day(hours, at(10, 18, 30))
    assert (left, power) == (0.75, 500)                       # halbe Stunde von 18 Uhr und die ganze ab 19 Uhr
    half = [(at(10, 18), 0.2), (at(10, 18, 30), 0.3)]         # halbstuendliche Prognose
    assert rest_of_day(half, at(10, 18))[1] == 500
    assert rest_of_day(hours, at(10, 23)) == (0, 0)


async def test_forecast_without_rule(sun):
    await sun.wait()
    s = sun.state()
    assert s["days"] == [["2026-06-10", 12.0], ["2026-06-11", 12.0]] and s["need"] == 10 and "checks" not in s
    sun.need = None                                           # Statistik fehlt: Prognose bleibt
    await sun.wait()
    assert len(sun.state()["days"]) == 2 and sun.state()["need"] is None
    sun.hours = []
    await sun.wait()
    assert sun.state() == {"days": []}


async def test_surplus_comes_and_goes(sun):
    await sun.rule(on=True, devices=["sensor.spueler"], phones=["mobile_app_t"])
    assert sun.state()["soon"] and not sun.state()["on"]      # erst nach fuenf Minuten
    await sun.wait(6)
    assert sun.state()["on"] and sun.push == ["Guter Zeitpunkt für: Geschirrspüler."]
    sun.soc = 88                                              # gelockerte Grenze
    sun.show()
    await sun.wait()
    assert sun.state()["on"]
    sun.show("1900")                                          # Geraet laeuft: Strom ist verplant
    await sun.wait()
    assert not sun.state()["on"] and sun.state()["running"] == ["Geschirrspüler"]
    sun.soc = 95
    sun.show("2")
    await sun.wait(25)
    assert not sun.state()["on"]                              # Nachlauf
    await sun.wait(14)
    assert sun.state()["on"] and len(sun.push) == 1           # hoechstens eine Meldung am Tag


@pytest.mark.parametrize(("change", "check"), [({"soc": 89}, "soc"), ({"soc": "unavailable"}, "soc"), ({"need": 30.0}, "left"), ({"need": None}, "left")])
async def test_not_enough(sun, change, check):
    for key, value in change.items():
        setattr(sun, key, value)
    sun.show()
    await sun.rule(on=True)
    await sun.wait(8)
    s = sun.state()
    assert not s["on"] and s["checks"][check] is False and sum(v is False for v in s["checks"].values()) == 1


async def test_dead_plug_and_no_battery(sun):
    """Steckdose nicht erreichbar gilt als aus, ohne Speicher zaehlt nur die Sonne."""
    sun.show("unavailable")
    sun.prefs = {"energy_sources": [], "device_consumption": []}
    await sun.rule(on=True, devices=["sensor.spueler"])
    await sun.wait(6)
    assert sun.state()["on"] and sun.state()["checks"]["soc"] is None
    await sun.rule(on=False)
    assert "on" not in sun.state()


async def test_save(sun, hass, hass_ws_client):
    ws = await hass_ws_client(hass)
    for i, (value, ok) in enumerate([({"on": True, "soc": 80}, True), ({"soc": 101}, False), ({"phones": ["persistent_notification"]}, False), ({"devices": ["switch.x"]}, False)], 1):
        await ws.send_json({"id": i, "type": "home_panel/config/save", "config": {"surplus": value}})
        assert (await ws.receive_json())["success"] is ok
