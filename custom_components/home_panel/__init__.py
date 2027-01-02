"""Easy-Home-Panel: Dashboard aus den Bereichen und Etagen von Home Assistant."""

from __future__ import annotations

from copy import deepcopy
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util

from .away import AwayManager
from .backup import ExportView, share_home, upgrade, upgrade_devices
from .battery import BatteryManager
from .cleaning import CleaningManager
from .const import (
    DOMAIN,
    LEVEL,
    PANELS,
    STORAGE_KEY,
    STORAGE_KEY_OLD,
    STORAGE_KEY_PREVIOUS,
    STORAGE_VERSION,
    URL_STATIC,
    VERSION,
    WEBCOMPONENT,
)
from .lights import LightManager
from .plan import PlanManager
from .shades import ShadeManager
from .smoke import SmokeManager
from .startpage import StartPage
from .surplus import SurplusManager
from .tablet import TabletManager
from .timers import TimerManager
from .websocket import async_register_commands
from .texte import async_load as async_load_texts

# Keine Einrichtung ueber configuration.yaml, nur ueber die Oberflaeche.
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Einmal je HA-Start: Einstellungen laden, Dateien und Befehle anmelden."""
    store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
    previous: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY_PREVIOUS)
    saved = await store.async_load() or {}
    before = deepcopy(saved)
    devices = saved.pop("devices", {})       # eigene Einstellungen einzelner Geraete
    if share_home(saved, devices):           # vorher den alten Stand als eigene Datei sichern
        await Store(hass, STORAGE_VERSION, STORAGE_KEY_OLD).async_save(before)
        await store.async_save({**saved, "devices": devices})
    upgrade_devices(devices, saved.get("level", 0))      # auch eigene Werte einzelner Geraete
    upgrade(saved)
    if saved:                                # sonst kaeme nach dem naechsten Start wieder, was abgewaehlt wurde
        saved["level"] = LEVEL
    await async_load_texts(hass)               # Sprache fuer Meldungen und Durchsagen
    hass.data[DOMAIN] = {
        "store": store,
        "config": saved,
        "devices": devices,
        "previous_store": previous,
        "previous": await previous.async_load(),
        "cleaning": CleaningManager(hass),
        "shades": ShadeManager(hass),
        "lights": LightManager(hass),
        "plans": PlanManager(hass),
        "away": AwayManager(hass),
        "timers": TimerManager(hass),
        "battery": BatteryManager(hass),
        "smoke": SmokeManager(hass),
        "surplus": SurplusManager(hass),
        "tablet": TabletManager(hass),
        "start": StartPage(hass),
        "started": dt_util.utcnow().isoformat(),   # HA setzt beim Start alle Aenderungszeiten neu
    }

    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_STATIC, str(Path(__file__).parent / "frontend"), False)]
    )
    hass.http.register_view(ExportView)
    async_register_commands(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Raumreinigung und Automationen starten, beide Ansichten in die Seitenleiste eintragen."""
    await hass.data[DOMAIN]["smoke"].async_setup(entry)          # zuerst: das Wichtigste
    await hass.data[DOMAIN]["cleaning"].async_setup(entry)
    await hass.data[DOMAIN]["shades"].async_setup(entry)
    await hass.data[DOMAIN]["lights"].async_setup(entry)
    await hass.data[DOMAIN]["plans"].async_setup(entry)
    await hass.data[DOMAIN]["away"].async_setup(entry)
    await hass.data[DOMAIN]["timers"].async_setup(entry)
    await hass.data[DOMAIN]["battery"].async_setup(entry)
    await hass.data[DOMAIN]["surplus"].async_setup(entry)
    await hass.data[DOMAIN]["tablet"].async_setup(entry)
    await hass.data[DOMAIN]["start"].async_setup(entry)
    for path, title, icon, layout in PANELS:
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=path,
            webcomponent_name=WEBCOMPONENT,
            sidebar_title=title,
            sidebar_icon=icon,
            module_url=f"{URL_STATIC}/start.js?v={VERSION}",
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
    await hass.data[DOMAIN]["previous_store"].async_remove()
    await Store(hass, STORAGE_VERSION, STORAGE_KEY_OLD).async_remove()
    await hass.data[DOMAIN]["cleaning"].async_remove()
    await hass.data[DOMAIN]["shades"].async_remove()
    await hass.data[DOMAIN]["lights"].async_remove()
    await hass.data[DOMAIN]["plans"].async_remove()
    await hass.data[DOMAIN]["away"].async_remove()
    await hass.data[DOMAIN]["timers"].async_remove()
    await hass.data[DOMAIN]["battery"].async_remove()
    await hass.data[DOMAIN]["surplus"].async_remove()
    await hass.data[DOMAIN]["tablet"].async_remove()
    await hass.data[DOMAIN]["smoke"].async_remove()
    await hass.data[DOMAIN]["start"].async_remove()
    hass.data[DOMAIN].update(config={}, devices={}, previous=None)
