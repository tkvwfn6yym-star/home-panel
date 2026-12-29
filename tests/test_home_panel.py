"""Prueft die Integration in einem echten (Test-)Home-Assistant."""

import json
from pathlib import Path

import pytest
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.home_panel.const import VERSION

DOMAIN = "home_panel"


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    """Eigene Integrationen im Test erlauben."""


async def _setup(hass):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="Home-Panel")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_panels_reload_and_unload(hass, hass_client):
    """Beide Ansichten da, Neuladen klappt, nach dem Entfernen sind sie weg."""
    entry = await _setup(hass)
    panels = hass.data["frontend_panels"]
    assert {"home-panel", "home-panel-mobil"} <= set(panels)
    client = await hass_client()
    res = await client.get("/home_panel_static/home-panel.js")
    assert res.status == 200 and "home-panel-app" in await res.text()
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert "home-panel" in panels
    assert await hass.config_entries.async_remove(entry.entry_id)
    assert not {"home-panel", "home-panel-mobil"} & set(panels)


def test_versions_match():
    """Python, Manifest und beide JavaScript-Dateien tragen dieselbe Version."""
    base = Path(__file__).parents[1] / "custom_components" / DOMAIN
    script = (base / "frontend" / "home-panel.js").read_text(encoding="utf-8")
    for name in ("settings", "raum", "editor", "person", "farben", "kamera", "wetter"):
        assert f'"./{name}.js?v={VERSION}"' in script
        assert (base / "frontend" / f"{name}.js").is_file()
    assert "await import" not in script.replace('Kein "await import"', "")
    assert json.loads((base / "manifest.json").read_text())["version"] == VERSION


async def test_config_flow(hass):
    """Einrichtung ueber die Oberflaeche, nur einmal moeglich."""
    await async_setup_component(hass, "http", {})
    flow = hass.config_entries.flow
    r = await flow.async_init(DOMAIN, context={"source": "user"})
    r = await flow.async_configure(r["flow_id"], {})
    assert r["type"] == "create_entry"
    r = await flow.async_init(DOMAIN, context={"source": "user"})
    assert r["type"] == "abort"


async def test_config_save(hass, hass_ws_client, hass_storage):
    """Speichern meldet die Aenderung sofort an offene Bildschirme."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "home_panel/config/subscribe"})
    assert (await ws.receive_json())["success"]
    assert (await ws.receive_json())["event"]["title"] == "Zuhause"
    await ws.send_json({"id": 2, "type": "home_panel/config/save", "config": {"hidden_areas": ["wc"]}})
    got = [await ws.receive_json(), await ws.receive_json()]
    assert any(m.get("event", {}).get("hidden_areas") == ["wc"] for m in got)
    assert hass_storage["home_panel.config"]["data"] == {"hidden_areas": ["wc"], "level": 1}
    await ws.send_json({"id": 3, "type": "home_panel/config/save", "config": {"theme": "rosa"}})
    assert not (await ws.receive_json())["success"]


async def test_saver_settings(hass, hass_ws_client):
    """Bildschirmschoner: gueltige Werte werden gespeichert, ungueltige abgelehnt."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    good = {"saver_minutes": 0, "saver_color": "#AAbb00", "saver_show": ["clock"], "calendars": ["calendar.a", "calendar.b"], "todo_lists": ["todo.x"]}
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": good})
    assert (await ws.receive_json())["success"]
    for nr, bad in enumerate(({"saver_color": "red;x"}, {"saver_show": ["foto"]}, {"saver_minutes": -1}), 2):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": bad})
        assert not (await ws.receive_json())["success"]


async def test_view_settings_and_migration(hass, hass_ws_client, hass_storage):
    """Eigene Ansichten, Abwesenheiten und die Uebernahme der alten Saug-Taste."""
    hass_storage["home_panel.config"] = {"version": 1, "data": {"clean_tiles": False, "title": "Haus"}}
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "home_panel/config/subscribe"})
    await ws.receive_json()
    event = (await ws.receive_json())["event"]
    assert event["title"] == "Haus" and "b_clean" not in event["tile_show"] and "b_light" in event["tile_show"]
    good = {"rooms": {"buro": {"tile": ["temp"], "detail": ["light", "cover"]}}, "sensors": {"sensor.co2": "kachel"},
            "absences": [{"person": "person.a", "from": "2027-01-02", "to": "2027-01-09", "text": "Urlaub"}]}
    await ws.send_json({"id": 2, "type": "home_panel/config/save", "config": good})
    got = [await ws.receive_json(), await ws.receive_json()]
    assert any(m.get("success") for m in got)
    for nr, bad in enumerate(({"rooms": {"x": {"foo": []}}}, {"sensors": {"sensor.a": "ja"}}, {"absences": [{"person": "p", "from": "morgen", "to": "2027-01-01"}]}), 3):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": bad})
        assert not (await ws.receive_json())["success"]


