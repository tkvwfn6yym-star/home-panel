"""Prueft die Integration in einem echten (Test-)Home-Assistant."""

import json
import re
from pathlib import Path

import pytest
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.home_panel.const import LEVEL, VERSION

DOMAIN = "home_panel"


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    """Eigene Integrationen im Test erlauben."""


async def _setup(hass):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="Easy-Home-Panel")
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
    res = await client.get("/home_panel_static/start.js")
    assert res.status == 200 and "home-panel-start" in await res.text()
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert "home-panel" in panels
    assert await hass.config_entries.async_remove(entry.entry_id)
    assert not {"home-panel", "home-panel-mobil"} & set(panels)


def test_versions_match():
    """Python, Manifest und beide JavaScript-Dateien tragen dieselbe Version."""
    base = Path(__file__).parents[1] / "custom_components" / DOMAIN
    script = (base / "frontend" / "home-panel.js").read_text(encoding="utf-8")
    for name in ("settings", "raum", "editor", "person", "farben", "kamera", "wetter", "geraete", "automationen", "regeln", "energie", "akku", "rauch", "verbrauch", "detail", "solar", "tablet", "sicherung"):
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
    assert hass_storage["home_panel.config"]["data"] == {"hidden_areas": ["wc"], "level": LEVEL, "devices": {}}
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
    good = {"wall_room": 1.8, "wall_house": 1, "wall_fit": False, "looks": {"buro": {"man": [3, 4.5], "w": 12.3333, "d": 8, "floor": "fliese", "wall": "salbei", "win": ["l", 2.5], "items": [{"t": "desk", "x": 1, "y": .5, "r": 1, "c": "white"}]}},
            "plan": {"buro": [0, 10]}, "cam_refresh": 5, "cam_battery": True, "clean_motion": "etage", "clean_motion_min": 5, "clean_motion_before": False, "accent": "#1f66b0", "tone": "nebel", "columns": 3, "columns_phone": 1, "start": "haus", "start_floor": "og", "house_floors": ["eg"]}
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": good})
    assert (await ws.receive_json())["success"]
    bad = ({"looks": {"a": {"w": 99}}}, {"wall_room": 9}, {"looks": {"a": {"man": [1]}}}, {"looks": {"a": {"floor": "x;y"}}}, {"looks": {"a": {"items": [{"t": "<b>", "x": 0, "y": 0}]}}},
           {"plan": {"a": [1]}}, {"columns": 9}, {"accent": "blau"}, {"tone": "x"}, {"clean_motion": "ja"}, {"cam_refresh": -1}, {"clean_motion_min": 99}, {"start": "keller"})
    for nr, part in enumerate(bad, 2):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": part})
        assert not (await ws.receive_json())["success"], part


@pytest.mark.parametrize(("level", "expected"), [(0, ["light", "camera"]), (1, ["light"]), (2, ["light"])])
async def test_camera_added_once(hass, hass_ws_client, hass_storage, level, expected):
    """Eigene Listen bekommen die Kamera genau einmal, danach zaehlt die Wahl des Nutzers."""
    hass_storage["home_panel.config"] = {"version": 1, "data": {"level": level, "cards": ["light"], "rooms": {"flur": {"detail": ["light"]}}}}
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "home_panel/config/subscribe"})
    await ws.receive_json()
    event = (await ws.receive_json())["event"]
    cards = [*expected, *(["media_player"] if level < 2 else []), "smoke"]          # Medien kamen mit Stand 2 dazu
    assert event["cards"] == cards and event["rooms"]["flur"]["detail"] == ["solar", *expected]      # Solaranlage kam mit Stand 4 dazu
    # Das iPhone startet mit denselben Werten und ist ab da unabhaengig
    assert event["phone"] == ({"cards": cards} if level < 2 else {})


