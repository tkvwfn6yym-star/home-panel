"""Einstellungen sichern: speichern, als Datei ausgeben, alte Staende anpassen."""

from __future__ import annotations

import json
from typing import Any

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import Unauthorized
from homeassistant.util import dt as dt_util

from .const import DEFAULT_CONFIG, DOMAIN, LEVEL, VERSION


def upgrade(saved: dict[str, Any]) -> None:
    """Einstellungen aus aelteren Versionen an die aktuelle anpassen (auch beim Import)."""
    # Bis 0.3.0 gab es fuer die Saug-Taste einen eigenen Schalter
    if saved.pop("clean_tiles", True) is False and "tile_show" not in saved:
        saved["tile_show"] = [k for k in DEFAULT_CONFIG["tile_show"] if k != "b_clean"]
    # Neu in 0.8.0: Kameras einmalig in eigene Listen aufnehmen
    if saved.get("level", 0) < LEVEL:
        lists = [saved.get("detail_show"), saved.get("cards")]
        lists += [room.get("detail") for room in saved.get("rooms", {}).values()]
        for keys in lists:
            if keys is not None and "camera" not in keys:
                keys.append("camera")


def share_home(config: dict[str, Any], devices: dict[str, Any]) -> bool:
    """Grundriss und Raumbilder gelten seit 0.11.1 immer fuer alle Geraete.

    Eigene Werte eines Geraets fuellen nur Luecken im Gemeinsamen. True = etwas geaendert.
    """
    changed = False
    for device in devices.values():
        own = device.get("config", {})
        for key in ("looks", "plan"):
            if key in own:
                config[key] = {**own.pop(key), **config.get(key, {})}
                changed = True
        if "house_floors" in own:                  # Etagen im Haus
            config.setdefault("house_floors", own.pop("house_floors"))
            changed = True
    return changed


async def async_store(hass: HomeAssistant) -> None:
    """Gemeinsame Einstellungen und eigene Werte der Geraete in einer Datei speichern."""
    data = hass.data[DOMAIN]
    await data["store"].async_save({**data["config"], "devices": data["devices"]})


def snapshot(hass: HomeAssistant) -> dict[str, Any]:
    """Vollstaendiger Stand, wie er exportiert und wieder importiert wird."""
    data = hass.data[DOMAIN]
    return {
        "app": "home-panel",                       # daran erkennt der Import die Datei
        "version": VERSION,
        "created": dt_util.now().isoformat(timespec="seconds"),
        "level": data["config"].get("level", LEVEL),
        "config": {k: v for k, v in data["config"].items() if k in DEFAULT_CONFIG},
        "devices": data["devices"],
    }


class ExportView(HomeAssistantView):
    """Datei zum Herunterladen. Eine echte Adresse klappt auch in der iPhone-App."""

    url = "/api/home_panel/export"
    name = "api:home_panel:export"

    async def get(self, request: web.Request) -> web.Response:
        """Nur Administratoren duerfen exportieren."""
        if not request["hass_user"].is_admin:
            raise Unauthorized
        body = json.dumps(snapshot(request.app["hass"]), ensure_ascii=False, indent=2)
        name = f"home-panel-einstellungen-{dt_util.now():%Y-%m-%d}.json"
        return web.Response(
            body=body.encode("utf-8"),
            content_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="{name}"',
                "Cache-Control": "no-store",
            },
        )
