"""Ausschalt-Timer fuer Lampen und Steckdosen.

Der Timer laeuft in Home Assistant, nicht im Browser: Er schaltet auch dann aus, wenn kein
Panel geoeffnet ist, und uebersteht einen Neustart. Wird das Geraet vorher ausgeschaltet,
entfaellt der Timer.

Ein Gruppen-Timer gilt fuer die Lampen eines Raums, einer Etage oder des Hauses. Er schaltet am
Ende aus, was davon dann noch brennt, und entfaellt, sobald alle aus sind.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_OFF, STATE_ON
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIGNAL_CONFIG, STORAGE_VERSION
from .texte import tr

_LOGGER = logging.getLogger(__name__)

GRACE = 60                            # nach einem HA-Start erst alle Geraete ankommen lassen (s)
RETRY = 60                            # Geraet nicht erreichbar: nach so vielen Sekunden erneut
GIVE_UP = timedelta(minutes=15)       # so lange nach dem Termin wird es noch versucht
KINDS = ("light", "switch")


class TimerManager:
    """Schaltet Geraete nach Ablauf einer Zeit aus."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.timers")
        # Gruppen getrennt speichern, damit aeltere Versionen ihre Datei weiter lesen koennen
        self._group_store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.timer_groups")
        self._groups: dict[str, dict] = {}               # Bereich -> {"at": Zeitpunkt, "entities": Lampen}
        self._at: dict[str, str] = {}                    # Geraet -> Zeitpunkt (UTC, ISO)
        self._later: dict[str, CALLBACK_TYPE] = {}
        self._unwatch: CALLBACK_TYPE | None = None
        self._ready = False

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        """Offene Timer von vorher laden."""
        self._at = await self._store.async_load() or {}
        self._groups = await self._group_store.async_load() or {}
        entry.async_on_unload(self._stop)
        if self.hass.is_running:
            self._begin()
            return

        @callback
        def arrived(_now: datetime) -> None:
            self._begin()

        @callback
        def started(_event: Event) -> None:
            cancel.append(async_call_later(self.hass, GRACE, arrived))

        cancel = [self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, started)]
        entry.async_on_unload(lambda: cancel[-1]())

    @callback
    def _begin(self) -> None:
        self._ready = True
        for entity in list(self._at):
            if self.hass.states.is_state(entity, STATE_OFF):
                self._drop(entity)         # ist inzwischen aus
            else:
                self._plan(entity)
        for key in list(self._groups):
            if self._all_off(key):
                self._drop_group(key)
            else:
                self._plan_group(key)
        self._watch()

    @callback
    def _stop(self) -> None:
        self._ready = False
        for cancel in self._later.values():
            cancel()
        self._later.clear()
        if self._unwatch:
            self._unwatch()
            self._unwatch = None

    async def async_remove(self) -> None:
        """Beim Loeschen der Integration auch die Timer entfernen."""
        self._at = {}
        self._groups = {}
        await self._store.async_remove()
        await self._group_store.async_remove()

    # ---- Bedienung ------------------------------------------------------------
    @callback
    def async_set(self, entity: str, minutes: int) -> None:
        """Timer stellen, neu stellen oder mit 0 Minuten abbrechen."""
        if entity.split(".")[0] not in KINDS:
            raise HomeAssistantError(tr("Nur für Lampen und Steckdosen möglich"))
        if minutes:
            if not self.hass.states.is_state(entity, STATE_ON):
                raise HomeAssistantError(tr("Das Gerät ist nicht eingeschaltet"))
            self._at[entity] = (dt_util.utcnow() + timedelta(minutes=minutes)).isoformat()
            if self._ready:                # sonst uebernimmt das _begin
                self._plan(entity)
        else:
            self._drop(entity)
        self._changed()

    @callback
    def async_set_group(self, key: str, entities: list[str], minutes: int) -> None:
        """Timer fuer mehrere Lampen stellen oder mit 0 Minuten abbrechen."""
        if minutes:
            if not any(self.hass.states.is_state(e, STATE_ON) for e in entities):
                raise HomeAssistantError(tr("Hier ist keine Lampe eingeschaltet"))
            at = dt_util.utcnow() + timedelta(minutes=minutes)
            self._groups[key] = {"at": at.isoformat(), "entities": list(entities)}
            if self._ready:
                self._plan_group(key)
        else:
            self._drop_group(key)
        self._changed()

    @callback
    def describe_groups(self) -> dict[str, str]:
        """Offene Gruppen-Timer fuer die Anzeige."""
        return {key: group["at"] for key, group in self._groups.items()}

    @callback
    def _all_off(self, key: str) -> bool:
        return all(self.hass.states.is_state(e, STATE_OFF) for e in self._groups[key]["entities"])

    @callback
    def _drop_group(self, key: str) -> None:
        self._groups.pop(key, None)
        if cancel := self._later.pop(key, None):
            cancel()
        self._group_store.async_delay_save(lambda: self._groups, 1)

    @callback
    def _plan_group(self, key: str) -> None:
        if cancel := self._later.pop(key, None):
            cancel()
        seconds = (dt_util.parse_datetime(self._groups[key]["at"]) - dt_util.utcnow()).total_seconds()

        @callback
        def fire(_now: datetime) -> None:
            self._later.pop(key, None)
            lit = [e for e in self._groups[key]["entities"] if self.hass.states.is_state(e, STATE_ON)]
            self._drop_group(key)
            self._changed()
            if lit:
                self.hass.async_create_task(self._off("light", lit), f"{DOMAIN} timer")

        self._later[key] = async_call_later(self.hass, max(0, seconds), fire)

    async def _off(self, domain: str, entities: str | list[str]) -> None:
        try:
            await self.hass.services.async_call(
                domain, "turn_off", {"entity_id": entities}, blocking=True
            )
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("Ausschalt-Timer für %s nicht ausgeführt: %s", entities, err)

    @callback
    def describe(self) -> dict[str, str]:
        """Offene Timer fuer die Anzeige."""
        return dict(self._at)

    # ---- Ablauf ---------------------------------------------------------------
    @callback
    def _drop(self, entity: str) -> None:
        self._at.pop(entity, None)
        if cancel := self._later.pop(entity, None):
            cancel()
        self._store.async_delay_save(lambda: self._at, 1)

    @callback
    def _changed(self) -> None:
        self._store.async_delay_save(lambda: self._at, 1)
        self._group_store.async_delay_save(lambda: self._groups, 1)
        self._watch()
        async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

    @callback
    def _watch(self) -> None:
        if self._unwatch:
            self._unwatch()
            self._unwatch = None
        watched = set(self._at).union(*(group["entities"] for group in self._groups.values()))
        if watched and self._ready:
            self._unwatch = async_track_state_change_event(self.hass, sorted(watched), self._event)

    @callback
    def _event(self, event: Event) -> None:
        new = event.data["new_state"]
        if new is not None and new.state == STATE_OFF:       # vorher von Hand oder durch eine Regel aus
            entity = event.data["entity_id"]
            over = [k for k, g in self._groups.items() if entity in g["entities"] and self._all_off(k)]
            if entity not in self._at and not over:
                return
            for key in over:
                self._drop_group(key)
            self._drop(entity)
            self._changed()

    @callback
    def _plan(self, entity: str, seconds: float | None = None) -> None:
        if cancel := self._later.pop(entity, None):
            cancel()
        if seconds is None:
            seconds = (dt_util.parse_datetime(self._at[entity]) - dt_util.utcnow()).total_seconds()

        @callback
        def fire(_now: datetime) -> None:
            self._later.pop(entity, None)
            self._fire(entity)

        self._later[entity] = async_call_later(self.hass, max(0, seconds), fire)

    @callback
    def _fire(self, entity: str) -> None:
        late = dt_util.utcnow() - dt_util.parse_datetime(self._at[entity])
        if not self.hass.states.is_state(entity, STATE_ON) and late < GIVE_UP:
            self._plan(entity, RETRY)      # nicht erreichbar: kurz darauf noch einmal
            return
        self._drop(entity)
        self._changed()
        self.hass.async_create_task(self._off(entity.split(".")[0], entity), f"{DOMAIN} timer")
