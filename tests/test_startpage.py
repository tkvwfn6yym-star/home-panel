"""Prueft Easy-Home-Panel als Startseite fuer alle Benutzer, samt Rueckweg."""

import pytest
from homeassistant.components.frontend.storage import async_system_store, async_user_store
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser

from custom_components.home_panel.const import DOMAIN


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


async def _page(store):
    return (store.data.get("core") or {}).get("default_panel")


async def _set(client, on):
    await client.send_json_auto_id({"type": "home_panel/start/set", "on": on})
    return await client.receive_json()


@pytest.fixture
async def panel(hass):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    return entry


async def test_for_everyone_and_back(hass, panel, hass_ws_client):
    """Eigene Startseiten weichen und kommen zurueck, andere Angaben bleiben unberuehrt."""
    system = await async_system_store(hass)
    await system.async_set_item("core", {"default_panel": "lovelace", "x": 1})
    anna, frei, mobil = (MockUser(name=n).add_to_hass(hass) for n in ("Anna", "Frei", "Mobil"))
    s1, s2, s3 = [await async_user_store(hass, u.id) for u in (anna, frei, mobil)]
    await s1.async_set_item("core", {"default_panel": "hauspanel", "showAdvanced": True})
    await s3.async_set_item("core", {"default_panel": "home-panel-mobil"})
    client = await hass_ws_client(hass)
    for _ in range(2):                                 # doppelt einschalten verliert den alten Stand nicht
        assert (await _set(client, True))["success"]
    assert system.data["core"] == {"default_panel": "home-panel", "x": 1}
    assert s1.data["core"] == {"showAdvanced": True} and await _page(s2) is None
    assert await _page(s3) == "home-panel-mobil"       # auch eine Ansicht von Easy-Home-Panel
    assert hass.data[DOMAIN]["start"].describe() is True
    assert (await _set(client, False))["success"]
    assert system.data["core"] == {"default_panel": "lovelace", "x": 1}
    assert await _page(s1) == "hauspanel" and hass.data[DOMAIN]["start"].describe() is False


async def test_later_choice_stays(hass, panel, hass_ws_client):
    user = MockUser(name="Anna").add_to_hass(hass)
    store = await async_user_store(hass, user.id)
    await store.async_set_item("core", {"default_panel": "hauspanel"})
    client = await hass_ws_client(hass)
    await _set(client, True)
    await store.async_set_item("core", {"default_panel": "energy"})
    await _set(client, False)
    assert await _page(store) == "energy"


async def test_removing_the_integration_resets(hass, panel, hass_ws_client):
    system = await async_system_store(hass)
    before = await _page(system)
    await _set(await hass_ws_client(hass), True)
    assert await _page(system) == "home-panel"
    await hass.config_entries.async_remove(panel.entry_id)
    assert await _page(system) == before


async def test_only_admins(hass, panel, hass_ws_client, hass_read_only_access_token):
    assert (await _set(await hass_ws_client(hass, hass_read_only_access_token), True))["error"]["code"] == "unauthorized"