async def test_openings(hass, hass_ws_client):
    """Art der Fenster- und Tuerkontakte; Startzeit wird mitgeliefert."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "home_panel/config/subscribe"})
    await ws.receive_json()
    event = (await ws.receive_json())["event"]
    assert event["openings"] == {} and event["inner_doors"] is False and event["started"]
    await ws.send_json({"id": 2, "type": "home_panel/config/save", "config": {"openings": {"binary_sensor.a": "zimmertuer"}, "inner_doors": True}})
    got = [await ws.receive_json(), await ws.receive_json()]
    assert any(m.get("event", {}).get("openings") == {"binary_sensor.a": "zimmertuer"} for m in got)
    await ws.send_json({"id": 3, "type": "home_panel/config/save", "config": {"openings": {"binary_sensor.a": "tor"}}})
    assert not (await ws.receive_json())["success"]


async def test_room_looks_and_start(hass, hass_ws_client):
    """Einrichtung, Grundriss, Spalten und Startbildschirm speichern."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    good = {"looks": {"buro": {"w": 12, "d": 8, "floor": "fliese", "wall": "salbei", "win": ["l", 2.5], "items": [{"t": "desk", "x": 1, "y": .5, "r": 1, "c": "white"}]}},
            "plan": {"buro": [0, 10]}, "cam_refresh": 5, "cam_battery": True, "clean_motion": "etage", "clean_motion_min": 5, "clean_motion_before": False, "accent": "#1f66b0", "tone": "nebel", "columns": 3, "columns_phone": 1, "start": "haus", "start_floor": "og", "house_floors": ["eg"]}
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": good})
    assert (await ws.receive_json())["success"]
    bad = ({"looks": {"a": {"w": 99}}}, {"looks": {"a": {"floor": "x;y"}}}, {"looks": {"a": {"items": [{"t": "<b>", "x": 0, "y": 0}]}}},
           {"plan": {"a": [1]}}, {"columns": 9}, {"accent": "blau"}, {"tone": "x"}, {"clean_motion": "ja"}, {"cam_refresh": -1}, {"clean_motion_min": 99}, {"start": "keller"})
    for nr, part in enumerate(bad, 2):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": part})
        assert not (await ws.receive_json())["success"], part


@pytest.mark.parametrize(("level", "expected"), [(0, ["light", "camera"]), (1, ["light"])])
async def test_camera_added_once(hass, hass_ws_client, hass_storage, level, expected):
    """Eigene Listen bekommen die Kamera genau einmal, danach zaehlt die Wahl des Nutzers."""
    hass_storage["home_panel.config"] = {"version": 1, "data": {"level": level, "cards": ["light"], "rooms": {"flur": {"detail": ["light"]}}}}
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "home_panel/config/subscribe"})
    await ws.receive_json()
    event = (await ws.receive_json())["event"]
    assert event["cards"] == expected and event["rooms"]["flur"]["detail"] == expected


async def test_room_shapes(hass, hass_ws_client):
    """Raumform, Waende, Fenster und Tueren speichern; Unsinn ablehnen."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    good = {"looks": {"flur": {"shape": {"k": "l", "cw": 4, "cd": 5.5, "r": 2}, "walls": [{"x": 0, "y": 5, "h": "niedrig", "c": "salbei"}],
            "ops": [{"t": "exit", "x": 3, "y": 0, "w": 2.5, "e": "binary_sensor.tuer", "b": "-", "c": "blue", "h": 2.1, "u": 0}], "items": [{"t": "part", "x": 2, "y": 2, "r": 1, "l": 6}, {"t": "lamp", "x": 1, "y": 1, "e": "light.flur"}]},
            "wc": {"shape": None, "ops": None}}}
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": good})
    assert (await ws.receive_json())["success"]
    bad = ({"shape": {"k": "x", "cw": 1, "cd": 1}}, {"shape": {"k": "l"}}, {"walls": [{"x": 0, "y": 0, "h": "krumm"}]}, {"ops": [{"t": "win", "x": 0, "y": 0}]}, {"ops": [{"t": "win", "x": 0, "y": 0, "w": 3, "h": 9}]})
    for nr, part in enumerate(bad, 2):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": {"looks": {"a": part}}})
        assert not (await ws.receive_json())["success"], part


async def test_save_needs_admin(hass, hass_ws_client, hass_read_only_access_token):
    """Normale Benutzer duerfen nichts verstellen."""
    await _setup(hass)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": {"title": "x"}})
    assert (await ws.receive_json())["error"]["code"] == "unauthorized"
