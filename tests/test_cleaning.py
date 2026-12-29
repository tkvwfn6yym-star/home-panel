"""Prueft den Reinigungsablauf mit einem nachgebauten Roborock."""

import asyncio

import pytest
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.home_panel import cleaning

VAC, MODE, ACTIVE, SCRIPT = "vacuum.robo", "select.robo_modus", "binary_sensor.robo_aktiv", "script.eigenes"


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations, monkeypatch):
    monkeypatch.setattr(cleaning, "POLL", 0.01)
    monkeypatch.setattr(cleaning, "CALM", 0.05)
    monkeypatch.setattr(cleaning, "START_TIMEOUT", 0.3)


async def _setup(hass):
    assert await async_setup_component(hass, "http", {})
    robo = MockConfigEntry(domain="roborock")
    robo.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=robo.entry_id, identifiers={("roborock", "1")})
    dock = dr.async_get(hass).async_get_or_create(
        config_entry_id=robo.entry_id, identifiers={("roborock", "dock")}, via_device=("roborock", "1"))
    reg = er.async_get(hass)
    reg.async_get_or_create("sensor", "roborock", "d", suggested_object_id="robo_dock",
                            translation_key="dock_error", device_id=dock.id, config_entry=robo)
    for domain, uid, name, key in (("vacuum", "v", "robo", "roborock"), ("select", "m", "robo_modus", "cleaning_mode"),
                                   ("select", "w", "robo_wasser", "mop_intensity"), ("binary_sensor", "a", "robo_aktiv", "in_cleaning")):
        reg.async_get_or_create(domain, "roborock", uid, suggested_object_id=name, translation_key=key, device_id=device.id, config_entry=robo)
    reg.async_update_entity_options(VAC, "vacuum", {
        "area_mapping": {"kuche": ["0_17"], "wc": ["0_20"]},
        "last_seen_segments": [{"id": "0_17", "name": "Küche", "group": ""}, {"id": "0_20", "name": "WC", "group": ""}]})
    hass.states.async_set(VAC, "docked", {"fan_speed": "balanced", "fan_speed_list": ["quiet", "balanced", "max_plus"]})
    hass.states.async_set(MODE, "vac_and_mop", {"options": ["vacuum", "vac_and_mop", "mop"]})
    hass.states.async_set("select.robo_wasser", "standard", {"options": ["mild", "standard"]})
    hass.states.async_set(ACTIVE, "off")
    entry = MockConfigEntry(domain="home_panel")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    log = []
    for d, s in (("vacuum", "clean_area"), ("vacuum", "send_command"), ("vacuum", "set_fan_speed"), ("select", "select_option")):
        hass.services.async_register(d, s, lambda call: log.append((call.service, {k: v for k, v in call.data.items() if k != "entity_id"})))
    return log


async def _start(ws, nr, **data):
    await ws.send_json({"id": nr, "type": "home_panel/clean/start", "vacuum": VAC, "areas": ["kuche"], **data})
    return await ws.receive_json()


async def test_quick_clean_and_restore(hass, hass_ws_client, hass_storage):
    log = await _setup(hass)
    ws = await hass_ws_client(hass)
    assert (await _start(ws, 1, mode="vacuum", fan="max_plus"))["success"]
    assert log == [("select_option", {"option": "vacuum"}), ("set_fan_speed", {"fan_speed": "max_plus"}), ("clean_area", {"cleaning_area_id": ["kuche"]})]
    assert hass_storage["home_panel.jobs"]["data"][VAC]["areas"] == ["kuche"]
    # Zweiter Tipp startet nicht doppelt
    assert "läuft schon" in (await _start(ws, 2))["error"]["message"]
    hass.states.async_set(VAC, "cleaning", hass.states.get(VAC).attributes)
    hass.states.async_set(ACTIVE, "on")
    await asyncio.sleep(0.05)
    # Moppwaesche: "docked", aber die Reinigung laeuft noch -> nichts zuruecksetzen
    hass.states.async_set(VAC, "docked", hass.states.get(VAC).attributes)
    await asyncio.sleep(0.15)
    assert len(log) == 3
    hass.states.async_set(ACTIVE, "off")
    await asyncio.sleep(0.2)
    assert log[3:] == [("select_option", {"option": "vac_and_mop"}), ("set_fan_speed", {"fan_speed": "balanced"}), ("select_option", {"option": "standard"})]
    assert hass_storage["home_panel.jobs"]["data"] == {}


async def test_describe(hass):
    """Raumnamen aus der App und die Station (eigenes Geraet) werden gefunden."""
    await _setup(hass)
    info = hass.data["home_panel"]["cleaning"].describe()[VAC]
    assert info["rooms"] == {"Küche": "kuche", "WC": "wc"}
    assert info["entities"] == {"mode": MODE, "water": "select.robo_wasser", "active": ACTIVE, "dock": "sensor.robo_dock"}


async def test_passes_use_roborock_command(hass, hass_ws_client):
    log = await _setup(hass)
    ws = await hass_ws_client(hass)
    assert (await _start(ws, 1, areas=["kuche", "wc"], passes=2))["success"]
    assert log[-1] == ("send_command", {"command": "app_segment_clean", "params": [{"segments": [17, 20], "repeat": 2}]})


async def test_refusals(hass, hass_ws_client, hass_read_only_access_token):
    log = await _setup(hass)
    ws = await hass_ws_client(hass)
    assert "nicht zugeordnet" in (await _start(ws, 1, areas=["bad"]))["error"]["message"]
    assert "kennt die Einstellung" in (await _start(ws, 2, mode="vacuum", fan="turbo"))["error"]["message"]
    await ws.send_json({"id": 3, "type": "home_panel/config/save", "config": {"clean_scripts": {VAC: SCRIPT}}})
    assert (await ws.receive_json())["success"]
    hass.states.async_set(SCRIPT, "on")
    assert "Skript" in (await _start(ws, 4))["error"]["message"]
    hass.states.async_set(SCRIPT, "off")
    hass.states.async_set(VAC, "cleaning")
    assert "nicht bereit" in (await _start(ws, 5))["error"]["message"]
    hass.states.async_set(VAC, "docked")
    guest = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _start(guest, 1))["error"]["code"] == "unauthorized"
    assert log == []


async def test_not_started_restores(hass, hass_ws_client):
    """Faehrt der Roboter nicht los, wird trotzdem zurueckgesetzt."""
    log = await _setup(hass)
    ws = await hass_ws_client(hass)
    assert (await _start(ws, 1, mode="vacuum"))["success"]
    await asyncio.sleep(0.6)
    assert ("select_option", {"option": "vac_and_mop"}) in log
    assert (await _start(ws, 2, mode="vacuum"))["success"]