async def test_phone_dashboard_is_separate(hass, hass_ws_client):
    """Werte des iPhones liegen getrennt, und nur erlaubte Felder werden angenommen."""
    await _setup(hass)
    ws, data = await hass_ws_client(hass), hass.data[DOMAIN]

    async def send(config):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": config})
        return (await ws.receive_json())["success"]

    assert await send({"start": "haus", "phone": {"start": "raeume", "house_order": ["og", "eg"]}, "players": {"media_player.tv": "aktiv"}})
    assert data["config"]["start"] == "haus" and data["config"]["phone"]["start"] == "raeume"
    for bad in ({"phone": {"title": "x"}}, {"phone": {"start": "garten"}}, {"phone": {"phone": {}}}, {"players": {"light.x": "an"}}):
        assert not await send(bad)


async def test_room_shapes(hass, hass_ws_client):
    """Raumform, Waende, Fenster und Tueren speichern; Unsinn ablehnen."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    good = {"looks": {"flur": {"shape": {"k": "l", "cw": 4, "cd": 5.5, "r": 2}, "walls": [{"x": 0, "y": 5, "h": "niedrig", "c": "salbei"}],
            "ops": [{"t": "exit", "x": 3, "y": 0, "w": 2.5, "e": "binary_sensor.tuer", "b": "-", "c": "blue", "h": 2.1, "u": 0, "s": "r", "v": 1, "n": 2}], "items": [{"t": "part", "x": 2, "y": 2, "r": 1, "l": 6}, {"t": "lamp", "x": 1, "y": 1, "e": "light.flur", "s": 1.4, "h": 1.9, "g": "warm"}, {"t": "stairs", "x": 0, "y": 2, "l": 9, "b": 3, "m": 4, "f": "l", "p": "b", "dn": 1, "h": 2.5}]},
            "wc": {"shape": None, "ops": None}}}
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": good})
    assert (await ws.receive_json())["success"]
    bad = ({"shape": {"k": "x", "cw": 1, "cd": 1}}, {"shape": {"k": "l"}}, {"walls": [{"x": 0, "y": 0, "h": "krumm"}]}, {"ops": [{"t": "win", "x": 0, "y": 0}]}, {"ops": [{"t": "win", "x": 0, "y": 0, "w": 3, "h": 9}]})
    for nr, part in enumerate(bad, 2):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": {"looks": {"a": part}}})
        assert not (await ws.receive_json())["success"], part


async def test_house_sizes_and_rules(hass, hass_ws_client):
    """Haus, Standardmasse, Moebelgroessen, Lichtregeln und Reinigungsplan (0.17.0)."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    good = {
        "energy": False, "head_solar": False, "energy_price": 0.3207,
        "signs": {"wc": [2.5, 3.35]}, "sign_text": "name",
        "house_rooms": {"balkon": "og", "pv": "__dach", "schuppen": "-"},
        "op_std": {"win": {"w": 1.2, "h": 1.3, "u": 0.9, "c": "white", "n": 2}, "door": {"c": ""}},
        "looks": {"balkon": {"rail": 3, "lift": 3.5, "base": 1, "items": [{"t": "tub", "x": 0, "y": 0, "iw": 1.7, "id": 0.75, "ih": 0.6, "iz": 0}]}},
        "light_rules": {"flur": {"on": True, "motion": ["binary_sensor.a"], "lights": ["light.a"], "cond": "lux", "after": 10}},
        "light_times": {"day": "07:00", "night_ct": 1500},
        "clean_plans": {"p1": {"on": True, "vacuum": "vacuum.og", "areas": ["kuche"], "days": [0, 3], "time": "19:30"}},
    }
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": good})
    assert (await ws.receive_json())["success"]
    for nr, bad in enumerate((
        {"op_std": {"dach": {}}}, {"signs": {"wc": [1]}}, {"sign_text": "gross"}, {"energy_price": 32.07}, {"looks": {"balkon": {"rail": 4}}}, {"looks": {"balkon": {"lift": 10}}}, {"looks": {"balkon": {"base": 2}}},
        {"light_rules": {"flur": {"after": 0}}}, {"light_rules": {"flur": {"cond": "mond"}}},
        {"light_times": {"day": "7"}}, {"clean_plans": {"p1": {"days": [7]}}}, {"clean_plans": {"p1": {"time": ""}}},
    ), start=2):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": bad})
        assert not (await ws.receive_json())["success"], bad
    await ws.send_json({"id": 20, "type": "home_panel/config/subscribe"})
    assert (await ws.receive_json())["success"]
    config = (await ws.receive_json())["event"]
    assert config["light_times"]["eve"] == "19:00" and config["light_times"]["night_ct"] == 1500
    assert config["light_state"]["flur"]["automations"] == [] and "p1" in config["plan_state"]["plans"]


