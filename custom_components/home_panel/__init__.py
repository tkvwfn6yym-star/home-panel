"""Home-Panel: Dashboard aus den Bereichen und Etagen von Home Assistant."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util

from .cleaning import CleaningManager
from .const import (
    DEFAULT_CONFIG,
    DOMAIN,
    LEVEL,
    PANELS,
    STORAGE_KEY,
    STORAGE_VERSION,
    URL_STATIC,
    VERSION,
    WEBCOMPONENT,
)
from .websocket import async_register_commands

# Keine Einrichtung ueber configuration.yaml, nur ueber die Oberflaeche.
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Einmal je HA-Start: Einstellungen laden, Dateien und Befehle anmelden."""
    store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
    saved = await store.async_load() or {}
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
    hass.data[DOMAIN] = {
        "store": store,
        "config": saved,
        "cleaning": CleaningManager(hass),
        "started": dt_util.utcnow().isoformat(),   # HA setzt beim Start alle Aenderungszeiten neu
    }

    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_STATIC, str(Path(__file__).parent / "frontend"), False)]
    )
    async_register_commands(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Raumreinigung starten und beide Ansichten in die Seitenleiste eintragen."""
    await hass.data[DOMAIN]["cleaning"].async_setup(entry)
    for path, title, icon, layout in PANELS:
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=path,
            webcomponent_name=WEBCOMPONENT,
            sidebar_title=title,
            sidebar_icon=icon,
            module_url=f"{URL_STATIC}/home-panel.js?v={VERSION}",
            embed_iframe=False,
            require_admin=False,
            config={"layout": layout},
        )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Ansichten wieder entfernen (Rueckweg ohne Reste in der Seitenleiste)."""
    for path, *_ in PANELS:
        frontend.async_remove_panel(hass, path)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Beim Loeschen der Integration auch die gespeicherten Einstellungen loeschen."""
    await hass.data[DOMAIN]["store"].async_remove()
    await hass.data[DOMAIN]["cleaning"].async_remove()
    hass.data[DOMAIN]["config"] = {}
