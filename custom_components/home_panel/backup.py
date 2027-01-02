"""Einstellungen sichern: speichern, als Datei ausgeben, alte Staende anpassen."""

from __future__ import annotations

import json
from copy import deepcopy
from typing import Any

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import Unauthorized
from homeassistant.util import dt as dt_util

from .const import DEFAULT_CONFIG, DOMAIN, LEVEL, OWN_PART, PARTS, PHONE_KEYS, VERSION
from .texte import tr

ALL_PARTS = [*PARTS, OWN_PART]


def upgrade_signs(config: dict[str, Any]) -> None:
    """Neu in 0.47.0: "Nur Name" zeigte bisher trotzdem Meldungen wie "Fenster offen". Das bleibt so."""
    if config.get("sign_text") == "name" and "sign_show" not in config:
        config.update(sign_text="wert", sign_show=["robot", "openings"])


def upgrade_solar(config: dict[str, Any]) -> None:
    """Neu in 0.48.0: Solaranlage einmalig in eigene Listen der Raumansicht aufnehmen, hinter dem Raumbild."""
    for keys in (config.get("detail_show"), *(room.get("detail") for room in config.get("rooms", {}).values())):
        if keys is not None and "solar" not in keys:
            keys.insert(keys.index("picture") + 1 if "picture" in keys else 0, "solar")


def upgrade_smoke(config: dict[str, Any]) -> None:
    """Neu in 0.62.0: Die Karte "Rauchmelder" ist abwaehlbar. Bisher stand sie immer da, das bleibt so."""
    if "cards" in config and "smoke" not in config["cards"]:
        config["cards"] = [*config["cards"], "smoke"]


def upgrade_devices(devices: dict[str, Any], level: int) -> None:
    """Dasselbe fuer die eigenen Werte einzelner Geraete."""
    for device in devices.values():
        if level < 3:
            upgrade_signs(device.get("config", {}))
        if level < 4:
            upgrade_solar(device.get("config", {}))
        if level < 6:
            upgrade_smoke(device.get("config", {}))


def upgrade(saved: dict[str, Any]) -> None:
    """Einstellungen aus aelteren Versionen an die aktuelle anpassen (auch beim Import)."""
    # Bis 0.3.0 gab es fuer die Saug-Taste einen eigenen Schalter
    if saved.pop("clean_tiles", True) is False and "tile_show" not in saved:
        saved["tile_show"] = [k for k in DEFAULT_CONFIG["tile_show"] if k != "b_clean"]
    # Neu in 0.8.0: Kameras einmalig in eigene Listen aufnehmen
    if saved.get("level", 0) < 1:
        lists = [saved.get("detail_show"), saved.get("cards")]
        lists += [room.get("detail") for room in saved.get("rooms", {}).values()]
        for keys in lists:
            if keys is not None and "camera" not in keys:
                keys.append("camera")
    if saved.get("level", 0) < 2:
        # Neu in 0.43.0: Medien einmalig in die eigene Auswahl aufnehmen
        for key, new in (("cards", "media_player"), ("tile_show", "media")):
            if key in saved and new not in saved[key]:
                saved[key] = [*saved[key], new]
        # Neu in 0.43.0: Das iPhone bekommt eigene Werte, anfangs dieselben wie bisher
        own = {k: deepcopy(saved[k]) for k in PHONE_KEYS if k in saved}
        if own and "phone" not in saved:
            saved["phone"] = own
    if saved.get("level", 0) < 3:
        for config in (saved, saved.get("phone", {})):
            upgrade_signs(config)
    if saved.get("level", 0) < 4:
        for config in (saved, saved.get("phone", {})):
            upgrade_solar(config)
    # Neu in 0.56.0: Wer Easy-Home-Panel schon eingerichtet hat, braucht den Assistenten nicht von selbst
    if saved.get("level", 0) < 5 and any(key != "level" for key in saved):
        saved["setup"] = True
    if saved.get("level", 0) < 6:
        for config in (saved, saved.get("phone", {})):
            upgrade_smoke(config)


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


def merge(
    current: dict[str, Any], incoming: dict[str, Any], parts: list[str], rooms: list[str] | None = None
) -> dict[str, Any]:
    """Nur die gewaehlten Teile ersetzen. Was in der Sicherung fehlt, stand dort auf der Vorgabe.

    rooms: vom Teil "raeume" nur die Einrichtung dieser Raeume uebernehmen, Grundriss usw. bleiben.
    """
    out = dict(current)
    for part in parts:
        if part == OWN_PART:
            continue
        if part == "raeume" and rooms is not None:
            new = {area: look for area, look in incoming.get("looks", {}).items() if area in rooms}
            out["looks"] = {**current.get("looks", {}), **new}
            continue
        for key in PARTS[part]:
            out.pop(key, None)
            if key in incoming:
                out[key] = incoming[key]
    if current.get("setup"):                       # ein Import einzelner Teile startet den Assistenten nicht neu
        out["setup"] = True
    return out


def snapshot(hass: HomeAssistant, parts: list[str] | None = None) -> dict[str, Any]:
    """Stand, wie er exportiert und wieder importiert wird. Ohne parts vollstaendig."""
    data = hass.data[DOMAIN]
    chosen = ALL_PARTS if parts is None else [p for p in ALL_PARTS if p in parts]
    keys = {key for part in chosen if part in PARTS for key in PARTS[part]}
    return {
        "app": "home-panel",                       # daran erkennt der Import die Datei
        "version": VERSION,
        "created": dt_util.now().isoformat(timespec="seconds"),
        "level": data["config"].get("level", LEVEL),
        "parts": chosen,                           # nur diese Teile stehen in der Datei
        "config": {k: v for k, v in data["config"].items() if k in DEFAULT_CONFIG and k in keys},
        "devices": data["devices"] if OWN_PART in chosen else {},
    }


class ExportView(HomeAssistantView):
    """Datei zum Herunterladen. Eine echte Adresse klappt auch in der iPhone-App."""

    url = "/api/home_panel/export"
    name = "api:home_panel:export"

    async def get(self, request: web.Request) -> web.Response:
        """Nur Administratoren duerfen exportieren."""
        if not request["hass_user"].is_admin:
            raise Unauthorized
        parts = None
        if "parts" in request.query:               # Auswahl, z. B. ?parts=raeume,licht
            parts = request.query["parts"].split(",")
            if any(part not in ALL_PARTS for part in parts):
                return web.Response(status=400, text=tr("Unbekannter Teil"))
        file = snapshot(request.app["hass"], parts)
        body = json.dumps(file, ensure_ascii=False, indent=2)
        kind = "komplett" if len(file["parts"]) == len(ALL_PARTS) else "auswahl"
        name = f"home-panel-{kind}-{dt_util.now():%Y-%m-%d-%H%M}.json"
        return web.Response(
            body=body.encode("utf-8"),
            content_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="{name}"',
                "Cache-Control": "no-store",
            },
        )