async def test_save_needs_admin(hass, hass_ws_client, hass_read_only_access_token):
    """Normale Benutzer duerfen nichts verstellen."""
    await _setup(hass)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json({"id": 1, "type": "home_panel/config/save", "config": {"title": "x"}})
    assert (await ws.receive_json())["error"]["code"] == "unauthorized"


async def test_devices_have_their_own_settings(hass, hass_ws_client):
    """Eigene Werte eines Geraets aendern das Gemeinsame nicht."""
    await _setup(hass)
    ws = await hass_ws_client(hass)

    async def send(**msg):
        await ws.send_json_auto_id(msg)
        return await ws.receive_json()

    save = {"type": "home_panel/config/save"}
    dev = "tablet-1234"
    assert not (await send(**save, device=dev, config={"title": "X"}))["success"]      # unbekannt
    own = {"name": "Wandtablet", "config": {"accent": "#112233"}}
    assert (await send(type="home_panel/device/save", device=dev, data=own))["success"]
    assert (await send(**save, device=dev, config={"title": "Flur"}))["success"]
    assert (await send(**save, config={"title": "Alle"}))["success"]
    data = hass.data[DOMAIN]
    assert data["config"]["title"] == "Alle" and "accent" not in data["config"]
    assert data["devices"][dev] == {"name": "Wandtablet", "config": {"accent": "#112233", "title": "Flur"}}
    # Was das Zuhause beschreibt, gilt immer fuer alle
    assert not (await send(**save, device=dev, config={"quick_passes": 2}))["success"]
    bad = {"name": "X", "config": {"absences": []}}
    assert not (await send(type="home_panel/device/save", device=dev, data=bad))["success"]
    assert (await send(type="home_panel/device/save", device=dev, data=None))["success"]
    assert data["devices"] == {}


async def test_export_import_and_way_back(hass, hass_client, hass_ws_client, hass_storage):
    """Export ergibt eine Datei, die sich wieder einspielen laesst; der alte Stand bleibt."""
    await _setup(hass)
    ws = await hass_ws_client(hass)

    async def send(**msg):
        await ws.send_json_auto_id(msg)
        return await ws.receive_json()

    look = {"shape": {"k": "f", "cw": 6, "cd": 20, "cw2": 11, "cd2": 21, "r": 0}, "rad": 1,
            "ops": [{"t": "door", "x": 3, "y": 0, "w": 3, "to": "bad"}, {"t": "rad", "x": 0, "y": 3, "w": 3}]}
    config = {"title": "Vorher", "looks": {"flur": look}}
    assert (await send(type="home_panel/config/save", config=config))["success"]
    device = {"name": "iPhone", "config": {"columns_phone": 1}}
    assert (await send(type="home_panel/device/save", device="iphone-1", data=device))["success"]
    res = await (await hass_client()).get("/api/home_panel/export")
    assert res.status == 200 and "attachment" in res.headers["Content-Disposition"]
    file = json.loads(await res.text())
    assert file["app"] == "home-panel" and file["version"] == VERSION
    assert file["config"] == config and file["devices"] == {"iphone-1": device}

    replace = {"type": "home_panel/config/replace"}
    assert (await send(**replace, config={}, devices={}))["success"]                   # zuruecksetzen
    data = hass.data[DOMAIN]
    assert data["config"] == {"level": LEVEL} and data["devices"] == {}
    parts = {k: file[k] for k in ("config", "level", "devices")}
    assert (await send(**replace, **parts))["success"]
    assert data["config"]["looks"] == {"flur": look} and data["devices"] == {"iphone-1": device}
    assert hass_storage["home_panel.config"]["data"]["devices"] == {"iphone-1": device}
    # Fehlerhafte Datei: nichts aendert sich
    assert not (await send(**replace, config={"title": 5}))["success"]
    assert data["config"]["title"] == "Vorher"
    # Zurueck zum Stand vor dem letzten Import (hier: leer) und wieder vor
    assert (await send(**replace, previous=True))["success"]
    assert "title" not in data["config"]
    assert (await send(**replace, previous=True))["success"]
    assert data["config"]["title"] == "Vorher"


