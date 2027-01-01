"""Anwesenheits-Simulation fuer den Urlaub.

Abends brennen abwechselnd einzelne Lampen, als waere jemand zu Hause:
  Beginn   Sonnenuntergang oder feste Uhrzeit, jeden Tag um bis zu JITTER Minuten verschoben
  Ablauf   hoechstens "count" Lampen gleichzeitig, jede brennt "min" bis "max" Minuten
  Ende     feste Uhrzeit, ebenfalls verschoben; danach gehen die Lampen nacheinander aus
Ausgeschaltet wird nur, was die Simulation selbst eingeschaltet hat. Schaltet jemand eine Lampe von
Hand aus, bleibt sie aus und die Simulation macht 30 bis 60 Minuten Pause. Ist jemand zu Hause ("home"), kommt keine neue Lampe dazu.
Nach dem Datum "until" ruht die Simulation.
"""

from __future__ import annotations

import logging
import random
from datetime import date, datetime, timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_HOME, STATE_OFF, STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.helpers.sun import get_astral_event_date
from homeassistant.util import dt as dt_util

from .const import AWAY_DEFAULTS, DOMAIN, SIGNAL_CONFIG, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)

DEAD = (STATE_UNAVAILABLE, STATE_UNKNOWN)
TICK = timedelta(seconds=60)
GRACE = 120                          # nach einem HA-Start erst alle Geraete ankommen lassen (s)
JITTER = 12                          # so viele Minuten verschieben sich Beginn und Ende je Tag
SETTLE = timedelta(seconds=90)       # so lange darf eine Lampe brauchen, bis sie "an" meldet


class AwayManager:
    """Schaltet jede Minute hoechstens eine Lampe ein und abgelaufene aus."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.away")
        # lit: {Lampe: [an seit, aus um, hat gebrannt]}, next = fruehestens dann die naechste, last = zuletzt gewaehlte
        self._run: dict[str, Any] = {"lit": {}, "next": None, "last": None}
        self._ready = False
        self._show: dict[str, Any] = {}
        self._rng = random.Random()

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        self._run.update(await self._store.async_load() or {})
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._tick))
        entry.async_on_unload(async_track_time_interval(self.hass, self._tick, TICK))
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
        self._ready = True
        self._tick()

    @callback
    def _stop(self) -> None:
        self._ready = False

    async def async_remove(self) -> None:
        self._run = {"lit": {}, "next": None, "last": None}
        await self._store.async_remove()

    # ---- Anzeige ----------------------------------------------------------------
    @callback
    def rule(self) -> dict[str, Any]:
        return {**AWAY_DEFAULTS, **self.hass.data[DOMAIN]["config"].get("away", {})}

    @callback
    def describe(self) -> dict[str, Any]:
        return self._show

    # ---- Zeiten -----------------------------------------------------------------
    def _window(self, rule: dict[str, Any], day: date) -> tuple[datetime, datetime]:
        """Beginn und Ende des Abends. Die Verschiebung ist den ganzen Tag dieselbe."""
        rng = random.Random(f"{DOMAIN}{day.isoformat()}")
        zone = dt_util.get_default_time_zone()

        def at(text: str) -> datetime:
            hour, minute = map(int, text.split(":"))
            return datetime(day.year, day.month, day.day, hour, minute, tzinfo=zone)

        begin = at(rule["start"]) if rule["start"] else None
        if begin is None:
            sunset = get_astral_event_date(self.hass, "sunset", day)
            begin = dt_util.as_local(sunset) if sunset else at("18:00")
        end = at(rule["end"])
        if end <= begin:
            end += timedelta(days=1)             # z. B. 00:30
        return (
            begin + timedelta(minutes=rng.uniform(-JITTER, JITTER)),
            end + timedelta(minutes=rng.uniform(-JITTER, JITTER)),
        )

    def _why(self, rule: dict[str, Any], now: datetime) -> str:
        """Warum kommt gerade keine Lampe dazu? "run" = die Simulation laeuft."""
        if not rule["on"]:
            return "off"
        if not rule["lights"]:
            return "lights"
        if rule["until"] and now.date().isoformat() > rule["until"]:
            return "ended"
        if rule["home"] and any(s.state == STATE_HOME for s in self.hass.states.async_all("person")):
            return "home"
        for day in (now.date(), now.date() - timedelta(days=1)):
            begin, end = self._window(rule, day)
            if begin <= now < end:
                return "run"
        return "day"

    # ---- Ablauf -----------------------------------------------------------------
    @callback
    def _tick(self, _now: datetime | None = None) -> None:
        if not self._ready:
            return
        rule, now = self.rule(), dt_util.now()
        why, lit, before = self._why(rule, now), self._run["lit"], repr(self._run)
        for lamp, (since, until, *_) in list(lit.items()):
            state = self.hass.states.get(lamp)
            young = now - dt_util.parse_datetime(since) < SETTLE
            if state is not None and state.state in DEAD:
                continue                         # nicht erreichbar: spaeter ausschalten, wenn sie zurueck ist
            if state is not None and state.state == STATE_ON and len(lit[lamp]) == 2:
                lit[lamp].append(True)           # hat wirklich gebrannt
            if state is None or (state.state == STATE_OFF and (not young or len(lit[lamp]) > 2)):
                if len(lit.pop(lamp)) > 2 and why == "run":
                    self._later(now, 30, 60)     # jemand hat sie ausgeschaltet: erst einmal Ruhe geben
            elif why == "off" or now >= dt_util.parse_datetime(until):
                del lit[lamp]
                if state.state == STATE_ON:
                    self._call("turn_off", lamp)
        if why != "run":
            self._run["next"] = None
        elif self._run["next"] is None:          # der Abend beginnt
            self._later(now, 0, 8)
        elif now >= dt_util.parse_datetime(self._run["next"]) and sum(not self._dead(i) for i in lit) < rule["count"]:
            self._light(rule, now)
        if before != repr(self._run):
            self._store.async_delay_save(lambda: self._run, 5)
        show = {"why": why, "lit": sorted(lit)}
        if show != self._show:
            self._show = show
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

    def _dead(self, lamp: str) -> bool:
        state = self.hass.states.get(lamp)
        return state is None or state.state in DEAD

    def _later(self, now: datetime, low: float, high: float) -> None:
        self._run["next"] = (now + timedelta(minutes=self._rng.uniform(low, high))).isoformat()

    def _light(self, rule: dict[str, Any], now: datetime) -> None:
        free = [i for i in rule["lights"] if self.hass.states.is_state(i, STATE_OFF) and i not in self._run["lit"]]
        if other := [i for i in free if i != self._run["last"]]:
            free = other                         # nicht dieselbe Lampe zweimal hintereinander
        self._later(now, 5, 25)
        if not free:
            return
        lamp = self._rng.choice(free)
        until = now + timedelta(minutes=self._rng.uniform(rule["min"], max(rule["min"], rule["max"])))
        self._run["lit"][lamp] = [now.isoformat(), until.isoformat()]
        self._run["last"] = lamp
        self._call("turn_on", lamp)

    def _call(self, service: str, lamp: str) -> None:
        async def call() -> None:
            try:
                await self.hass.services.async_call("light", service, {"entity_id": lamp}, blocking=True)
            except Exception as err:             # eine gestoerte Lampe haelt die anderen nicht auf
                _LOGGER.warning("Presence simulation: could not switch %s: %s", lamp, err)

        self.hass.async_create_task(call(), f"{DOMAIN} away")
