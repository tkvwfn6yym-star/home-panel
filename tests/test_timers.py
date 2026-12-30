"""Prueft den Ausschalt-Timer mit nachgestellter Zeit."""

from datetime import timedelta

import pytest
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel.const import DOMAIN

DOSE = "switch.dose"


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def panel(hass, freezer):
    assert await async_setup_component(hass, "http", {})
    calls = []

    async def off(call):
        calls.append(call.data["entity_id"])
        hass.states.async_set(call.data["entity_id"], "off")

    hass.services.async_register("switch", "turn_off", off)
    hass.states.async_set(DOSE, "on")
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)

    async def wait(minutes):
        for _ in range(int(minutes * 2)):
            freezer.tick(timedelta(seconds=30))
            async_fire_time_changed(hass, dt_util.utcnow())
            await hass.async_block_till_done()

    return calls, wait, entry


async def _set(client, minutes, entity=DOSE):
    await client.send_json_auto_id({"type": "home_panel/timer/set", "entity": entity, "minutes": minutes})
    return await client.receive_json()


async def test_switches_off(hass, panel, hass_ws_client):
    calls, wait, _ = panel
    client = await hass_ws_client(hass)
    assert (await _set(client, 15))["success"]
    assert DOSE in hass.data[DOMAIN]["timers"].describe()
    await wait(14)
    assert calls == []
    await wait(2)
    assert calls == [DOSE] and hass.data[DOMAIN]["timers"].describe() == {}


async def test_cancel_and_manual_off(hass, panel, hass_ws_client):
    """Abbrechen, und Ausschalten von Hand laesst den Timer entfallen."""
    calls, wait, _ = panel
    client = await hass_ws_client(hass)
    await _set(client, 15)
    assert (await _set(client, 0))["success"]
    await wait(20)
    assert calls == []
    await _set(await hass_ws_client(hass), 15)         # neue Verbindung, die alte ist abgelaufen
    hass.states.async_set(DOSE, "off")
    await hass.async_block_till_done()
    hass.states.async_set(DOSE, "on")
    await wait(20)
    assert calls == [] and hass.data[DOMAIN]["timers"].describe() == {}


async def test_survives_reload_and_outage(hass, panel, hass_ws_client):
    """Nach dem Neuladen laeuft er weiter; ein nicht erreichbares Geraet wird nachgeholt."""
    calls, wait, entry = panel
    await _set(await hass_ws_client(hass), 10)
    await wait(1)                                      # so lange dauert das Speichern hoechstens
    assert await hass.config_entries.async_unload(entry.entry_id)
    await wait(12)
    assert calls == []
    hass.states.async_set(DOSE, "unavailable")
    assert await hass.config_entries.async_setup(entry.entry_id)
    await wait(1)
    assert calls == []
    hass.states.async_set(DOSE, "on")
    await wait(2)
    assert calls == [DOSE]


async def test_refuses(hass, panel, hass_ws_client):
    client = await hass_ws_client(hass)
    hass.states.async_set("lock.tuer", "locked")
    assert not (await _set(client, 5, "lock.tuer"))["success"]
    hass.states.async_set(DOSE, "off")
    assert not (await _set(client, 5))["success"]


async def test_needs_permission(hass, panel, hass_ws_client, hass_read_only_access_token):
    client = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _set(client, 5))["error"]["code"] == "unauthorized"