async def test_only_admins_export_and_import(hass, hass_client, hass_ws_client, hass_read_only_access_token):
    """Normale Benutzer duerfen weder exportieren noch Einstellungen ersetzen."""
    await _setup(hass)
    client = await hass_client(hass_read_only_access_token)
    assert (await client.get("/api/home_panel/export")).status == 401
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    for msg in ({"type": "home_panel/config/replace", "config": {}},
                {"type": "home_panel/device/save", "device": "tablet-1", "data": None}):
        await ws.send_json_auto_id(msg)
        assert not (await ws.receive_json())["success"]


async def test_floor_plan_is_shared(hass, hass_ws_client, hass_storage):
    """Grundriss und Raumbilder gehoeren allen; eigene aus 0.11.0 fuellen nur Luecken."""
    own = {"title": "Tablet", "plan": {"bad": [9, 9], "wc": [1, 1]}, "looks": {"wc": {"w": 5}}, "house_floors": ["eg"]}
    old = {"plan": {"bad": [0, 0]}, "level": 1, "devices": {"tablet-1": {"name": "T", "config": own}}}
    hass_storage["home_panel.config"] = {"version": 1, "data": json.loads(json.dumps(old))}
    await _setup(hass)
    data = hass.data[DOMAIN]
    assert data["config"]["plan"] == {"bad": [0, 0], "wc": [1, 1]}
    assert data["config"]["looks"] == {"wc": {"w": 5}} and data["config"]["house_floors"] == ["eg"]
    assert data["devices"]["tablet-1"]["config"] == {"title": "Tablet"}
    assert hass_storage["home_panel.config_0_11_0"]["data"] == old             # Weg zurueck
    ws = await hass_ws_client(hass)
    # Ein Geraet darf keinen eigenen Grundriss mehr speichern
    await ws.send_json_auto_id({"type": "home_panel/config/save", "device": "tablet-1", "config": {"plan": {}}})
    assert not (await ws.receive_json())["success"]
    # Datei aus 0.11.0 laesst sich weiter importieren
    await ws.send_json_auto_id({"type": "home_panel/config/replace", "config": {}, "devices": old["devices"]})
    assert (await ws.receive_json())["success"]
    assert data["config"]["plan"] == own["plan"] and "plan" not in data["devices"]["tablet-1"]["config"]


def test_saver_layout_class_is_unique():
    """Die Klasse "duo" gehoert dem Bildschirmschoner; doppelt vergeben zerstoert sie sein Layout."""
    base = Path(__file__).parents[1] / "custom_components" / DOMAIN / "frontend"
    for file in base.glob("*.js"):
        if file.name != "home-panel.js":
            assert ".duo" not in file.read_text(encoding="utf-8"), file.name


def test_settings_page_scrolls() -> None:
    """Keine Regel fuer "main" darf die Einstellungsseite (main.spage) am Scrollen hindern."""
    text = (Path(__file__).parents[1] / "custom_components" / DOMAIN / "frontend" / "home-panel.js").read_text(encoding="utf-8")
    assert ".tablet main{overflow:hidden}" not in text
    assert ".tablet main:not(.spage){overflow:hidden}" in text


