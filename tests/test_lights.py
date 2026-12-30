"""Prueft die Lichtregeln mit nachgestellter Zeit."""

from datetime import timedelta

import pytest
from homeassistant.core import Context
from homeassistant.helpers import area_registry as ar, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel.const import DOMAIN, LIGHT_TIMES
from custom_components.home_panel.lights import level_at

PIR, TUER, A, B, N = "binary_sensor.pir", "binary_sensor.tuer", "light.a", "light.b", "light.nacht"
RULE = {"on": True, "motion": [PIR], "doors": [TUER], "lights": [A, B], "night_lights": [N], "after": 60}
CT = {"supported_color_modes": ["color_temp"], "min_color_temp_kelvin": 2200, "max_color_temp_kelvin": 5000}


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def raum(hass, freezer, hass_storage):
    await hass.config.async_set_time_zone("Europe/Berlin")
    freezer.move_to("2026-12-15 19:00:00+00:00")          # 20 Uhr in Berlin
    assert await async_setup_component(hass, "http", {})

    class Raum:
        log = []

        async def set(self, entity, state, **attrs):
            old = hass.states.get(entity)
            hass.states.async_set(entity, state, {**(old.attributes if old else {}), **attrs})
            await hass.async_block_till_done()

        async def wait(self, seconds):
            while seconds > 0:
                freezer.tick(timedelta(seconds=min(seconds, 5)))
                seconds -= 5
                async_fire_time_changed(hass, dt_util.utcnow())
                await hass.async_block_till_done()

        async def rule(self, **values):
            hass.data[DOMAIN]["config"]["light_rules"] = {"flur": {**RULE, **values}}
            hass.data[DOMAIN]["lights"]._rules_changed()
            await hass.async_block_till_done()

        def on(self):
            return [i for i in (A, B, N) if hass.states.is_state(i, "on")]

    r = Raum()
    r.log, r.hass, r.freezer = [], hass, freezer
    hass.states.async_set("sun.sun", "below_horizon", {"elevation": -20})
    for e in (PIR, TUER):
        hass.states.async_set(e, "off")
    hass.states.async_set(A, "off", CT)
    hass.states.async_set(B, "off", {"supported_color_modes": ["onoff"]})
    hass.states.async_set(N, "off", CT)

    async def switch(call):
        r.log.append((call.service, dict(call.data)))
        for i in call.data["entity_id"]:
            hass.states.async_set(i, "on" if call.service == "turn_on" else "off", hass.states.get(i).attributes)

    for s in ("turn_on", "turn_off"):
        hass.services.async_register("light", s, switch)
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    r.entry = entry
    return r


async def test_on_and_off(raum):
    """Bewegung schaltet ein, erst nach dem Nachlauf ohne Bewegung wieder aus."""
    await raum.rule()
    await raum.set(PIR, "on")
    assert raum.on() == [A, B]
    data = [d for _, d in raum.log if d["entity_id"] == [A]][0]
    assert data["brightness_pct"] == 60 and data["color_temp_kelvin"] == 4000       # abends
    assert [d for _, d in raum.log if d["entity_id"] == [B]] == [{"entity_id": [B]}]  # nur an und aus
    await raum.wait(300)
    assert raum.on() == [A, B]                             # weiter Bewegung
    await raum.set(PIR, "off")
    await raum.wait(50)
    assert raum.on() == [A, B]
    await raum.wait(15)
    assert raum.on() == []


async def test_movement_again_extends(raum):
    await raum.rule()
    await raum.set(PIR, "on")
    await raum.set(PIR, "off")
    await raum.wait(50)
    await raum.set(PIR, "on")
    await raum.set(PIR, "off")
    await raum.wait(50)
    assert raum.on() == [A, B]
    await raum.wait(15)
    assert raum.on() == []


async def test_night_light(raum):
    """Nach 23 Uhr nur das Nachtlicht, Lichtfarbe innerhalb dessen, was die Lampe kann."""
    raum.freezer.move_to("2026-12-15 23:30:00+00:00")
    await raum.rule()
    await raum.set(PIR, "on")
    assert raum.on() == [N] and raum.log[0][1]["brightness_pct"] == 30 and raum.log[0][1]["color_temp_kelvin"] == 2200


