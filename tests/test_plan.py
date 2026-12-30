"""Prueft den Reinigungsplan mit nachgestellter Zeit."""

from datetime import timedelta

import pytest
from homeassistant.exceptions import HomeAssistantError
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel.const import DOMAIN

PLAN = {"on": True, "vacuum": "vacuum.og", "areas": ["kuche"], "days": [0, 1, 2, 3, 4], "time": "09:00"}


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def haus(hass, freezer, hass_storage, monkeypatch):
    await hass.config.async_set_time_zone("Europe/Berlin")
    freezer.move_to("2026-12-15 07:00:00+00:00")          # Dienstag, 8 Uhr in Berlin
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)

    class Haus:
        log, error, told = [], None, []

        async def wait(self, minutes):
            for _ in range(minutes):
                freezer.tick(timedelta(minutes=1))
                async_fire_time_changed(hass, dt_util.utcnow())
                await hass.async_block_till_done(wait_background_tasks=True)

        async def plan(self, **values):
            hass.data[DOMAIN]["config"]["clean_plans"] = {"p1": {**PLAN, **values}}
            hass.data[DOMAIN]["plans"]._plans_changed()

        def state(self):
            return hass.data[DOMAIN]["plans"].describe()["plans"]["p1"]

    h = Haus()
    h.log, h.told, h.freezer, h.entry = [], [], freezer, entry

    async def start(vacuum, areas, options, context):
        if h.error:
            raise HomeAssistantError(h.error)
        h.log.append((vacuum, areas, options))

    monkeypatch.setattr(hass.data[DOMAIN]["cleaning"], "async_start", start)
    monkeypatch.setattr("custom_components.home_panel.plan.persistent_notification.async_create",
                        lambda _h, text, title, key: h.told.append(text))
    return h


async def test_runs_once_on_chosen_days(haus):
    await haus.plan()
    await haus.wait(58)
    assert haus.log == []
    await haus.wait(5)
    assert haus.log == [("vacuum.og", ["kuche"], {"mode": "vacuum", "passes": 1})] and haus.state()["result"] == "ok"
    await haus.wait(60)
    assert len(haus.log) == 1
    haus.freezer.move_to("2026-12-19 07:59:00+00:00")     # Samstag ist nicht gewaehlt
    await haus.wait(10)
    assert len(haus.log) == 1
    haus.freezer.move_to("2026-12-21 07:59:00+00:00")     # Montag wieder
    await haus.wait(3)
    assert len(haus.log) == 2 and haus.told == []


async def test_change_never_starts_at_once(haus):
    """Plan nach der Uhrzeit anlegen oder aendern: Der Roboter faehrt erst zum naechsten Termin."""
    haus.freezer.move_to("2026-12-15 08:30:00+00:00")     # 9:30 Uhr
    await haus.plan()
    await haus.wait(20)
    await haus.plan(fan="max")
    await haus.wait(20)
    assert haus.log == []
    await haus.plan(time="10:30")                         # spaeterer Termin am selben Tag gilt
    await haus.wait(25)
    assert len(haus.log) == 1


async def test_waits_for_robot(haus):
    """Roboter beschaeftigt: warten und nachholen, nach drei Stunden aufgeben und melden."""
    haus.error = "Es läuft schon eine Reinigung"
    await haus.plan()
    await haus.wait(90)
    assert haus.log == [] and haus.state()["result"] == "warten"
    haus.error = None
    await haus.wait(2)
    assert len(haus.log) == 1 and haus.told == []
    haus.error = "Der Roboter ist gerade nicht bereit"
    haus.freezer.move_to("2026-12-16 07:59:00+00:00")
    await haus.wait(185)
    assert len(haus.log) == 1 and haus.state()["result"] == "fehler"
    assert len(haus.told) == 1 and "nicht bereit" in haus.told[0]
    haus.error = None
    await haus.wait(30)
    assert len(haus.log) == 1


async def test_only_when_away(hass, haus):
    """Unbekannter Aufenthalt gilt nicht als weg. Ist niemand weg, gibt es keine Meldung."""
    hass.states.async_set("person.t", "unknown")
    await haus.plan(away=["person.t"])
    await haus.wait(70)
    assert haus.log == []
    hass.states.async_set("person.t", "not_home")
    await haus.wait(2)
    assert len(haus.log) == 1
    hass.states.async_set("person.t", "home")
    haus.freezer.move_to("2026-12-16 07:59:00+00:00")
    await haus.wait(190)
    assert len(haus.log) == 1 and haus.told == []


async def test_catches_up_after_restart(hass, haus):
    """HA startet um 9 Uhr gerade neu: Der Termin wird danach nachgeholt, aber nur einmal."""
    await haus.plan()
    await haus.wait(55)
    assert await hass.config_entries.async_unload(haus.entry.entry_id)
    await haus.wait(15)
    assert haus.log == []
    assert await hass.config_entries.async_setup(haus.entry.entry_id)
    await haus.wait(3)
    assert len(haus.log) == 1
    assert await hass.config_entries.async_unload(haus.entry.entry_id)
    assert await hass.config_entries.async_setup(haus.entry.entry_id)
    await haus.wait(10)
    assert len(haus.log) == 1