async def test_wall_color(hass, hass_ws_client):
    """Wandfarbe fuer das ganze Haus: nur bekannte Farben, "keine Waende" gehoert zum Raum."""
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    ws = await hass_ws_client(hass)
    for color, ok in (("salbei", True), ("", True), ("keine", False), ("pink", False)):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"wall_color": color}})
        assert (await ws.receive_json())["success"] is ok


async def test_guest_devices(hass, hass_ws_client):
    """Geraete zusaetzlich in anderen Raeumen: fuer alle Bildschirme gleich, nicht je Geraet."""
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    ws = await hass_ws_client(hass)
    guests = {"kuche": ["light.lichterkette"], "esszimmer": ["light.lichterkette"]}
    await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"guests": guests}})
    assert (await ws.receive_json())["success"] and hass.data[DOMAIN]["config"]["guests"] == guests
    await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"guests": {"kuche": "light.x"}}})
    assert not (await ws.receive_json())["success"]
    await ws.send_json_auto_id({"type": "home_panel/device/save", "device": "abcd", "data": {"name": "Tablet", "config": {"guests": guests}}})
    assert not (await ws.receive_json())["success"]


async def test_tv_with_ambilight(hass, hass_ws_client):
    """Fernseher mit Ambilight: Lampe und Erkennung stehen beim Moebel."""
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    ws = await hass_ws_client(hass)
    tv = {"t": "tva", "x": 0, "y": 3, "r": 0, "e": "light.ambilight", "v": "sensor.tv_power"}
    await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"looks": {"wohnzimmer": {"items": [tv]}}}})
    assert (await ws.receive_json())["success"]
    assert hass.data[DOMAIN]["config"]["looks"]["wohnzimmer"]["items"] == [tv]


async def test_pergola(hass, hass_ws_client):
    """Pergola mit eigenen Massen: Antrieb der Lamellen und Lichtband stehen beim Moebel."""
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    ws = await hass_ws_client(hass)
    item = {"t": "pergola", "x": 1, "y": 1, "r": 1, "iw": 2.4, "id": 6, "ih": 2.5, "v": "cover.lamellen", "e": "light.band"}
    await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"looks": {"balkon": {"items": [item]}}}})
    assert (await ws.receive_json())["success"]


def test_license_text():
    """Der Lizenztext im Panel entspricht der Datei LICENSE."""
    import json
    from pathlib import Path

    root = Path(__file__).parent.parent
    code = (root / "custom_components/home_panel/frontend/settings.js").read_text()
    shown = json.loads(code.split("const LICENSE = ", 1)[1].split("];", 1)[0] + "]")
    assert " ".join(shown).split() == (root / "LICENSE").read_text().split()


async def test_floor_for_all_rooms(hass, hass_ws_client):
    """Jeder Boden aus raum.js laesst sich fuer alle Raeume speichern, unbekannte nicht."""
    text = (Path(__file__).parent.parent / "custom_components/home_panel/frontend/raum.js").read_text()
    floors = re.findall(r"(\w+): \[tr\(\"", re.search(r"export const FLOORS = \{(.*?)\};", text, re.S)[1])
    assert "eiche" in floors and "sand" in floors
    await _setup(hass)
    ws = await hass_ws_client(hass)
    for nr, floor in enumerate([*floors, "", "lava"], 1):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": {"floor_all": floor}})
        assert (await ws.receive_json())["success"] is (floor != "lava"), floor


