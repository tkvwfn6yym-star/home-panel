"""Wandpanel: Bildschirm eines Tablets mit Fully Kiosk Browser nach Bewegung schalten.

Aufgabenteilung:
  Hier, in Home Assistant: Bildschirm ein und aus, Helligkeit nachts. Das Tablet selbst kann das
  nicht, weil die Seite bei dunklem Bildschirm schlaeft.
  Im Panel auf dem Tablet (tablet.js): Bildschirmschoner beenden und wieder starten.

Regeln, die erste zutreffende gilt:
  1. Rauchalarm                                  -> ein
  2. nachts "gar nicht wecken"                   -> aus, zwei Minuten nach der letzten Bewegung
  3. Bewegung oder kein Melder erreichbar        -> ein (lieber hell als unbedienbar)
  4. "off" Minuten ohne Bewegung und Beruehrung  -> aus
Eingeschaltet wird nur bei neuer Bewegung oder wenn Easy-Home-Panel den Bildschirm selbst ausgeschaltet
hat. Wer ihn von Hand ausschaltet, bekommt ihn also nicht sofort wieder hell.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, time, timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_OFF, STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIGNAL_CONFIG, TABLET_DEFAULTS
from .texte import tr

_LOGGER = logging.getLogger(__name__)

TICK = timedelta(seconds=20)
GRACE = 60                           # nach einem HA-Start erst Tablet und Melder ankommen lassen (s)
NIGHT_REST = timedelta(minutes=2)    # nachts nach Bewegung oder Beruehrung noch so lange an
TEST_SECONDS = 6                     # so lange bleibt der Bildschirm bei der Probe dunkel
MISSING = (None, STATE_UNAVAILABLE, STATE_UNKNOWN)


def in_window(now: time, start: str, end: str) -> bool:
    """Liegt die Uhrzeit im Zeitraum? Er darf ueber Mitternacht gehen. Gleich = nie."""
    a, b = time.fromisoformat(start), time.fromisoformat(end)
    return a <= now < b if a <= b else now >= a or now < b


class TabletManager:
    """Schaltet den Bildschirm des Wandpanels."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._last: datetime = dt_util.utcnow()      # letzte Bewegung oder Beruehrung
        self._seen: str | None = None                # wann sich das Panel auf dem Tablet zuletzt gemeldet hat
        self._dark = False                           # Easy-Home-Panel hat den Bildschirm ausgeschaltet
        self._level: int | None = None               # zuletzt gesetzte Helligkeit (%)
        self._watched: tuple[str, ...] = ()
        self._unwatch: CALLBACK_TYPE | None = None
        self._ready = False
        self._testing = False
        self._lock = asyncio.Lock()
        self._entry: ConfigEntry | None = None

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        self._entry = entry
        for signal in (SIGNAL_CONFIG, f"{SIGNAL_CONFIG}_state"):       # Einstellungen, Rauchalarm
            entry.async_on_unload(async_dispatcher_connect(self.hass, signal, self._kick))
        entry.async_on_unload(async_track_time_interval(self.hass, self._kick, TICK))
        entry.async_on_unload(self._stop)
        if self.hass.is_running:
            self._begin()
            return

        @callback
        def started(_event: Event) -> None:
            cancel.append(async_call_later(self.hass, GRACE, self._begin))

        cancel: list[CALLBACK_TYPE] = [self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, started)]
        entry.async_on_unload(lambda: cancel[-1]())

    @callback
    def _begin(self, _now: datetime | None = None) -> None:
        self._last, self._ready = dt_util.utcnow(), True
        rule = self.rule()
        # Vor dem Neustart ausgeschaltet? Dann gilt das weiter als Werk von Easy-Home-Panel
        self._dark = bool(rule["on"] and (rule["off"] or rule["night"] == "aus") and self._state(rule["screen"]) == STATE_OFF)
        self._kick()

    @callback
    def _stop(self) -> None:
        self._ready = False
        if self._unwatch:
            self._unwatch()
        self._unwatch, self._watched = None, ()

    async def async_remove(self) -> None:
        """Beim Loeschen der Integration keinen dunklen Bildschirm zuruecklassen."""
        if self._dark:
            await self._switch(self.rule()["screen"], True)

    # ---- Stand ------------------------------------------------------------------
    @callback
    def rule(self) -> dict[str, Any]:
        return {**TABLET_DEFAULTS, **self.hass.data[DOMAIN]["config"].get("tablet", {})}

    @callback
    def describe(self) -> dict[str, Any]:
        """Stand fuer die Anzeige."""
        return {"seen": self._seen, "dark": self._dark}

    def _state(self, entity: str) -> str | None:
        state = self.hass.states.get(entity) if entity else None
        return state.state if state else None

    @callback
    def async_touch(self, active: bool) -> None:
        """Das Panel auf dem Tablet meldet sich; active = jemand hat es beruehrt."""
        now = dt_util.utcnow()
        first, self._seen = self._seen is None, now.isoformat()
        if active:
            self._last = now
        if first:
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

    # ---- Ablauf -----------------------------------------------------------------
    @callback
    def _kick(self, _now: datetime | None = None) -> None:
        if self._ready and self._entry:
            self._watch()
            if not self._lock.locked():              # laeuft schon ein Durchgang, genuegt der naechste Takt
                self._entry.async_create_background_task(self.hass, self._work(), f"{DOMAIN} tablet")

    @callback
    def _watch(self) -> None:
        rule = self.rule()
        want = tuple(sorted({*rule["sensors"], rule["screen"]} - {""})) if rule["on"] else ()
        if want == self._watched:
            return
        if self._unwatch:
            self._unwatch()
        self._watched = want
        self._unwatch = async_track_state_change_event(self.hass, want, self._event) if want else None

    @callback
    def _event(self, event: Event[EventStateChangedData]) -> None:
        old, new = event.data["old_state"], event.data["new_state"]
        if not self._ready or new is None or new.state != STATE_ON or old is None or old.state == STATE_ON:
            return
        if new.entity_id == self.rule()["screen"]:
            # Jemand hat den Bildschirm am Geraet eingeschaltet: wie eine Beruehrung behandeln
            # (das Schloss ist belegt, solange Easy-Home-Panel selbst schaltet)
            if old.state == STATE_OFF and self._dark and not self._lock.locked():
                self._dark, self._last = False, dt_util.utcnow()
            return
        self._last = dt_util.utcnow()
        if self._entry:
            self._entry.async_create_background_task(self.hass, self._work(moved=True), f"{DOMAIN} tablet")

    async def _work(self, moved: bool = False) -> None:
        async with self._lock:
            if not self._ready or self._testing:
                return
            rule, now = self.rule(), dt_util.utcnow()
            if not rule["on"]:
                self._last = now                     # die Wartezeit beginnt erst mit dem Einschalten der Funktion
                if self._dark:                       # Funktion ausgeschaltet: nichts dunkel zuruecklassen
                    await self._light(rule, True)
                await self._brightness(rule, night=False, alarm=False)
                return
            alarm = rule["smoke"] and self.hass.data[DOMAIN]["smoke"].wake
            night = rule["night"] != "gleich" and in_window(dt_util.as_local(now).time(), rule["from"], rule["to"])
            await self._brightness(rule, night, alarm)
            if not rule["screen"] or not rule["power"]:
                if self._dark:
                    await self._light(rule, True)
                return
            states = [self._state(s) for s in rule["sensors"]]
            motion = STATE_ON in states
            lost = all(s in MISSING for s in states)          # auch: kein Melder gewaehlt
            if motion:
                self._last = now
            if alarm:
                want = True
            elif night and rule["night"] == "aus":
                want = False if now - self._last >= NIGHT_REST else None
            elif lost or motion:
                want = True
            elif rule["off"]:
                want = False if now - self._last >= timedelta(minutes=rule["off"]) else None
            else:
                want = True                          # soll nie ausgehen: nach der Nacht wieder ein
            if want is True and (self._dark or moved or alarm and self._state(rule["screen"]) == STATE_OFF):
                await self._light(rule, True)
            elif want is False and not self._dark and self._state(rule["screen"]) == STATE_ON:
                await self._light(rule, False)

    async def _light(self, rule: dict[str, Any], on: bool) -> None:
        if await self._switch(rule["screen"], on):
            changed, self._dark = self._dark is on, not on
            if changed:
                async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

    async def _switch(self, entity: str, on: bool) -> bool:
        return bool(entity) and await self._call("switch", "turn_on" if on else "turn_off", {"entity_id": entity})

    async def _brightness(self, rule: dict[str, Any], night: bool, alarm: bool) -> None:
        """Nur bei "Nachts gedimmt": tagsueber bright, nachts dim, bei Rauchalarm voll."""
        if rule["on"] and rule["night"] == "dunkel":
            want = 100 if alarm else rule["dim"] if night else rule["bright"]
        elif self._level is not None and self._level != rule["bright"]:
            want = rule["bright"]                    # war noch gedimmt
        else:
            self._level = None
            return
        if want == self._level or not (number := self._number(rule["screen"])):
            return
        state = self.hass.states.get(number)
        if state is None or state.state in MISSING:
            return
        value = max(1, round(float(state.attributes.get("max", 255)) * want / 100))
        if await self._call("number", "set_value", {"entity_id": number, "value": value}):
            self._level = want

    def _number(self, screen: str) -> str | None:
        """Helligkeit desselben Tablets."""
        registry = er.async_get(self.hass)
        entry = registry.async_get(screen) if screen else None
        if entry is None or entry.device_id is None:
            return None
        return next((e.entity_id for e in er.async_entries_for_device(registry, entry.device_id)
                     if e.domain == "number" and e.unique_id.endswith("-screenBrightness")), None)

    async def _call(self, domain: str, service: str, data: dict[str, Any]) -> bool:
        try:
            async with asyncio.timeout(20):
                await self.hass.services.async_call(domain, service, data, blocking=True)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("Wall panel: %s.%s failed for %s: %s", domain, service, data["entity_id"], err or type(err).__name__)
            return False
        return True

    async def async_test(self) -> None:
        """Probe: Bildschirm kurz aus und wieder ein."""
        screen = self.rule()["screen"]
        if self._state(screen) in MISSING:
            raise HomeAssistantError(tr("Das Tablet ist gerade nicht erreichbar"))
        if self._testing:
            raise HomeAssistantError(tr("Die Probe läuft bereits"))
        self._testing = True
        try:
            async with self._lock:
                if not await self._switch(screen, False):
                    raise HomeAssistantError(tr("Der Bildschirm lässt sich nicht ausschalten"))
                await asyncio.sleep(TEST_SECONDS)
                if not (await self._switch(screen, True) or await self._switch(screen, True)):
                    raise HomeAssistantError(tr("Der Bildschirm lässt sich nicht wieder einschalten"))
                self._dark, self._last = False, dt_util.utcnow()
        finally:
            self._testing = False
