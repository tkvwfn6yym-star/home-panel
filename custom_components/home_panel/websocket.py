"""Websocket-Befehle: Einstellungen lesen (live) und speichern."""

from __future__ import annotations

from typing import Any

try:
    import probatio as vol            # ab HA 2026.12 (Nachfolger von voluptuous)
except ImportError:
    import voluptuous as vol          # bis HA 2026.11

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)

from .const import DEFAULT_CONFIG, DOMAIN, SIGNAL_CONFIG

_IDS = vol.All([str], vol.Length(max=2000))

# Nur diese Felder werden angenommen, alles andere lehnt HA ab.
CONFIG_SCHEMA = vol.Schema(
    {
        vol.Optional("title"): vol.All(str, vol.Length(max=60)),
        vol.Optional("theme"): vol.In(["auto", "hell", "dunkel"]),
        vol.Optional("weather"): str,
        vol.Optional("idle_minutes"): vol.All(int, vol.Range(min=0, max=60)),
        vol.Optional("area_order"): _IDS,
        vol.Optional("hidden_areas"): _IDS,
        vol.Optional("hidden_entities"): _IDS,
        vol.Optional("locked_entities"): _IDS,
    }
)


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    """Beide Befehle anmelden."""
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_save)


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
    data["config"] = {**data["config"], **msg["config"]}
    await data["store"].async_save(data["config"])
    async_dispatcher_send(hass, SIGNAL_CONFIG)
    connection.send_result(msg["id"])