def test_every_setting_belongs_to_one_part():
    """Sicherung: Keine Einstellung darf fehlen oder doppelt sein, jeder Teil hat einen Namen."""
    from custom_components.home_panel.const import DEFAULT_CONFIG, OWN_PART, PARTS
    from custom_components.home_panel.websocket import CONFIG_SCHEMA

    keys = [key for part in PARTS.values() for key in part]
    assert sorted(keys) == sorted(DEFAULT_CONFIG) == sorted(str(k) for k in CONFIG_SCHEMA.schema)
    text = (Path(__file__).parent.parent / "custom_components/home_panel/frontend/sicherung.js").read_text(encoding="utf-8")
    names = re.search(r"PART_INFO = \{(.*?)\n\};", text, re.S)[1]
    assert set(re.findall(r"^  (\w+): \[", names, re.M)) == set(PARTS) and OWN_PART in text


async def test_backup_in_parts(hass, hass_client, hass_client_no_auth, hass_ws_client):
    """Ausgewaehlte Teile exportieren und wiederherstellen, alles andere bleibt."""
    await _setup(hass)
    ws, data = await hass_ws_client(hass), hass.data[DOMAIN]

    async def send(**msg):
        await ws.send_json_auto_id(msg)
        return await ws.receive_json()

    replace = {"type": "home_panel/config/replace"}
    old = {"title": "Alt", "looks": {"bad": {"w": 8}, "flur": {"w": 9}}, "plan": {"bad": [1, 1]}, "tablet": {"on": True, "off": 5}}
    dev = {"iphone-1": {"name": "iPhone", "config": {"columns_phone": 1}}}
    assert (await send(**replace, config=old, devices=dev))["success"]
    client = await hass_client()
    full = json.loads(await (await client.get("/api/home_panel/export")).text())
    assert full["config"] == {**old, "setup": True} and full["devices"] == dev and len(full["parts"]) == 11
    # Unterschriebene Adresse wie im Panel, ohne Anmeldung
    path = (await send(type="auth/sign_path", path="/api/home_panel/export?parts=raeume,wandpanel"))["result"]["path"]
    res = await (await hass_client_no_auth()).get(path)
    assert res.status == 200 and "auswahl" in res.headers["Content-Disposition"]
    some = json.loads(await res.text())
    assert some["config"] == {k: old[k] for k in ("looks", "plan", "tablet")} and some["devices"] == {} and some["parts"] == ["raeume", "wandpanel"]
    assert (await client.get("/api/home_panel/export?parts=quatsch")).status == 400

    new = {"title": "Neu", "looks": {"bad": {"w": 5}, "wc": {"w": 4}}, "wall_color": "weiss", "tablet": {"on": False}}
    async def start():
        assert (await send(**replace, config=new, devices={}))["success"]

    def now():
        return {k: v for k, v in data["config"].items() if k not in ("level", "setup")}

    body = {"config": full["config"], "level": full["level"], "devices": full["devices"]}
    # Ein Teil: nur das Wandpanel
    await start()
    assert (await send(**replace, **body, parts=["wandpanel"]))["success"]
    assert now() == {**new, "tablet": old["tablet"]} and data["devices"] == {}
    # Grundriss: vollstaendig ersetzt. Was in der Datei fehlt, steht wieder auf der Vorgabe
    await start()
    assert (await send(**replace, **body, parts=["raeume"]))["success"]
    assert now() == {"title": "Neu", "tablet": new["tablet"], "looks": old["looks"], "plan": old["plan"]}
    # Einzelne Raeume: alles andere bleibt
    await start()
    assert (await send(**replace, **body, parts=["raeume"], rooms=["bad"]))["success"]
    assert now() == {**new, "looks": {"bad": {"w": 8}, "wc": {"w": 4}}}
    # Nur die eigenen Werte der Geraete, danach zurueck zum Stand davor
    await start()
    assert (await send(**replace, **body, parts=["geraete_eigen"]))["success"]
    assert now() == new and data["devices"] == dev
    assert (await send(**replace, previous=True))["success"]
    assert now() == new and data["devices"] == {}
    for bad in ({"parts": []}, {"parts": ["x"]}):
        assert not (await send(**replace, **body, **bad))["success"]


