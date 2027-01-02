"""Websocket-Befehle: Einstellungen lesen (live) und speichern."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

try:
    import probatio as vol            # ab HA 2026.12 (Nachfolger von voluptuous)
except ImportError:
    import voluptuous as vol          # bis HA 2026.11

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)

from .backup import async_store, merge, share_home, snapshot, upgrade, upgrade_devices
from .const import AWAY_DEFAULTS, BATTERY_DEFAULTS, DEFAULT_CONFIG, DEVICE_KEYS, DOMAIN, LEVEL, LIGHT_DEFAULTS, LIGHT_TIMES, OWN_PART, PARTS, PHONE_KEYS, PLAN_DEFAULTS, SHADE_DEFAULTS, SIDE_KINDS, SIGNAL_CONFIG, SMOKE_DEFAULTS, SURPLUS_DEFAULTS, TABLET_DEFAULTS
from .media import async_queue, async_queue_do
from .texte import tr

_IDS = vol.All([str], vol.Length(max=2000))

_KEYS = vol.All([vol.All(str, vol.Length(max=30))], vol.Length(max=40))
# Angaben auf den Namensschildern, fuer alle (sign_show) oder je Raum (rooms.<Raum>.sign)
_SIGN = vol.All(
    [vol.In(["robot", "openings", "media", "machine", "cover", "heat", "temp", "humidity", "value"])],
    vol.Length(max=9),
)
_DAY = vol.Match(r"^\d{4}-\d{2}-\d{2}$")       # Datum wie 2026-12-29

_NUM = vol.All(vol.Any(int, float), vol.Range(min=-100, max=300))
_NAME = vol.Match(r"^[a-z0-9_]{1,20}$")        # Kennung eines Moebels, Bodens usw.
_SPOT = vol.All([vol.Any(vol.In(["l", "r", "-"]), _NUM)], vol.Length(min=2, max=2))
_PAINT = vol.Match(r"^([a-z0-9_]{1,20}|#[0-9a-fA-F]{6})$")   # Farbe eines Moebels: Name oder frei gewaehlt
_SIZE = vol.All(vol.Any(int, float), vol.Range(min=0.05, max=6))
_WALL = vol.All(vol.Any(int, float), vol.Range(min=0.5, max=3))   # Wandhoehe in m
_LOOK = {                                      # Einrichtung eines Raums, siehe raum.js
    # Groesse in Einheiten zu 0,3 m; 0,1 m sind eine Drittel-Einheit
    vol.Optional("w"): vol.All(vol.Any(int, float), vol.Range(min=3, max=67)),
    vol.Optional("d"): vol.All(vol.Any(int, float), vol.Range(min=3, max=67)),
    vol.Optional("floor"): _NAME,
    vol.Optional("wall"): _NAME,
    vol.Optional("win"): _SPOT,
    vol.Optional("outer"): _SPOT,
    vol.Optional("inner"): _SPOT,
    # Form: Ausschnitt (cw x cd) aus dem Rechteck, r = Drehung in Vierteln
    vol.Optional("shape"): vol.Any(
        None,
        {
            vol.Required("k"): vol.In(["l", "t", "u", "z", "f"]),
            vol.Required("cw"): _NUM,
            vol.Required("cd"): _NUM,
            vol.Optional("cw2"): _NUM,             # zweiter Ausschnitt der Flur-Form
            vol.Optional("cd2"): _NUM,
            vol.Optional("r", default=0): vol.All(int, vol.Range(min=0, max=3)),
        },
    ),
    # Fenster und Tueren: Art, Punkt auf der Wand, Breite, Kontakt, Rollladen
    vol.Optional("ops"): vol.Any(
        None,
        vol.All(
            [
                {
                    vol.Required("t"): _NAME,
                    vol.Required("x"): _NUM,
                    vol.Required("y"): _NUM,
                    vol.Required("w"): _NUM,
                    vol.Optional("e"): vol.All(str, vol.Length(max=255)),
                    vol.Optional("b"): vol.All(str, vol.Length(max=255)),
                    vol.Optional("c"): _NAME,           # Farbe von Tuerblatt oder Rahmen
                    vol.Optional("s"): vol.In(["l", "r"]),   # Anschlag links oder rechts
                    vol.Optional("v"): vol.In([0, 1]),       # 1 = oeffnet nach aussen
                    vol.Optional("n"): vol.All(int, vol.Range(min=1, max=4)),   # Fluegel
                    vol.Optional("to"): vol.All(str, vol.Length(max=255)),   # Raum hinter der Tuer
                    vol.Optional("h"): vol.All(vol.Any(int, float), vol.Range(min=0.1, max=2.5)),  # Hoehe in m
                    vol.Optional("u"): vol.All(vol.Any(int, float), vol.Range(min=0, max=2.5)),    # Unterkante in m
                }
            ],
            vol.Length(max=30),
        ),
    ),
    # 1 = Heizkoerper steht in "ops" (verschoben oder entfernt), sonst automatisch
    vol.Optional("rad"): vol.In([0, 1]),
    vol.Optional("rail"): vol.In([0, 1, 2, 3]),    # Rand im Freien: 1 = Glas, 2 = gemauerte Bruestung, 3 = Attika (Blechkante am Flachdach)
    vol.Optional("lift"): vol.All(vol.Any(int, float), vol.Range(min=0, max=9)),   # Hoehe ueber dem Boden im Grundriss (m)
    vol.Optional("base"): vol.In([0, 1]),       # darunter: 1 = Hauswand, 0 = nichts
    vol.Optional("man"): vol.All([_NUM], vol.Length(min=2, max=2)),   # Platz der Person
    # Einzelne Waende: Punkt auf der Wand, Hoehe, Farbe
    vol.Optional("walls"): vol.All(
        [
            {
                vol.Required("x"): _NUM,
                vol.Required("y"): _NUM,
                vol.Optional("h"): vol.In(["hoch", "niedrig", "keine"]),
                vol.Optional("c"): _NAME,
            }
        ],
        vol.Length(max=40),
    ),
    vol.Optional("items"): vol.All(
        [
            {
                vol.Required("t"): _NAME,
                vol.Required("x"): _NUM,
                vol.Required("y"): _NUM,
                vol.Optional("r", default=0): vol.All(int, vol.Range(min=0, max=3)),
                vol.Optional("c"): _PAINT,
                vol.Optional("c2"): _PAINT,         # zweite Farbe, z. B. Arbeitsplatte oder Fronten
                vol.Optional("l"): _NUM,            # Laenge, z. B. von Trennwaenden
                vol.Optional("s"): vol.All(vol.Any(int, float), vol.Range(min=0.5, max=3)),   # Leuchte: Groesse
                vol.Optional("h"): vol.All(vol.Any(int, float), vol.Range(min=0, max=3)),     # Leuchte: Hoehe in m
                vol.Optional("g"): _NAME,           # Leuchte: feste Lichtfarbe
                # Moebel mit eigenen Massen in Metern: Breite, Tiefe, Hoehe, Abstand zum Boden
                vol.Optional("iw"): _SIZE,
                vol.Optional("id"): _SIZE,
                vol.Optional("ih"): _SIZE,
                vol.Optional("iz"): vol.All(vol.Any(int, float), vol.Range(min=0, max=2.5)),
                vol.Optional("b"): _NUM,            # Treppe: Breite
                vol.Optional("m"): _NUM,            # Treppe: zweiter Lauf
                vol.Optional("f"): vol.In(["l", "r"]),       # Treppe: Kehre
                vol.Optional("p"): vol.In(["l", "r", "b"]),  # Treppe: Gelaender
                vol.Optional("dn"): vol.In([0, 1]),          # Treppe: 1 = nach unten
                vol.Optional("e"): vol.All(str, vol.Length(max=255)),            # Lampe, mit der eine Leuchte leuchtet
                vol.Optional("v"): vol.All(str, vol.Length(max=255)),            # Fernseher: laeuft, wenn dieses Geraet laeuft
            }
        ],
        vol.Length(max=60),
    ),
}

_PERCENT = vol.All(int, vol.Range(min=0, max=100))
_CLOCK = vol.Match(r"^(|([01]\d|2[0-3]):[0-5]\d)$")   # Uhrzeit wie 08:00, leer = keine
_ENTITY = vol.All(str, vol.Length(max=255))
_WATT = vol.All(vol.Any(int, float), vol.Range(min=0, max=10000))
_SHADE = {                                     # Regel eines Rollladens, siehe SHADE_DEFAULTS
    vol.Optional("on"): bool,
    vol.Optional("open"): _CLOCK,
    vol.Optional("close"): _CLOCK,
    vol.Optional("night"): _ENTITY,
    vol.Optional("window"): _ENTITY,
    vol.Optional("vent"): _PERCENT,
    vol.Optional("back"): bool,
    vol.Optional("sun"): bool,
    vol.Optional("azimuth"): vol.All(int, vol.Range(min=0, max=359)),
    vol.Optional("angle"): vol.All(int, vol.Range(min=10, max=90)),
    vol.Optional("elevation"): vol.All(int, vol.Range(min=0, max=60)),
    vol.Optional("temp_on"): vol.All(int, vol.Range(min=-10, max=45)),
    vol.Optional("temp_off"): vol.All(int, vol.Range(min=-15, max=44)),
    vol.Optional("sun_pos"): _PERCENT,
    vol.Optional("storm"): vol.All(int, vol.Range(min=0, max=150)),
    vol.Optional("presence"): vol.All([_ENTITY], vol.Length(max=20)),
    vol.Optional("devices"): vol.All(
        [{vol.Required("e"): _ENTITY, vol.Required("on"): _WATT, vol.Required("off"): _WATT}],
        vol.Length(max=20),
    ),
    vol.Optional("use_pos"): _PERCENT,
    vol.Optional("use_after"): vol.All(int, vol.Range(min=0, max=120)),
    vol.Optional("use_day"): bool,
    vol.Optional("use_sun"): bool,
    vol.Optional("scene"): _ENTITY,
}

_ENTITIES = vol.All([_ENTITY], vol.Length(max=40))
_TIME = vol.Match(r"^([01]\d|2[0-3]):[0-5]\d$")
_KELVIN = vol.All(int, vol.Range(min=1500, max=7000))
_DIM = vol.All(int, vol.Range(min=1, max=100))
_LIGHT = {                                     # Licht bei Bewegung, siehe LIGHT_DEFAULTS
    vol.Optional("on"): bool,
    vol.Optional("motion"): _ENTITIES,
    vol.Optional("doors"): _ENTITIES,
    vol.Optional("lights"): _ENTITIES,
    vol.Optional("night_lights"): _ENTITIES,
    vol.Optional("buttons"): _ENTITIES,
    vol.Optional("no_buttons"): _ENTITIES,
    vol.Optional("cond"): vol.In(["always", "sun", "lux"]),
    vol.Optional("sun"): vol.All(int, vol.Range(min=-15, max=40)),
    vol.Optional("lux_e"): _ENTITY,
    vol.Optional("lux"): vol.All(int, vol.Range(min=1, max=5000)),
    vol.Optional("after"): vol.All(int, vol.Range(min=5, max=7200)),
    vol.Optional("adapt"): bool,
    vol.Optional("devices"): vol.All(
        [{vol.Required("e"): _ENTITY, vol.Required("on"): _WATT}], vol.Length(max=20)
    ),
    vol.Optional("block"): _ENTITY,
}
_LIGHT_TIMES = {
    vol.Optional(key): kind
    for part in ("day", "eve", "night")
    for key, kind in ((part, _TIME), (f"{part}_bri", _DIM), (f"{part}_ct", _KELVIN))
}
_OPTION = vol.All(str, vol.Length(max=40))
_PLAN = {                                      # Reinigungsplan, siehe PLAN_DEFAULTS
    vol.Optional("on"): bool,
    vol.Optional("vacuum"): _ENTITY,
    vol.Optional("areas"): _ENTITIES,
    vol.Optional("days"): vol.All([vol.All(int, vol.Range(min=0, max=6))], vol.Length(max=7)),
    vol.Optional("time"): _TIME,
    vol.Optional("mode"): _OPTION,
    vol.Optional("fan"): _OPTION,
    vol.Optional("water"): _OPTION,
    vol.Optional("route"): _OPTION,
    vol.Optional("passes"): vol.All(int, vol.Range(min=1, max=3)),
    vol.Optional("away"): _ENTITIES,
}

_AWAY = {                                               # Anwesenheit simulieren (away.py)
    vol.Optional("on"): bool,
    vol.Optional("lights"): vol.All([vol.Match(r"^light\.[a-z0-9_]+$")], vol.Length(max=40)),
    vol.Optional("start"): _CLOCK,
    vol.Optional("end"): _TIME,
    vol.Optional("count"): vol.All(int, vol.Range(min=1, max=6)),
    vol.Optional("min"): vol.All(int, vol.Range(min=5, max=240)),
    vol.Optional("max"): vol.All(int, vol.Range(min=5, max=240)),
    vol.Optional("home"): bool,
    vol.Optional("until"): vol.Any("", _DAY),
}

_SMOKE = {                                              # Rauchmelder (smoke.py)
    vol.Optional("phones"): vol.All([vol.Match(r"^mobile_app_[a-z0-9_]+$")], vol.Length(max=20)),
    vol.Optional("sirens"): bool,
    vol.Optional("lights"): bool,
    vol.Optional("covers"): vol.All([vol.Match(r"^cover\.[a-z0-9_]+$")], vol.Length(max=40)),
    vol.Optional("service"): bool,
    vol.Optional("voice"): bool,
    vol.Optional("speakers"): vol.All([vol.Match(r"^media_player\.[a-z0-9_]+$")], vol.Length(max=40)),
    vol.Optional("volume"): vol.All(int, vol.Range(min=10, max=100)),
    vol.Optional("engine"): vol.Any("", vol.Match(r"^tts\.[a-z0-9_]+$")),
    vol.Optional("scope"): vol.All([vol.In(["voice", "lights", "covers"])], vol.Length(max=3)),
}

_SURPLUS = {                                            # Hinweis bei PV-Ueberschuss (surplus.py)
    vol.Optional("on"): bool,
    vol.Optional("soc"): vol.All(int, vol.Range(min=10, max=100)),
    vol.Optional("power"): vol.All(int, vol.Range(min=100, max=10000)),
    vol.Optional("share"): vol.All(int, vol.Range(min=0, max=200)),
    vol.Optional("devices"): vol.All([vol.Match(r"^sensor\.[a-z0-9_]+$")], vol.Length(max=20)),
    vol.Optional("phones"): vol.All([vol.Match(r"^mobile_app_[a-z0-9_]+$")], vol.Length(max=20)),
}


_TABLET = {                                             # Wandpanel (tablet.py, tablet.js)
    vol.Optional("on"): bool,
    vol.Optional("sensors"): vol.All([vol.Match(r"^binary_sensor\.[a-z0-9_]+$")], vol.Length(max=10)),
    vol.Optional("screen"): vol.Match(r"^(switch\.[a-z0-9_]+)?$"),
    vol.Optional("client"): vol.Match(r"^([a-z0-9-]{4,40})?$"),
    vol.Optional("power"): bool,
    vol.Optional("wake"): bool,
    vol.Optional("saver"): vol.All(int, vol.Range(min=0, max=240)),
    vol.Optional("off"): vol.All(int, vol.Range(min=0, max=240)),
    vol.Optional("night"): vol.In(["gleich", "dunkel", "aus"]),
    vol.Optional("from"): _TIME,
    vol.Optional("to"): _TIME,
    vol.Optional("bright"): vol.All(int, vol.Range(min=1, max=100)),
    vol.Optional("dim"): vol.All(int, vol.Range(min=1, max=100)),
    vol.Optional("smoke"): bool,
}


def _battery(rule: dict[str, Any]) -> dict[str, Any]:
    full = {**BATTERY_DEFAULTS, **rule}
    if full["low"] >= full["high"]:
        raise vol.Invalid(tr("Die untere Grenze muss unter der oberen liegen"))
    return rule


_BATTERY = vol.All(                                     # Akku nach Prognose (battery.py)
    {
        vol.Optional("mode"): vol.In(["off", "watch", "on"]),
        vol.Optional("style"): vol.In(["fix", "dyn"]),
        vol.Optional("min"): vol.All(int, vol.Range(min=5, max=90)),
        vol.Optional("least"): vol.All(int, vol.Range(min=0, max=500)),
        vol.Optional("limit"): vol.All(int, vol.Range(min=50, max=2500)),
        vol.Optional("low"): vol.All(int, vol.Range(min=5, max=95)),
        vol.Optional("high"): vol.All(int, vol.Range(min=10, max=100)),
        vol.Optional("days"): vol.In([7, 14, 30, 90]),
        vol.Optional("use"): vol.All(vol.Any(int, float), vol.Range(min=0, max=200)),
    },
    _battery,
)

# Nur diese Felder werden angenommen, alles andere lehnt HA ab.
_FIELDS = vol.Schema(
    {
        vol.Optional("setup"): bool,
        vol.Optional("title"): vol.All(str, vol.Length(max=60)),
        vol.Optional("theme"): vol.In(["auto", "hell", "dunkel"]),
        vol.Optional("accent"): vol.Match(r"^#[0-9a-fA-F]{6}$"),
        vol.Optional("tone"): vol.In(["leinen", "nebel", "neutral", "getoent"]),
        vol.Optional("weather"): str,
        vol.Optional("idle_minutes"): vol.All(int, vol.Range(min=0, max=60)),
        vol.Optional("area_order"): _IDS,
        vol.Optional("hidden_areas"): _IDS,
        vol.Optional("hidden_kinds"): _KEYS,
        vol.Optional("hidden_entities"): _IDS,
        vol.Optional("shown_entities"): _IDS,
        vol.Optional("locked_entities"): _IDS,
        vol.Optional("calendars"): _IDS,
        vol.Optional("todo_lists"): _IDS,
        vol.Optional("saver_minutes"): vol.All(int, vol.Range(min=0, max=240)),
        vol.Optional("saver_color"): vol.Match(r"^#[0-9a-fA-F]{6}$"),
        vol.Optional("saver_show"): [
            vol.In(["clock", "date", "weather", "events", "todo"])
        ],
        vol.Optional("tile_show"): _KEYS,
        vol.Optional("detail_show"): _KEYS,
        vol.Optional("cards"): _KEYS,
        vol.Optional("rooms"): {
            str: {vol.Optional("tile"): _KEYS, vol.Optional("detail"): _KEYS, vol.Optional("sign"): _SIGN}
        },
        vol.Optional("sensors"): {str: vol.In(["raum", "kachel"])},
        vol.Optional("quiet_entities"): _IDS,
        vol.Optional("openings"): {str: vol.In(["fenster", "aussentuer", "zimmertuer"])},
        vol.Optional("inner_doors"): bool,
        vol.Optional("hidden_persons"): _IDS,
        vol.Optional("absences"): vol.All(
            [
                {
                    vol.Required("person"): str,
                    vol.Required("from"): _DAY,
                    vol.Required("to"): _DAY,
                    vol.Optional("text", default=""): vol.All(str, vol.Length(max=60)),
                }
            ],
            vol.Length(max=100),
        ),
        vol.Optional("looks"): {str: _LOOK},
        vol.Optional("plan"): {str: vol.All([_NUM], vol.Length(min=2, max=2))},
        vol.Optional("columns"): vol.All(int, vol.Range(min=0, max=6)),
        vol.Optional("columns_phone"): vol.All(int, vol.Range(min=1, max=3)),
        vol.Optional("floor_view"): vol.In(["plan", "kacheln"]),
        vol.Optional("start"): vol.In(["raeume", "haus"]),
        vol.Optional("start_floor"): str,
        vol.Optional("house_floors"): _IDS,
        vol.Optional("wall_room"): _WALL,
        vol.Optional("wall_house"): _WALL,
        vol.Optional("wall_fit"): bool,
        vol.Optional("guests"): {vol.All(str, vol.Length(max=255)): _ENTITIES},
        vol.Optional("floor_all"): vol.In(["", "holz", "hell", "eiche", "dunkel", "fliese", "sand", "anthrazit", "teppich", "deck", "rasen", "gruendach"]),
        vol.Optional("wall_color"): vol.In(["", "creme", "weiss", "grau", "salbei", "himmel", "rose", "ocker"]),
        vol.Optional("house_rooms"): {str: vol.All(str, vol.Length(max=255))},
        vol.Optional("signs"): {str: vol.All([_NUM], vol.Length(min=2, max=2))},
        vol.Optional("presence"): vol.In(["schild", "figur"]),
        vol.Optional("sign_text"): vol.In(["wert", "name", "keine"]),
        vol.Optional("sign_show"): _SIGN,
        vol.Optional("sign_icons"): vol.All([vol.In(["light", "motion", "media"])], vol.Length(max=3)),
        vol.Optional("sign_count"): vol.All(int, vol.Range(min=1, max=3)),
        vol.Optional("op_std"): {
            vol.In(["win", "french", "door", "exit"]): {
                vol.Optional("w"): _SIZE,
                vol.Optional("h"): _SIZE,
                vol.Optional("u"): vol.All(vol.Any(int, float), vol.Range(min=0, max=2.5)),
                vol.Optional("c"): vol.Any("", _NAME),
                vol.Optional("n"): vol.All(int, vol.Range(min=0, max=4)),
            }
        },
        vol.Optional("shades"): {vol.Match(r"^cover\.[a-z0-9_]+$"): _SHADE},
        vol.Optional("light_rules"): {vol.All(str, vol.Length(max=255)): _LIGHT},
        vol.Optional("light_times"): _LIGHT_TIMES,
        vol.Optional("away"): _AWAY,
        vol.Optional("clean_plans"): {_NAME: _PLAN},
        vol.Optional("machines"): bool,
        vol.Optional("badges"): bool,
        vol.Optional("side_picture"): bool,
        vol.Optional("floor_side"): {vol.All(str, vol.Length(min=1, max=100)): [vol.In(SIDE_KINDS)]},
        vol.Optional("media"): bool,
        vol.Optional("players"): {vol.Match(r"^media_player\.[a-z0-9_]+$"): vol.In(["an", "aktiv", "aus"])},
        vol.Optional("house_order"): _IDS,
        vol.Optional("energy"): bool,
        vol.Optional("head_solar"): bool,
        vol.Optional("head_grid"): bool,
        vol.Optional("head_batt"): bool,
        vol.Optional("battery"): _BATTERY,
        vol.Optional("smoke"): _SMOKE,
        vol.Optional("surplus"): _SURPLUS,
        vol.Optional("tablet"): _TABLET,
        vol.Optional("energy_price"): vol.All(vol.Any(int, float), vol.Range(min=0, max=2)),
        vol.Optional("cam_refresh"): vol.All(int, vol.Range(min=0, max=3600)),
        vol.Optional("cam_battery"): bool,
        vol.Optional("clean_motion"): vol.In(["aus", "raum", "etage"]),
        vol.Optional("clean_motion_min"): vol.All(int, vol.Range(min=0, max=30)),
        vol.Optional("clean_motion_before"): bool,
        vol.Optional("quick_fan"): vol.All(str, vol.Length(max=40)),
        vol.Optional("quick_passes"): vol.All(int, vol.Range(min=1, max=3)),
        vol.Optional("clean_scripts"): {str: str},
    }
)

def _phone(values: dict[str, Any]) -> dict[str, Any]:
    """Werte des iPhone-Dashboards: dieselben Regeln, aber nur die Felder aus PHONE_KEYS."""
    if wrong := set(values) - PHONE_KEYS:
        raise vol.Invalid(tr("Gilt nicht eigens für das iPhone: {0}", ', '.join(sorted(wrong))))
    return values


CONFIG_SCHEMA = _FIELDS.extend({vol.Optional("phone"): vol.All(_FIELDS, _phone)})

_DEVICE = vol.Match(r"^[a-z0-9-]{4,40}$")            # Kennung, die das Geraet selbst erzeugt


def _own(config: dict[str, Any]) -> dict[str, Any]:
    """Eigene Werte eines Geraets: nur Felder, die die Anzeige betreffen."""
    if wrong := set(config) - DEVICE_KEYS:
        raise vol.Invalid(tr("Gilt immer für alle Geräte: {0}", ', '.join(sorted(wrong))))
    return config


def _own_or_old(config: dict[str, Any]) -> dict[str, Any]:
    """Wie _own, laesst aber Grundriss und Raumbilder aus 0.11.0 durch."""
    _own({k: v for k, v in config.items() if k not in ("looks", "plan", "house_floors")})
    return config


DEVICE_CONFIG = vol.All(CONFIG_SCHEMA, _own)
# In Dateien aus 0.11.0 koennen Geraete noch einen eigenen Grundriss haben
FILE_DEVICES_SCHEMA = vol.All(
    {
        _DEVICE: {
            vol.Required("name"): vol.All(str, vol.Length(min=1, max=40)),
            vol.Optional("config", default=dict): vol.All(CONFIG_SCHEMA, _own_or_old),
        }
    },
    vol.Length(max=50),
)


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    """Alle Befehle anmelden."""
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_save)
    websocket_api.async_register_command(hass, ws_device)
    websocket_api.async_register_command(hass, ws_replace)
    websocket_api.async_register_command(hass, ws_clean)
    websocket_api.async_register_command(hass, ws_shade)
    websocket_api.async_register_command(hass, ws_timer)
    websocket_api.async_register_command(hass, ws_timer_group)
    websocket_api.async_register_command(hass, ws_battery)
    websocket_api.async_register_command(hass, ws_smoke_ack)
    websocket_api.async_register_command(hass, ws_smoke_test)
    websocket_api.async_register_command(hass, ws_smoke_silence)
    websocket_api.async_register_command(hass, ws_start)
    websocket_api.async_register_command(hass, ws_tablet_touch)
    websocket_api.async_register_command(hass, ws_tablet_test)
    websocket_api.async_register_command(hass, ws_queue)
    websocket_api.async_register_command(hass, ws_queue_do)


_PLAYER = vol.Match(r"^media_player\.[a-z0-9_]+$")


@websocket_api.websocket_command({vol.Required("type"): "home_panel/queue", vol.Required("entity"): _PLAYER})
@websocket_api.async_response
async def ws_queue(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Warteschlange eines Lautsprechers (Music Assistant)."""
    if not connection.user.permissions.check_entity(msg["entity"], POLICY_READ):
        raise Unauthorized
    connection.send_result(msg["id"], await async_queue(hass, msg["entity"]))


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/queue/do",
        vol.Required("entity"): _PLAYER,
        vol.Required("item"): vol.All(str, vol.Length(min=1, max=100)),
        vol.Required("what"): vol.In(["play", "move", "remove"]),
        vol.Optional("shift", default=0): vol.All(int, vol.Range(min=-500, max=500)),
    }
)
@websocket_api.async_response
async def ws_queue_do(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Titel der Warteschlange starten, verschieben oder entfernen. Wer schalten darf, darf auch das."""
    if not connection.user.permissions.check_entity(msg["entity"], POLICY_CONTROL):
        raise Unauthorized
    await async_queue_do(hass, msg["entity"], msg["item"], msg["what"], msg["shift"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "home_panel/config/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Einstellungen senden, jetzt und nach jeder Aenderung (alle Geraete live)."""

    @callback
    def forward() -> None:
        config = {**DEFAULT_CONFIG, **hass.data[DOMAIN]["config"]}
        config["clean"] = hass.data[DOMAIN]["cleaning"].describe()   # nur Anzeige
        config["shade_defaults"] = SHADE_DEFAULTS
        config["shades_state"] = hass.data[DOMAIN]["shades"].describe()   # nur Anzeige
        config["light_defaults"] = LIGHT_DEFAULTS
        config["light_times"] = {**LIGHT_TIMES, **config["light_times"]}
        config["light_state"] = hass.data[DOMAIN]["lights"].describe()    # nur Anzeige
        config["plan_defaults"] = PLAN_DEFAULTS
        config["plan_state"] = hass.data[DOMAIN]["plans"].describe()      # nur Anzeige
        config["away"] = {**AWAY_DEFAULTS, **config["away"]}
        config["away_state"] = hass.data[DOMAIN]["away"].describe()       # nur Anzeige
        config["smoke"] = {**SMOKE_DEFAULTS, **config["smoke"]}
        config["smoke_state"] = hass.data[DOMAIN]["smoke"].describe()      # nur Anzeige
        config["battery"] = {**BATTERY_DEFAULTS, **config["battery"]}
        config["battery_state"] = hass.data[DOMAIN]["battery"].describe()  # nur Anzeige
        config["surplus"] = {**SURPLUS_DEFAULTS, **config["surplus"]}
        config["surplus_state"] = hass.data[DOMAIN]["surplus"].describe()  # nur Anzeige
        config["tablet"] = {**TABLET_DEFAULTS, **config["tablet"]}
        config["tablet_state"] = hass.data[DOMAIN]["tablet"].describe()   # nur Anzeige
        config["timers"] = hass.data[DOMAIN]["timers"].describe()         # nur Anzeige
        config["timer_groups"] = hass.data[DOMAIN]["timers"].describe_groups()
        config["start_panel"] = hass.data[DOMAIN]["start"].describe()     # Startseite von HA
        config["parts"] = PARTS                              # Teile einer Sicherung
        config["devices"] = hass.data[DOMAIN]["devices"]     # eigene Werte einzelner Geraete
        previous = hass.data[DOMAIN]["previous"]
        config["previous"] = previous["created"] if previous else None
        config["started"] = hass.data[DOMAIN]["started"]   # Zeiten davor sind unzuverlaessig
        connection.send_message(websocket_api.event_message(msg["id"], config))

    stop = [
        async_dispatcher_connect(hass, signal, forward)
        for signal in (SIGNAL_CONFIG, f"{SIGNAL_CONFIG}_state")     # Einstellungen, Stand der Regeln
    ]
    connection.subscriptions[msg["id"]] = lambda: [cancel() for cancel in stop]
    connection.send_result(msg["id"])
    forward()


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/config/save",
        vol.Required("config"): CONFIG_SCHEMA,
        vol.Optional("device"): _DEVICE,       # ohne: gilt fuer alle Geraete
    }
)
@websocket_api.require_admin          # normale Benutzer duerfen nichts verstellen
@websocket_api.async_response
async def ws_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Geaenderte Felder uebernehmen, speichern und an alle Bildschirme melden."""
    data = hass.data[DOMAIN]
    if key := msg.get("device"):
        if (device := data["devices"].get(key)) is None:
            connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, tr("Gerät nicht gefunden"))
            return
        try:
            own = _own(msg["config"])
        except vol.Invalid as err:
            connection.send_error(msg["id"], websocket_api.ERR_INVALID_FORMAT, str(err))
            return
        data["devices"] = {**data["devices"], key: {**device, "config": {**device["config"], **own}}}
    else:
        data["config"] = {**data["config"], **msg["config"], "level": LEVEL}
    await async_store(hass)
    async_dispatcher_send(hass, SIGNAL_CONFIG)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/device/save",
        vol.Required("device"): _DEVICE,
        # Name und eigene Werte; None = Geraet entfernen, danach gilt dort wieder das Gemeinsame
        vol.Required("data"): vol.Any(
            None,
            {
                vol.Required("name"): vol.All(str, vol.Length(min=1, max=40)),
                vol.Required("config"): DEVICE_CONFIG,
            },
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_device(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Ein Geraet mit eigenen Einstellungen anlegen, ersetzen oder entfernen."""
    data = hass.data[DOMAIN]
    devices = {k: v for k, v in data["devices"].items() if k != msg["device"]}
    if msg["data"] is not None:
        if len(devices) >= 50:
            connection.send_error(msg["id"], "too_many", tr("Mehr als 50 Geräte sind nicht möglich"))
            return
        devices[msg["device"]] = msg["data"]
    data["devices"] = devices
    await async_store(hass)
    async_dispatcher_send(hass, SIGNAL_CONFIG)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/config/replace",
        # Aus einer Exportdatei; was fehlt, bleibt unveraendert
        vol.Optional("config"): CONFIG_SCHEMA,
        vol.Optional("level", default=0): vol.All(int, vol.Range(min=0)),
        vol.Optional("devices"): FILE_DEVICES_SCHEMA,
        # Nur diese Teile ersetzen (const.PARTS), ohne: alles, was mitgeschickt wird
        vol.Optional("parts"): vol.All([vol.In([*PARTS, OWN_PART])], vol.Length(min=1)),
        vol.Optional("rooms"): _IDS,           # vom Teil "raeume" nur diese Raeume
        vol.Optional("previous"): True,        # stattdessen den Stand davor zurueckholen
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_replace(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Import, Zuruecksetzen oder Rueckkehr zum Stand davor. Der bisherige Stand bleibt gesichert."""
    data = hass.data[DOMAIN]
    source = msg
    if msg.get("previous"):
        if (source := data["previous"]) is None:
            connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, tr("Kein früherer Stand"))
            return
    parts = msg.get("parts")
    before = snapshot(hass)
    await data["previous_store"].async_save(before)          # erst sichern, dann aendern
    data["previous"] = before
    if "config" in source:
        config = {**source["config"], "level": source.get("level", 0)}
        upgrade(config)
        if parts:
            config = merge(data["config"], config, parts, msg.get("rooms"))
        data["config"] = {**config, "level": LEVEL}
    if "devices" in source and (not parts or OWN_PART in parts):
        data["devices"] = deepcopy(source["devices"])
        upgrade_devices(data["devices"], source.get("level", 0))
        share_home(data["config"], data["devices"])          # Dateien und Staende aus 0.11.0
    await async_store(hass)
    async_dispatcher_send(hass, SIGNAL_CONFIG)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/clean/start",
        vol.Required("vacuum"): str,
        vol.Required("areas"): _IDS,
        vol.Optional("mode"): str,       # vacuum | vac_and_mop | mop | custom | smart_mode
        vol.Optional("fan"): str,        # Saugstufe
        vol.Optional("water"): str,      # Wisch-Intensitaet
        vol.Optional("route"): str,      # Wisch-Modus
        vol.Optional("passes", default=1): vol.All(int, vol.Range(min=1, max=3)),
    }
)
@websocket_api.async_response
async def ws_clean(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Raeume reinigen. Erlaubt fuer alle, die den Roboter auch sonst steuern duerfen."""
    if not connection.user.permissions.check_entity(msg["vacuum"], POLICY_CONTROL):
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, tr("Keine Berechtigung"))
        return
    options = {k: msg[k] for k in ("mode", "fan", "water", "route", "passes") if k in msg}
    try:
        await hass.data[DOMAIN]["cleaning"].async_start(
            msg["vacuum"], msg["areas"], options, connection.context(msg)
        )
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "clean_failed", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {vol.Required("type"): "home_panel/shade/resume", vol.Required("cover"): str}
)
@callback
def ws_shade(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Handbedienung beenden: Die Regel des Rollladens gilt sofort wieder."""
    if not connection.user.permissions.check_entity(msg["cover"], POLICY_CONTROL):
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, tr("Keine Berechtigung"))
    elif hass.data[DOMAIN]["shades"].async_resume(msg["cover"]):
        connection.send_result(msg["id"])
    else:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, tr("Die Regel ist nicht eingeschaltet"))


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/timer/set",
        vol.Required("entity"): _ENTITY,
        vol.Required("minutes"): vol.All(int, vol.Range(min=0, max=1440)),   # 0 = abbrechen
    }
)
@callback
def ws_timer(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Ausschalt-Timer stellen. Erlaubt fuer alle, die das Geraet auch sonst schalten duerfen."""
    if not connection.user.permissions.check_entity(msg["entity"], POLICY_CONTROL):
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, tr("Keine Berechtigung"))
        return
    try:
        hass.data[DOMAIN]["timers"].async_set(msg["entity"], msg["minutes"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "timer_failed", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/timer/group",
        vol.Required("key"): vol.All(str, vol.Match(r"^(haus|[fr]:.{1,100})$")),      # Haus, Etage oder Raum
        vol.Required("entities"): vol.All(
            [vol.Match(r"^light\.[a-z0-9_]+$")], vol.Length(min=1, max=300)
        ),
        vol.Required("minutes"): vol.All(int, vol.Range(min=0, max=1440)),   # 0 = abbrechen
    }
)
@callback
def ws_timer_group(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Ausschalt-Timer fuer alle Lampen eines Bereichs."""
    if not all(connection.user.permissions.check_entity(e, POLICY_CONTROL) for e in msg["entities"]):
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, tr("Keine Berechtigung"))
        return
    try:
        hass.data[DOMAIN]["timers"].async_set_group(msg["key"], msg["entities"], msg["minutes"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "timer_failed", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "home_panel/smoke/ack"})
@callback
def ws_smoke_ack(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Rauchalarm gesehen. Bewusst fuer alle erlaubt: Im Ernstfall zaehlt jede Sekunde."""
    hass.data[DOMAIN]["smoke"].async_ack()
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "home_panel/smoke/silence"})
@websocket_api.async_response
async def ws_smoke_silence(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Sirenen ausschalten, die ohne Rauchmeldung heulen. Wie "Gesehen" fuer alle erlaubt."""
    await hass.data[DOMAIN]["smoke"].async_silence()
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {vol.Required("type"): "home_panel/smoke/test", vol.Required("what"): vol.In(["push", "siren", "voice"])}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_smoke_test(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Probe der Meldung oder der Sirenen."""
    try:
        done = await hass.data[DOMAIN]["smoke"].async_test(msg["what"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "test_failed", str(err))
        return
    connection.send_result(msg["id"], {"done": done})


@websocket_api.websocket_command({vol.Required("type"): "home_panel/tablet/touch", vol.Required("active"): bool})
@callback
def ws_tablet_touch(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Wandpanel: Das Panel auf dem Tablet wurde beruehrt oder meldet sich. Fuer alle Benutzer."""
    hass.data[DOMAIN]["tablet"].async_touch(msg["active"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "home_panel/tablet/test"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_tablet_test(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Wandpanel: Bildschirm kurz aus und wieder ein."""
    try:
        await hass.data[DOMAIN]["tablet"].async_test()
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "test_failed", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "home_panel/battery/resume"})
@websocket_api.require_admin
@callback
def ws_battery(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Akku: Pause nach einer Umstellung von Hand beenden."""
    hass.data[DOMAIN]["battery"].async_resume()
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {vol.Required("type"): "home_panel/start/set", vol.Required("on"): bool}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_start(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Easy-Home-Panel zur Startseite fuer alle Benutzer machen oder den Stand davor zurueckholen."""
    try:
        await hass.data[DOMAIN]["start"].async_set(msg["on"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "start_failed", str(err))
        return
    async_dispatcher_send(hass, f"{SIGNAL_CONFIG}_state")
    connection.send_result(msg["id"])
