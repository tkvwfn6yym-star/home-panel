"""Wandpanel: Bildschirm bei Bewegung ein, danach aus, nachts, Rauchalarm, Probe."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel import tablet
from custom_components.home_panel.const import DOMAIN
from custom_components.home_panel.tablet import in_window

TZ = ZoneInfo("Europe/Berlin")
MOVE, SCREEN, LEVEL = "binary_sensor.terminal", "switch.tablet_bildschirm", "number.tablet_helligkeit"


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def wall(hass, freezer, hass_storage):
    await hass.config.async_set_time_zone("Europe/Berlin")
    freezer.move_to(datetime(2026, 6, 10, 12, 0, tzinfo=TZ))
    other = MockConfigEntry(domain="fully_kiosk")
    other.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=other.entry_id, identifiers={("fully_kiosk", "abc")})
    registry = er.async_get(hass)
    for domain, key, name in (("switch", "screenOn", "tablet_bildschirm"), ("number", "screensaverBrightness", "tablet_schoner"), ("number", "screenBrightness", "tablet_helligkeit")):
        registry.async_get_or_create(domain, "fully_kiosk", f"abc-{key}", suggested_object_id=name, device_id=device.id, config_entry=other)
    hass.states.async_set(SCREEN, "on")
    hass.states.async_set(MOVE, "off")
    hass.states.async_set(LEVEL, "50", {"min": 0, "max": 255})
    calls = []

    async def switch(call):
        calls.append(call.service)
        hass.states.async_set(call.data["entity_id"], "on" if call.service == "turn_on" else "off")

    async def number(call):
        assert call.data["entity_id"] == LEVEL
        calls.append(call.data["value"])

    hass.services.async_register("switch", "turn_on", switch)
    hass.services.async_register("switch", "turn_off", switch)
    hass.services.async_register("number", "set_value", number)
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)

    class Wall:
        manager = hass.data[DOMAIN]["tablet"]

        async def settle(self):
            await hass.async_block_till_done(wait_background_tasks=True)

        async def wait(self, minutes=0.0):
            for _ in range(max(1, round(minutes * 3))):
                freezer.tick(timedelta(seconds=20))
                async_fire_time_changed(hass, dt_util.utcnow())
                await self.settle()

        async def rule(self, **values):
            hass.data[DOMAIN]["config"]["tablet"] = {"on": True, "sensors": [MOVE], "screen": SCREEN, **values}
            await self.wait()

        async def move(self, state="on"):
            hass.states.async_set(MOVE, state)
            await self.settle()

        def new(self):
            out = list(calls)
            calls.clear()
            return out

    w = Wall()
    w.entry = entry
    yield w
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)


def test_window():
    t = datetime.strptime
    assert in_window(t("23:00", "%H:%M").time(), "22:30", "06:00") and in_window(t("05:59", "%H:%M").time(), "22:30", "06:00")
    assert not in_window(t("06:00", "%H:%M").time(), "22:30", "06:00") and not in_window(t("12:00", "%H:%M").time(), "12:00", "12:00")


async def test_motion_and_off(hass, wall):
    """Nach der Wartezeit aus, bei neuer Bewegung sofort ein, waehrend Bewegung bleibt er an."""
    await wall.rule(off=2)
    await wall.wait(1)
    assert wall.new() == []
    await wall.wait(1.4)
    assert wall.new() == ["turn_off"] and wall.manager.describe()["dark"]
    await wall.wait(10)
    assert wall.new() == []
    await wall.move()
    assert wall.new() == ["turn_on"] and not wall.manager.describe()["dark"]
    await wall.wait(10)                      # es ist noch jemand da
    assert wall.new() == []
    await wall.move("off")
    await wall.wait(1.6)
    assert wall.new() == []
    wall.manager.async_touch(True)           # Beruehrung verlaengert
    await wall.wait(1.6)
    assert wall.new() == []
    await wall.wait(1)
    assert wall.new() == ["turn_off"]


async def test_wait_starts_on_enable(hass, wall):
    """Eine alte Bewegung zaehlt nicht: nach dem Einschalten laeuft erst die volle Wartezeit."""
    await wall.wait(30)
    await wall.rule(off=5)
    await wall.wait(4)
    assert hass.states.get(SCREEN).state == "on"
    await wall.wait(2)
    assert hass.states.get(SCREEN).state == "off"


async def test_off_by_hand(hass, wall):
    """Von Hand aus: bleibt aus bis zur naechsten Bewegung. Von Hand ein: neue Wartezeit."""
    await wall.rule()                        # Bildschirm aus nach: nie
    hass.states.async_set(SCREEN, "off")
    await wall.wait(5)
    assert wall.new() == []
    await wall.move()
    assert wall.new() == ["turn_on"]
    await wall.move("off")
    await wall.rule(off=2)
    await wall.wait(3)
    assert wall.new() == ["turn_off"]
    hass.states.async_set(SCREEN, "on")
    await wall.wait(1.4)
    assert wall.new() == [] and not wall.manager.describe()["dark"]
    await wall.wait(1)
    assert wall.new() == ["turn_off"]


async def test_never_locked_out(hass, wall):
    """Melder faellt aus, Funktion oder Schalter wird ausgeschaltet: Bildschirm kommt zurueck."""
    await wall.rule(off=1)
    await wall.wait(1.4)
    assert wall.new() == ["turn_off"]
    await wall.move("unavailable")
    await wall.wait(0.4)
    assert wall.new() == ["turn_on"]
    await wall.move("off")
    for change in ({"on": False}, {"power": False}):
        await wall.rule(off=1)
        await wall.wait(1.4)
        assert wall.new() == ["turn_off"]
        await wall.rule(off=1, **change)
        assert wall.new() == ["turn_on"], change


async def test_night_off(hass, wall, freezer):
    """Nachts weckt Bewegung nicht, morgens geht der Bildschirm wieder an."""
    await wall.rule(night="aus")
    freezer.move_to(datetime(2026, 6, 10, 22, 31, tzinfo=TZ))
    await wall.wait(1)
    assert wall.new() == ["turn_off"]
    await wall.move()
    await wall.move("off")
    await wall.wait(3)
    assert wall.new() == []
    hass.states.async_set(SCREEN, "on")      # am Geraet eingeschaltet
    await wall.wait(1)
    assert wall.new() == []
    await wall.wait(1.4)
    assert wall.new() == ["turn_off"]
    hass.states.async_set("binary_sensor.rauch", "on", {"device_class": "smoke"})
    await wall.wait(0.4)
    assert wall.new() == ["turn_on"]
    hass.states.async_set("binary_sensor.rauch", "off", {"device_class": "smoke"})
    await wall.wait(3)
    assert wall.new() == ["turn_off"]
    freezer.move_to(datetime(2026, 6, 11, 6, 0, 1, tzinfo=TZ))
    await wall.wait()
    assert wall.new() == ["turn_on"]


async def test_night_dim(hass, wall, freezer):
    """Nachts gedimmt, danach und beim Ausschalten wieder hell. Nur die richtige Helligkeit."""
    await wall.rule(night="dunkel", bright=20, dim=4)
    assert wall.new() == [51]
    freezer.move_to(datetime(2026, 6, 10, 22, 31, tzinfo=TZ))
    await wall.wait(2)
    assert wall.new() == [10]
    await wall.rule(night="gleich", bright=20, dim=4)
    assert wall.new() == [51]
    await wall.wait(2)
    assert wall.new() == []


async def test_failure_and_remove(hass, wall):
    """Tablet antwortet nicht: spaeter erneut. Loeschen laesst keinen dunklen Bildschirm zurueck."""
    async def broken(call):
        raise RuntimeError("Tablet nicht erreichbar")

    good = hass.services.async_services_for_domain("switch")["turn_off"].job.target
    hass.services.async_register("switch", "turn_off", broken)
    await wall.rule(off=1)
    await wall.wait(2)
    assert not wall.manager.describe()["dark"]
    hass.services.async_register("switch", "turn_off", good)
    await wall.wait()
    assert wall.new() == ["turn_off"]
    await wall.manager.async_remove()
    assert wall.new() == ["turn_on"]


async def test_websocket(hass, wall, hass_ws_client, hass_admin_user, monkeypatch):
    """Einstellungen pruefen, Beruehrung, Probe."""
    monkeypatch.setattr(tablet, "TEST_SECONDS", 0)
    ws = await hass_ws_client(hass)

    async def send(nr, **msg):
        await ws.send_json({"id": nr, **msg})
        return await ws.receive_json()

    good = {"on": True, "sensors": [MOVE], "screen": SCREEN, "client": "", "power": True, "wake": True, "saver": 2, "off": 5, "night": "aus", "from": "23:00", "to": "05:30", "bright": 20, "dim": 5, "smoke": True}
    assert (await send(1, type="home_panel/config/save", config={"tablet": good}))["success"]
    for nr, bad in enumerate(({"from": "25:00"}, {"screen": "light.x"}, {"sensors": ["switch.x"]}, {"dim": 0}, {"night": "x"}, {"client": "<b>"}), 2):
        assert not (await send(nr, type="home_panel/config/save", config={"tablet": bad}))["success"], bad
    assert (await send(20, type="home_panel/tablet/touch", active=False))["success"]
    assert wall.manager.describe()["seen"]
    await wall.settle()
    wall.new()
    assert (await send(21, type="home_panel/tablet/test"))["success"] and wall.new() == ["turn_off", "turn_on"]
    hass.states.async_set(SCREEN, "unavailable")
    assert not (await send(22, type="home_panel/tablet/test"))["success"]