async def test_door_only(raum):
    """Nur die Tuer geht auf: Das Licht geht auch ohne Bewegung wieder aus."""
    await raum.rule()
    await raum.set(TUER, "on")
    assert raum.on() == [A, B]
    await raum.wait(65)
    assert raum.on() == []


async def test_bright_or_paused(raum):
    await raum.rule(devices=[{"e": "sensor.tv", "on": 50}], block="input_boolean.schlaf")
    await raum.set("sun.sun", "above_horizon", elevation=30)
    await raum.set(PIR, "on")
    assert raum.on() == []                                 # zu hell
    await raum.set("sun.sun", "below_horizon", elevation=-5)
    for entity, value in (("sensor.tv", "120"), ("input_boolean.schlaf", "on")):
        await raum.set(PIR, "off")
        await raum.set(entity, value)
        await raum.set(PIR, "on")
        assert raum.on() == []
        await raum.set(entity, "0" if entity.startswith("sensor") else "off")
    await raum.set(PIR, "off")
    await raum.set(PIR, "on")
    assert raum.on() == [A, B]


async def test_lux(raum):
    await raum.rule(cond="lux", lux_e="sensor.lux", lux=20)
    await raum.set("sensor.lux", "80")
    await raum.set(PIR, "on")
    assert raum.on() == []
    await raum.set(PIR, "off")
    await raum.set("sensor.lux", "unavailable")            # Ausfall: Sonnenstand als Ersatz
    await raum.set(PIR, "on")
    assert raum.on() == [A, B]


async def test_existing_light_stays(raum):
    """Brennt schon Licht, mischt sich die Regel nicht ein und schaltet es auch nicht aus."""
    await raum.rule()
    await raum.set(A, "on")
    await raum.set(PIR, "on")
    await raum.set(PIR, "off")
    await raum.wait(200)
    assert raum.on() == [A] and raum.log == []


async def test_manual_change_wins(raum):
    """Von Hand aus: bleibt aus, bis der Raum leer war. Von Hand gedimmt: bleibt an."""
    await raum.rule()
    await raum.set(PIR, "on")
    await raum.wait(20)
    await raum.set(A, "off")
    await raum.set(B, "off")
    await raum.set(PIR, "off")
    await raum.wait(20)
    await raum.set(PIR, "on")
    assert raum.on() == [] and raum.hass.data[DOMAIN]["lights"].describe()["flur"]["hand"]
    await raum.set(PIR, "off")
    await raum.wait(70)
    await raum.set(PIR, "on")
    assert raum.on() == [A, B]
    await raum.set(A, "on", brightness=200)
    await raum.wait(20)
    await raum.set(A, "on", brightness=60)
    await raum.set(PIR, "off")
    await raum.wait(200)
    assert raum.on() == [A, B]


async def _taster(raum, name="t1"):
    """Taster im Raum anlegen, noch nie gedrueckt."""
    entry = er.async_get(raum.hass).async_get_or_create("event", "test", name, suggested_object_id=name)
    er.async_get(raum.hass).async_update_entity(entry.entity_id, area_id=ar.async_get(raum.hass).async_get_or_create("Flur").id)
    await raum.set(entry.entity_id, "unknown", device_class="button")
    return entry.entity_id


async def test_button_keeps_light_off(raum):
    """Taster gedrueckt, Licht war schon aus: Bewegung schaltet nicht ein, bis der Raum leer war."""
    t = await _taster(raum)
    await raum.rule()
    await raum.set(t, dt_util.utcnow().isoformat())
    await raum.set(PIR, "on")
    assert raum.on() == []
    await raum.set(PIR, "off")
    await raum.wait(70)
    await raum.set(PIR, "on")
    assert raum.on() == [A, B]


async def test_button_right_after_motion(raum):
    """Direkt nach dem Einschalten gedrueckt: Die Regel schaltet nicht mehr aus."""
    t = await _taster(raum)
    await raum.rule()
    await raum.set(PIR, "on")
    await raum.set(t, dt_util.utcnow().isoformat())
    await raum.set(PIR, "off")
    await raum.wait(200)
    assert raum.on() == [A, B]