async def test_signs_upgrade(hass, hass_ws_client, hass_storage):
    """"Nur Name" zeigte bis 0.46.0 auch Meldungen. Das bleibt nach dem Update so, auf iPhone und Geraeten auch."""
    from custom_components.home_panel.const import STORAGE_KEY
    hass_storage[STORAGE_KEY] = {"version": 1, "data": {"level": 2, "sign_text": "name", "phone": {"sign_text": "keine"},
        "devices": {"tablet_0001": {"name": "Tablet", "config": {"sign_text": "name"}}}}}
    await _setup(hass)
    data, ws = hass.data[DOMAIN], await hass_ws_client(hass)
    for config in (data["config"], data["devices"]["tablet_0001"]["config"]):
        assert config["sign_text"] == "wert" and config["sign_show"] == ["robot", "openings"]
    assert data["config"]["phone"] == {"sign_text": "keine"}

    async def send(config):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": config})
        return (await ws.receive_json())["success"]

    assert await send({"sign_show": ["media", "temp"], "sign_icons": [], "sign_count": 2, "phone": {"sign_count": 3}})
    for bad in ({"sign_show": ["x"]}, {"sign_count": 4}, {"sign_icons": ["robot"]}):
        assert not await send(bad)


async def test_solar_upgrade(hass, hass_storage):
    """Die Solaranlage kommt einmalig in eigene Listen, auch auf iPhone, in Raeumen und auf Geraeten."""
    from custom_components.home_panel.const import LEVEL, STORAGE_KEY
    hass_storage[STORAGE_KEY] = {"version": 1, "data": {"level": 3, "detail_show": ["picture", "light"],
        "rooms": {"dach": {"detail": ["light"]}, "bad": {"tile": ["temp"]}}, "phone": {"detail_show": ["light", "picture"]},
        "devices": {"tablet_0001": {"name": "Tablet", "config": {"detail_show": ["switch"]}}}}}
    await _setup(hass)
    config = hass.data[DOMAIN]["config"]
    assert config["detail_show"] == ["picture", "solar", "light"] and config["level"] == LEVEL
    assert config["rooms"] == {"dach": {"detail": ["solar", "light"]}, "bad": {"tile": ["temp"]}}
    assert config["phone"]["detail_show"] == ["light", "picture", "solar"]
    assert hass.data[DOMAIN]["devices"]["tablet_0001"]["config"]["detail_show"] == ["solar", "switch"]


async def test_solar_choice_stays(hass, hass_storage):
    """Wer die Solaranlage danach abwaehlt, bekommt sie nicht zurueck."""
    from custom_components.home_panel.const import LEVEL, STORAGE_KEY
    hass_storage[STORAGE_KEY] = {"version": 1, "data": {"level": LEVEL, "detail_show": ["light"]}}
    await _setup(hass)
    assert hass.data[DOMAIN]["config"]["detail_show"] == ["light"]


async def test_floor_side(hass, hass_ws_client):
    """Rechte Spalte je Etage: nur bekannte Arten, leer = Statuskarten des Hauses."""
    await _setup(hass)
    ws = await hass_ws_client(hass)

    async def send(value):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"floor_side": value}})
        return (await ws.receive_json())["success"]

    assert await send({"aussen": ["cover", "light"], "eg": []})
    assert hass.data[DOMAIN]["config"]["floor_side"] == {"aussen": ["cover", "light"], "eg": []}
    for bad in ({"eg": ["x"]}, {"": []}, {"eg": "light"}, ["light"]):
        assert not await send(bad)


def test_side_kinds_match_frontend():
    """Panel und Integration kennen dieselben Arten."""
    import re
    from pathlib import Path
    from custom_components.home_panel.const import SIDE_KINDS
    code = (Path(__file__).parents[1] / "custom_components/home_panel/frontend/settings.js").read_text("utf-8")
    line = re.search(r"export const SIDE = \{(.*?)\};", code)[1]
    assert re.findall(r"(\w+): tr\(\"", line) == SIDE_KINDS


