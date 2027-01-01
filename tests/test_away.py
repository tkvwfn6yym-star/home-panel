"""Anwesenheits-Simulation mit nachgestellter Zeit."""

from datetime import datetime, timedelta

import pytest
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel.const import DOMAIN

LAMPS = ["light.a", "light.b", "light.c", "light.d"]


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def haus(hass, freezer, hass_storage):
    await hass.config.async_set_time_zone("Europe/Berlin")
    hass.config.latitude, hass.config.longitude = 50.0, 8.5
    freezer.move_to("2026-12-15 11:00:00+00:00")          # 12 Uhr, Sonnenuntergang gegen 16:25
    assert await async_setup_component(hass, "http", {})

    class Haus:
        log: list = []

        async def rule(self, **values):
            hass.data[DOMAIN]["config"]["away"] = {"on": True, "lights": LAMPS, **values}
            hass.data[DOMAIN]["away"]._tick()
            await hass.async_block_till_done()

        async def until(self, when, check=lambda: None):
            end = datetime.fromisoformat(when + "+01:00")
            while dt_util.utcnow() < end:
                freezer.tick(timedelta(seconds=60))
                async_fire_time_changed(hass, dt_util.utcnow())
                await hass.async_block_till_done()
                check()

        def on(self):
            return [i for i in LAMPS if hass.states.is_state(i, "on")]

    h = Haus()
    h.log, h.hass = [], hass
    for lamp in LAMPS:
        hass.states.async_set(lamp, "off")
    hass.states.async_set("person.a", "not_home")

    async def switch(call):
        h.log.append((dt_util.now(), call.service, call.data["entity_id"]))
        for i in [call.data["entity_id"]] if isinstance(call.data["entity_id"], str) else call.data["entity_id"]:
            hass.states.async_set(i, "on" if call.service == "turn_on" else "off")

    for s in ("turn_on", "turn_off"):
        hass.services.async_register("light", s, switch)
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    return h


async def test_evening(haus):
    """Abends wechseln die Lampen, nie mehr als erlaubt, nachts ist alles aus."""
    await haus.rule(count=2, min=20, max=60, end="23:00")
    await haus.until("2026-12-15T16:00:00")
    assert not haus.log and haus.hass.data[DOMAIN]["away"].describe()["why"] == "day"
    most = []
    await haus.until("2026-12-15T22:40:00", lambda: most.append(len(haus.on())))
    assert max(most) == 2 and sum(most) > len(most) * .5          # meistens brennt etwas
    ons = [x for x in haus.log if x[1] == "turn_on"]
    assert len({x[2] for x in ons}) >= 3 and ons[0][0].hour == 16
    assert all(a[2] != b[2] for a, b in zip(ons, ons[1:]))
    await haus.until("2026-12-16T01:00:00")
    assert not haus.on() and haus.hass.data[DOMAIN]["away"].describe() == {"why": "day", "lit": []}


async def test_someone_home_or_switched_off(haus):
    """Kommt jemand heim, kommt nichts dazu; Ausschalten der Regel loescht nur die eigenen Lampen."""
    haus.hass.states.async_set("person.a", "home")
    await haus.rule()
    await haus.until("2026-12-15T19:00:00")
    assert not haus.log and haus.hass.data[DOMAIN]["away"].describe()["why"] == "home"
    haus.hass.states.async_set("person.a", "not_home")
    await haus.until("2026-12-15T19:40:00")
    assert haus.on()
    mine = haus.on()
    other = next(i for i in LAMPS if i not in mine)
    haus.hass.states.async_set(other, "on")                       # von Hand
    await haus.rule(on=False)
    assert haus.on() == [other]


async def test_by_hand_and_end_date(haus):
    """Von Hand ausgeschaltet bleibt aus der Liste, nach dem Enddatum passiert nichts mehr."""
    await haus.rule(count=1, min=240, max=240, until="2026-12-15", lights=LAMPS[:1])
    await haus.until("2026-12-15T17:30:00")
    assert haus.on() == LAMPS[:1]
    haus.hass.states.async_set(LAMPS[0], "off")
    await haus.until("2026-12-15T17:32:00")
    assert haus.hass.data[DOMAIN]["away"].describe()["lit"] == []
    await haus.until("2026-12-16T12:00:00")
    haus.log.clear()
    await haus.until("2026-12-16T20:00:00")
    assert not haus.log and haus.hass.data[DOMAIN]["away"].describe()["why"] == "ended"