async def test_button_old_press_or_excluded(raum):
    """Rueckkehr nach Ausfall ist kein Tastendruck, abgewaehlte Taster zaehlen nicht."""
    t = await _taster(raum)
    await raum.rule()
    await raum.set(t, "unavailable")
    await raum.set(t, (dt_util.utcnow() - timedelta(hours=1)).isoformat())
    await raum.set(PIR, "on")
    assert raum.on() == [A, B]
    await raum.rule(no_buttons=[t])
    await raum.set(t, dt_util.utcnow().isoformat())
    await raum.set(PIR, "off")
    await raum.wait(70)
    assert raum.on() == []


async def test_button_found_later_and_from_other_room(raum):
    """Ein spaeter angelernter Taster wird gefunden, fremde Taster lassen sich ergaenzen."""
    await raum.set("event.fremd", "unknown", device_class="button")
    await raum.rule(buttons=["event.fremd"])
    t = await _taster(raum, "neu")
    await raum.wait(35)
    for i in (t, "event.fremd"):
        await raum.set(i, dt_util.utcnow().isoformat())
        await raum.set(PIR, "on")
        assert raum.on() == []
        await raum.set(PIR, "off")
        await raum.wait(70)


async def test_app_counts_at_once(raum):
    """In der App ausgeschaltet, zwei Sekunden nach dem automatischen Einschalten."""
    await raum.rule()
    await raum.set(PIR, "on")
    for i in (A, B):
        raum.hass.states.async_set(i, "off", raum.hass.states.get(i).attributes, context=Context(user_id="thomas"))
    await raum.hass.async_block_till_done()
    await raum.set(PIR, "off")
    await raum.set(PIR, "on")
    assert raum.on() == []


async def test_sensor_returns(raum):
    """Kommt ein Melder nach einem Ausfall mit "an" zurueck, geht kein Licht an."""
    await raum.rule()
    await raum.set(PIR, "unavailable")
    await raum.set(PIR, "on")
    assert raum.on() == []


async def test_restart_still_switches_off(raum):
    """Nach dem Neuladen wird ausgeschaltet, was die Regel vorher eingeschaltet hat."""
    await raum.rule()
    await raum.set(PIR, "on")
    await raum.wait(10)
    assert await raum.hass.config_entries.async_unload(raum.entry.entry_id)
    await raum.set(PIR, "off")
    await raum.wait(200)
    assert raum.on() == [A, B]
    assert await raum.hass.config_entries.async_setup(raum.entry.entry_id)
    await raum.wait(65)
    assert raum.on() == []


async def test_rule_switched_off_leaves_light(raum):
    await raum.rule()
    await raum.set(PIR, "on")
    await raum.rule(on=False)
    await raum.set(PIR, "off")
    await raum.wait(200)
    assert raum.on() == [A, B]


def test_levels():
    assert [level_at(LIGHT_TIMES, c) for c in ("06:59", "07:00", "18:59", "19:00", "23:00", "00:10")] == [
        "night", "day", "day", "eve", "night", "night"]
    late = {**LIGHT_TIMES, "night": "00:30"}               # Nacht beginnt erst nach Mitternacht
    assert [level_at(late, c) for c in ("23:50", "00:10", "00:30", "08:00")] == ["eve", "eve", "night", "day"]


async def test_rivals(hass, raum):
    """Nur Automationen, die Melder und Lampe verbinden, gelten als doppelt."""
    hass.states.async_set("light.gruppe", "off", {"entity_id": [A, B]})
    assert await async_setup_component(hass, "automation", {"automation": [
        {"alias": "Flur alt", "triggers": [{"trigger": "state", "entity_id": PIR}], "actions": [{"action": "light.turn_on", "target": {"entity_id": "light.gruppe"}}]},
        {"alias": "Alles aus", "triggers": [{"trigger": "state", "entity_id": "input_boolean.schlaf"}], "actions": [{"action": "light.turn_off", "target": {"entity_id": A}}]},
    ]})
    await hass.async_block_till_done()
    await raum.rule()
    assert hass.data[DOMAIN]["lights"].describe()["flur"]["automations"] == ["automation.flur_alt"]