async def test_sign_per_room(hass, hass_ws_client):
    """Eigene Angaben eines Raums auf dem Namensschild."""
    await _setup(hass)
    ws = await hass_ws_client(hass)

    async def send(rooms):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"rooms": rooms}})
        return (await ws.receive_json())["success"]

    assert await send({"dach": {"sign": ["value"]}, "bad": {"sign": [], "tile": ["temp"]}})
    assert hass.data[DOMAIN]["config"]["rooms"]["dach"] == {"sign": ["value"]}
    assert not await send({"dach": {"sign": ["x"]}})


def test_settings_pages_exist():
    """Jede Seite der Gliederung gibt es, auch die Ziele alter Kennungen."""
    import re
    from pathlib import Path
    code = (Path(__file__).parents[1] / "custom_components/home_panel/frontend/settings.js").read_text("utf-8")
    nav = code[code.index("  const NAV = ["):code.index("  const scenesOf")]
    pages = code[code.index("  const PAGES = {"):code.index("  function roomPage")]
    boards = set(re.findall(r'\[k \+ "_(\w+)", "mdi:', code))
    assert boards == set(re.findall(r'put\("(\w+)"', pages))
    listed = {i for i in re.findall(r'\["([a-z]+)", "mdi:[^"]+", tr\("[^"]+"\)(?!, tr\()', nav)}
    known = set(re.findall(r'(?:^|[\s,{])([a-z]+): ?(?:\(a\) =>|auto\.|rules\.|dev\.|bk\.|akku\.|H\.|editor\.)', pages))
    assert listed and sorted(listed - known) == []
    ids = listed | {f"{k}_{b}" for k in "tm" for b in boards}
    moved = dict(re.findall(r'(\w+): "(\w+)"', re.search(r"const MOVED = \{(.*?)\}", code)[1]))
    assert sorted(set(moved.values()) - ids) == [] and not set(moved) & ids


async def test_setup_flag(hass, hass_ws_client, hass_storage):
    """Der Assistent startet nur bei einer neuen Einrichtung von selbst."""
    from custom_components.home_panel.backup import merge, upgrade

    fresh, old, reset = {}, {"title": "Alt", "level": 4}, {"level": 0}
    for config in (fresh, old, reset):
        upgrade(config)
    assert "setup" not in fresh and "setup" not in reset and old["setup"] is True
    # halb fertig und neu gestartet: bleibt offen
    half = {"title": "Halb", "level": 5}
    upgrade(half)
    assert "setup" not in half
    # einzelne Teile zuruecksetzen startet ihn nicht neu
    assert merge({"setup": True, "title": "Neu"}, {}, ["anzeige"]) == {"setup": True}

    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "home_panel/config/subscribe"})
    await ws.receive_json()
    assert (await ws.receive_json())["event"]["setup"] is False
    await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"setup": True}})
    got = [await ws.receive_json(), await ws.receive_json()]
    assert any(m.get("event", {}).get("setup") is True for m in got)


def test_smoke_card_upgrade():
    """Die Karte der Rauchmelder bleibt nach dem Update sichtbar und danach abgewaehlt, wenn man sie abwaehlt."""
    from custom_components.home_panel.backup import upgrade, upgrade_devices

    saved = {"level": 5, "cards": ["light"], "phone": {"cards": ["cover"]}}
    upgrade(saved)
    assert saved["cards"] == ["light", "smoke"] and saved["phone"]["cards"] == ["cover", "smoke"]
    devices = {"a": {"config": {"cards": []}}, "b": {"config": {"title": "x"}}}
    upgrade_devices(devices, 5)
    assert devices == {"a": {"config": {"cards": ["smoke"]}}, "b": {"config": {"title": "x"}}}
    off = {"level": 6, "cards": ["light"]}
    upgrade(off)
    assert off["cards"] == ["light"]
