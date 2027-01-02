"""Easy-Home-Panel als Startseite von Home Assistant, fuer alle Benutzer.

Home Assistant kennt eine Startseite fuer das ganze System und je Benutzer eine eigene, die
Vorrang hat. Beim Einschalten wird die des Systems gesetzt und jede abweichende eigene entfernt.
Der Stand davor bleibt gespeichert und kommt beim Ausschalten zurueck, ebenso beim Loeschen der
Integration. Sonst zeigte Home Assistant danach auf eine Seite, die es nicht mehr gibt.
"""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store

from .const import DOMAIN, PANELS, SIGNAL_CONFIG, STORAGE_VERSION
from .texte import tr

try:                                  # intern in Home Assistant, kann sich aendern: dann fehlt nur der Schalter
    from homeassistant.components.frontend.storage import async_system_store, async_user_store
except ImportError:                   # pragma: no cover
    async_system_store = async_user_store = None

CORE, FIELD = "core", "default_panel"
PAGE = PANELS[0][0]                   # passt sich an Tablet und Telefon an
OURS = tuple(p[0] for p in PANELS)


class StartPage:
    """Liest und setzt die Startseite."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.start")
        self._system: Any = None

    async def async_setup(self, entry: ConfigEntry) -> None:
        if async_system_store is None:
            return
        self._system = await async_system_store(self.hass)

        @callback
        def changed() -> None:         # auch, wenn jemand die Startseite in HA selbst aendert
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

        entry.async_on_unload(self._system.async_subscribe(CORE, changed))

    @callback
    def describe(self) -> bool | None:
        """Ist Easy-Home-Panel die Startseite? None = laesst sich hier nicht einstellen."""
        if self._system is None:
            return None
        return (self._system.data.get(CORE) or {}).get(FIELD) == PAGE

    async def async_set(self, on: bool) -> None:
        """Einschalten fuer alle oder den Stand davor zurueckholen."""
        if self._system is None:
            raise HomeAssistantError(tr("Diese Version von Home Assistant unterstützt das nicht"))
        if on == self.describe() and not on:
            return
        saved = await self._store.async_load()
        users = [u for u in await self.hass.auth.async_get_users() if not u.system_generated]
        if on:
            before = saved or {"system": (self._system.data.get(CORE) or {}).get(FIELD), "users": {}}
            stores = {u.id: await async_user_store(self.hass, u.id) for u in users}
            other = {
                i: own for i, s in stores.items()
                if (own := (s.data.get(CORE) or {}).get(FIELD)) and own not in OURS
            }
            before["users"].update(other)
            await self._store.async_save(before)       # erst merken, dann aendern
            for i in other:
                await self._write(stores[i], None)
            await self._write(self._system, PAGE)
            return
        saved = saved or {"system": None, "users": {}}
        await self._write(self._system, None if saved["system"] == PAGE else saved["system"])
        for user in users:
            if not (old := saved["users"].get(user.id)):
                continue
            store = await async_user_store(self.hass, user.id)
            if not (store.data.get(CORE) or {}).get(FIELD):      # inzwischen selbst gewaehlt: bleibt
                await self._write(store, old)
        await self._store.async_remove()

    @staticmethod
    async def _write(store: Any, page: str | None) -> None:
        """Nur dieses eine Feld aendern, alles andere bleibt."""
        data = {k: v for k, v in (store.data.get(CORE) or {}).items() if k != FIELD}
        await store.async_set_item(CORE, {**data, FIELD: page} if page else data)

    async def async_remove(self) -> None:
        """Integration wird geloescht: vorher zurueckstellen."""
        if self._system is not None and self.describe():
            await self.async_set(False)
        await self._store.async_remove()
