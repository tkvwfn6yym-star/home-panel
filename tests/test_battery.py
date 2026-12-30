"""Akku nach Prognose: Entscheidung, Steuerung und Rueckgabe, mit nachgestellter Solarbank.

Die Solarbank verhaelt sich hier wie die offizielle Anker-Integration 1.6.0: Leistung und Richtung
gibt es nur im Modus third_party_control, das Vorzeichen kommt von der Richtung, 0 W gilt als "charge".
"""

from datetime import datetime, timedelta

import pytest
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel.battery import statistic_ids
from custom_components.home_panel.const import DOMAIN

DOM = {"operating_mode": "select", "battery_power_direction": "select", "battery_power_setpoint": "number"}


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def bank(hass, freezer, hass_storage, monkeypatch):
    await hass.config.async_set_time_zone("Europe/Berlin")
    hass.config.latitude, hass.config.longitude = 52.5, 13.4
    freezer.move_to("2026-12-15 10:00:00+00:00")          # 11 Uhr, hell
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    anker = MockConfigEntry(domain="anker_solix_official")
    anker.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=anker.entry_id, identifiers={("anker_solix_official", "x")})
    ids = {
        k: er.async_get(hass).async_get_or_create(
            DOM.get(k, "sensor"), "anker_solix_official", k, device_id=device.id, config_entry=anker, translation_key=k
        ).entity_id
        for k in (*DOM, "battery_soc", "load_power", "grid_export_power")
    }

    class Bank:
        mode, signed, soc, load, export, log = "self_consumption", 0, 16, 300, 0, []
        flow = None                       # gewaehlte Richtung, solange 0 W anliegt
        deaf = False                      # nimmt keine Befehle an

        def show(self):
            on = self.mode == "third_party_control"
            hass.states.async_set(ids["operating_mode"], self.mode)
            hass.states.async_set(ids["battery_power_setpoint"], str(abs(self.signed)) if on else "unavailable")
            hass.states.async_set(ids["battery_power_direction"], self.direction() if on else "unavailable")
            for k, v in (("battery_soc", self.soc), ("load_power", self.load), ("grid_export_power", self.export)):
                hass.states.async_set(ids[k], str(v))

        def direction(self):
            return "discharge" if self.signed > 0 else self.flow or "charge" if not self.signed else "charge"

        async def wait(self, seconds=60):
            for _ in range(max(1, seconds // 10)):
                freezer.tick(timedelta(seconds=10))
                async_fire_time_changed(hass, dt_util.utcnow())
                await hass.async_block_till_done(wait_background_tasks=True)

        async def rule(self, **values):
            hass.data[DOMAIN]["config"]["battery"] = values
            await self.wait()

        def state(self):
            return manager.describe()

    b = Bank()
    b.log, b.freezer, b.ids, b.entry, b.forecast, b.need = [], freezer, ids, entry, {"2026-12-15": 2.3, "2026-12-16": 2.0}, 13.0
    manager = b.manager = hass.data[DOMAIN]["battery"]

    async def select(call):
        b.log.append(call.data["option"])
        if b.deaf:
            return
        if call.data["entity_id"] == ids["operating_mode"]:
            b.mode = call.data["option"]
        else:
            b.flow = call.data["option"]
            b.signed = abs(b.signed) * (1 if b.flow == "discharge" else -1)
        b.show()

    async def number(call):
        assert b.mode == "third_party_control"
        way, value = b.direction(), int(call.data["value"])
        b.log.append((way, value))
        if not b.deaf:
            b.signed, b.flow = value * (1 if way == "discharge" else -1), None
        b.show()

    hass.services.async_register("select", "select_option", select)
    hass.services.async_register("number", "set_value", number)

    async def forecast():
        return [(dt_util.as_utc(datetime.fromisoformat(d).replace(hour=12, tzinfo=dt_util.get_default_time_zone())), v) for d, v in b.forecast.items()]

    async def capacity():
        return 12.8

    async def average(days):
        return b.need, 28

    monkeypatch.setattr(manager, "_read_forecast", forecast)
    monkeypatch.setattr(manager, "_read_average", average)
    monkeypatch.setattr(manager, "_capacity", capacity)
    b.show()
    return b


async def test_off_and_watch_touch_nothing(bank):
    await bank.wait(120)
    assert bank.log == [] and bank.state() == {"found": True}
    await bank.rule(mode="watch")
    s = bank.state()
    assert bank.log == [] and (s["want"], s["reason"], s["day"], s["forecast"], s["need"]) == ("save", "low", "heute", 2.3, 13.0)


async def test_throttles_and_releases(bank):
    """Wenig Sonne: 100 W. Regel aus: zurueck auf Eigenverbrauch."""
    await bank.rule(mode="on")
    assert bank.mode == "third_party_control" and bank.signed == 100
    assert bank.log == ["third_party_control", "discharge", ("discharge", 100)]      # nie ein Ladebefehl
    await bank.wait(300)
    assert len(bank.log) == 3 and bank.state()["power"] == 100                       # danach Ruhe
    await bank.rule(mode="off")
    assert bank.mode == "self_consumption"
    await bank.wait(120)
    assert len(bank.log) == 4 and bank.state() == {"found": True}


async def test_sun_means_full_power(bank):
    bank.forecast = {"2026-12-15": 13.0, "2026-12-16": 2.0}
    await bank.rule(mode="on")
    assert bank.log == [] and bank.state()["reason"] == "sun"
    bank.freezer.move_to("2026-12-15 16:00:00+00:00")      # nach Sonnenuntergang zaehlt morgen
    await bank.wait()
    assert bank.state()["day"] == "morgen" and bank.signed == 100
    bank.forecast["2026-12-16"] = 20
    await bank.wait()
    assert bank.mode == "self_consumption"


async def test_band(bank):
    """Zwischen 60 und 80 % bleibt es bei der Richtung, aus der man kommt."""
    seen = []
    await bank.rule(mode="on")
    for soc in (59, 70, 79, 80, 70, 61, 60, 70, 80):
        bank.soc = soc
        bank.show()
        await bank.wait()
        seen.append(bank.state()["want"])
    assert seen == ["save", "save", "save", "full", "full", "full", "save", "save", "full"]


async def test_dynamic(bank):
    """Speicher ueber 25 % und Sonne der naechsten 24 Stunden, auf 24 Stunden verteilt."""
    bank.load = 900
    bank.soc = 60                                         # 35 % von 12,8 = 4,48 kWh, dazu 2,3 kWh Sonne um 12 Uhr
    bank.show()
    await bank.rule(mode="on", style="dyn")
    s = bank.state()
    assert (s["store"], s["sun"], s["reason"], s["limit"]) == (4.5, 2.3, "share", 280) and bank.signed == 280
    bank.soc = 25                                         # Mindestladestand: nur noch das Minimum
    bank.show()
    await bank.wait()
    assert bank.state()["reason"] == "min" and bank.signed == 50
    bank.forecast = {"2026-12-15": 20}                    # auch bei guter Prognose erst wieder laden
    await bank.wait()
    assert bank.signed == 50
    bank.soc = 26
    bank.show()
    await bank.wait()
    assert bank.mode == "self_consumption" and bank.state()["reason"] == "sun"


async def test_dynamic_enough(bank):
    """Reicht es fuer den Tag: volle Leistung, mit 10 % Abstand beim Zurueckschalten."""
    bank.load, bank.need, seen = 900, 10.0, []
    bank.soc = 80
    bank.show()
    await bank.rule(mode="on", style="dyn", least=0)
    for soc in (84, 86, 80, 78, 74, 80):                  # verfuegbar: 9,85 / 10,1 / 9,3 / 9,1 / 8,6 / 9,3 kWh
        bank.soc = soc
        bank.show()
        await bank.wait()
        seen.append(bank.state()["want"])
    assert seen == ["save", "full", "full", "full", "save", "save"]
    bank.soc = 20
    bank.show()
    await bank.wait()
    assert bank.signed == 0


async def test_follows_load_down(bank):
    """Weniger Verbrauch als die Grenze: Es geht nichts ins Netz, auch nicht beim Wiederanstieg geladen."""
    await bank.rule(mode="on", limit=400)
    assert bank.signed == 300
    bank.load = 120
    bank.show()
    await bank.wait()
    assert bank.signed == 120
    bank.load = 0
    bank.show()
    await bank.wait()
    assert bank.signed == 0
    n = len(bank.log)
    await bank.wait(120)
    assert len(bank.log) == n
    bank.load = 900
    bank.show()
    await bank.wait()
    assert bank.signed == 400 and not any(x[0] == "charge" and x[1] for x in bank.log if isinstance(x, tuple))
    bank.export = 100
    bank.show()
    await bank.wait(30)
    assert bank.signed == 300
    bank.export = 0


async def test_old_charge_value(bank):
    """Steht von frueher noch ein Ladewert in der Solarbank, wird er sofort klein und dann umgedreht."""
    bank.signed = -1500
    await bank.rule(mode="on")
    assert bank.log == ["third_party_control", ("charge", 100), "discharge"] and bank.signed == 100


async def test_by_hand_pauses(bank):
    await bank.rule(mode="on")
    bank.mode = "custom_mode"
    bank.show()
    n = len(bank.log)
    await bank.wait(300)
    assert bank.state()["paused"] and len(bank.log) == n and bank.mode == "custom_mode"
    bank.manager.async_resume()
    await bank.wait()
    assert bank.mode == "third_party_control" and not bank.state()["paused"]
    bank.mode = "custom_mode"
    bank.show()
    await bank.wait()
    assert bank.state()["paused"]
    bank.freezer.move_to("2026-12-16 08:00:00+00:00")      # naechster Tag
    await bank.wait()
    assert bank.mode == "third_party_control"


async def test_missing_values(hass, bank):
    """Ohne Prognose bleibt es beim letzten Stand, ohne Solarbank passiert nichts."""
    bank.forecast = {}
    await bank.rule(mode="on")
    assert bank.log == [] and bank.state()["reason"] == "forecast"
    hass.states.async_set(bank.ids["battery_soc"], "unavailable")
    await bank.wait()
    assert bank.log == [] and bank.state()["reason"] == "offline"


async def test_reports_deaf_bank(bank):
    bank.deaf = True
    await bank.rule(mode="on")
    await bank.wait(200)
    assert "übernimmt den Modus nicht" in bank.state()["error"]


async def test_unload_gives_back(hass, bank):
    await bank.rule(mode="on")
    assert await hass.config_entries.async_unload(bank.entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert bank.mode == "self_consumption"


async def test_schema(hass, bank, hass_ws_client):
    ws = await hass_ws_client(hass)
    for rule, ok in (({"mode": "on", "low": 50}, True), ({"low": 80, "high": 80}, False), ({"high": 60}, False), ({"limit": 10}, False), ({"style": "dyn", "min": 25, "least": 0}, True), ({"style": "x"}, False)):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"battery": rule}})
        assert (await ws.receive_json())["success"] is ok, rule
    await ws.send_json_auto_id({"type": "home_panel/battery/resume"})
    assert (await ws.receive_json())["success"]


def test_statistic_ids():
    old = {"energy_sources": [{"type": "grid", "flow_from": [{"stat_energy_from": "i"}], "flow_to": [{"stat_energy_to": "e"}]}]}
    new = {"energy_sources": [{"type": "grid", "stat_energy_from": "i", "stat_energy_to": "e"},
                              {"type": "solar", "stat_energy_from": "s"},
                              {"type": "battery", "stat_energy_from": "d", "stat_energy_to": "c"}, {"type": "gas", "stat_energy_from": "g"}]}
    assert statistic_ids(old) == ({"i"}, {"e"}) and statistic_ids(new) == ({"i", "s", "d"}, {"e", "c"})
