"""Websocket-Befehle: Einstellungen lesen (live) und speichern."""

from __future__ import annotations

from typing import Any

try:
    import probatio as vol            # ab HA 2026.12 (Nachfolger von voluptuous)
except ImportError:
    import voluptuous as vol          # bis HA 2026.11

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)

from .const import DEFAULT_CONFIG, DOMAIN, LEVEL, SIGNAL_CONFIG

_IDS = vol.All([str], vol.Length(max=2000))

_KEYS = vol.All([vol.All(str, vol.Length(max=30))], vol.Length(max=40))
_DAY = vol.Match(r"^\d{4}-\d{2}-\d{2}$")       # Datum wie 2026-12-29

_NUM = vol.All(vol.Any(int, float), vol.Range(min=-100, max=300))
_NAME = vol.Match(r"^[a-z0-9_]{1,20}$")        # Kennung eines Moebels, Bodens usw.
_SPOT = vol.All([vol.Any(vol.In(["l", "r", "-"]), _NUM)], vol.Length(min=2, max=2))
_LOOK = {                                      # Einrichtung eines Raums, siehe raum.js
    vol.Optional("w"): vol.All(int, vol.Range(min=4, max=30)),
    vol.Optional("d"): vol.All(int, vol.Range(min=4, max=30)),
    vol.Optional("floor"): _NAME,
    vol.Optional("wall"): _NAME,
    vol.Optional("win"): _SPOT,
    vol.Optional("outer"): _SPOT,
    vol.Optional("inner"): _SPOT,
    # Form: Ausschnitt (cw x cd) aus dem Rechteck, r = Drehung in Vierteln
    vol.Optional("shape"): vol.Any(
        None,
        {
            vol.Required("k"): vol.In(["l", "t", "u", "z"]),
            vol.Required("cw"): _NUM,
            vol.Required("cd"): _NUM,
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
                    vol.Optional("h"): vol.All(vol.Any(int, float), vol.Range(min=0.1, max=2.5)),  # Hoehe in m
                    vol.Optional("u"): vol.All(vol.Any(int, float), vol.Range(min=0, max=2.5)),    # Unterkante in m
                }
            ],
            vol.Length(max=30),
        ),
    ),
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
                vol.Optional("c"): _NAME,
                vol.Optional("l"): _NUM,            # Laenge, z. B. von Trennwaenden
                vol.Optional("e"): vol.All(str, vol.Length(max=255)),            # Lampe, mit der eine Leuchte leuchtet
            }
        ],
        vol.Length(max=60),
    ),
}

# Nur diese Felder werden angenommen, alles andere lehnt HA ab.
CONFIG_SCHEMA = vol.Schema(
    {
        vol.Optional("title"): vol.All(str, vol.Length(max=60)),
        vol.Optional("theme"): vol.In(["auto", "hell", "dunkel"]),
        vol.Optional("accent"): vol.Match(r"^#[0-9a-fA-F]{6}$"),
        vol.Optional("tone"): vol.In(["leinen", "nebel", "neutral", "getoent"]),
        vol.Optional("weather"): str,
        vol.Optional("idle_minutes"): vol.All(int, vol.Range(min=0, max=60)),
        vol.Optional("area_order"): _IDS,
        vol.Optional("hidden_areas"): _IDS,
        vol.Optional("hidden_entities"): _IDS,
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
            str: {vol.Optional("tile"): _KEYS, vol.Optional("detail"): _KEYS}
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
        vol.Optional("start"): vol.In(["raeume", "haus"]),
        vol.Optional("start_floor"): str,
        vol.Optional("house_floors"): _IDS,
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


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    """Alle Befehle anmelden."""
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_save)
    websocket_api.async_register_command(hass, ws_clean)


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
        config["started"] = hass.data[DOMAIN]["started"]   # Zeiten davor sind unzuverlaessig
        connection.send_message(websocket_api.event_message(msg["id"], config))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_CONFIG, forward
    )
    connection.send_result(msg["id"])
    forward()


@websocket_api.websocket_command(
    {
        vol.Required("type"): "home_panel/config/save",
        vol.Required("config"): CONFIG_SCHEMA,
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
    data["config"] = {**data["config"], **msg["config"], "level": LEVEL}
    await data["store"].async_save(data["config"])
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
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Keine Berechtigung")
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
