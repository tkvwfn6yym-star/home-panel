"""Rauchmelder: Alarm melden, die uebrigen Melder mitheulen lassen, Zustand der Melder ueberwachen.

Beobachtet werden alle Melder der Klassen smoke, gas und carbon_monoxide, auch ohne Raum und auch
neu hinzugekommene. Der Alarm im Panel kommt immer, alles Weitere wird in den Einstellungen gewaehlt.

Grundsaetze:
  - Ein Melder, der waehrend des Alarms verschwindet, gilt weiter als Alarm. Nur "aus" beendet ihn.
  - Jede Massnahme laeuft fuer sich. Faellt eine aus, laufen die anderen trotzdem.
  - Ausgeloest wird nur durch die Melder, die Rauch erkannt haben. Meldet ein Geraet wegen der
    mitlaufenden Sirene selbst Rauch, haelt das den Alarm nicht endlos am Leben.
  - Den ausloesenden Melder kann Home Assistant nicht stummschalten, das geht nur am Geraet.
  - Heult die Sirene eines Melders, ohne dass Easy-Home-Panel sie eingeschaltet hat und ohne dass ein Melder
    Rauch meldet, ist das ebenfalls ein Alarm ("siren"): Bild und Meldung, aber kein Licht, keine Rolllaeden.
  - Wird ein Melder am Geraet stummgeschaltet, meldet er sofort "kein Rauch" (Bosch BSD-2, beobachtet am
    01.01.2027). Das ist KEINE Entwarnung: Der Alarm bleibt leise stehen ("muted"), bis die Stummschaltung
    endet und der Melder dann immer noch keinen Rauch meldet.
  - Durchsage auf Lautsprechern (voice.py): wiederholt, bis jemand "Gesehen" tippt.
  - Licht, Rolllaeden und Durchsage laufen bei einer Probe nur mit, wenn es gewaehlt ist ("scope"). Danach
    steht alles wieder wie vorher, und die Regeln fuer Licht und Rolllaeden halten so lange still.
  - Proben (Meldung, Sirenen, Prueftaste am Melder) zeigen das Alarmbild auf allen Geraeten, klar als
    Probe gekennzeichnet. Ein echter Alarm verdraengt jede Probe.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable
from datetime import datetime, timedelta
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_OFF, STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, State, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er, floor_registry as fr
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import (
    TrackStates,
    async_call_later,
    async_track_state_change_filtered,
    async_track_time_interval,
)
from homeassistant.helpers.state import async_reproduce_state
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util, slugify

from .const import DOMAIN, SIGNAL_CONFIG, SMOKE_DEFAULTS, STORAGE_VERSION
from .voice import Announcer
from .texte import tr

_LOGGER = logging.getLogger(__name__)

KINDS = {"smoke": "Rauch", "gas": "Gas", "carbon_monoxide": "Kohlenmonoxid"}
REPEAT = 120                          # Meldung wiederholen, bis jemand reagiert (s)
MAX_REPEAT = 15                       # hoechstens so oft
RETRY = 15                            # nicht alle Handys erreicht: nach so vielen Sekunden erneut (s)
MAX_RETRY = 120                       # hoechstens so oft, also 30 Minuten
CHECK = timedelta(minutes=1)          # Melder und Batterien pruefen
LOST = timedelta(hours=1)             # so lange nicht erreichbar, dann melden
LOW = 10                              # Batterie schwach ab diesem Stand (%)
SIREN_TEST = 5                        # Dauer der Sirenenprobe (s)
SETTLE = 3                            # Sirene laeuft: so lange auf "Rauch" desselben Alarms warten (s)
QUIET = 15                            # nach eigenen Sirenen: so lange duerfen Rueckmeldungen nachlaufen (s)
PROBE = 60                            # Probealarm so lange anzeigen (s)
SPEAK = 30                            # Durchsage wiederholen, bis jemand reagiert (s)
MAX_SPEAK = 40                        # hoechstens so oft
BACK = 10                             # nach einer Probe: so oft pruefen, ob alles zurueck ist (s)
MAX_BACK = 9                          # danach gilt es als erledigt
WARM = 45                             # Durchsagen so lange nach dem Start im Voraus erzeugen (s)
SILENCED = "alarm_silenced"           # "stummgeschaltet" am Melder, erkannt an der unique_id (Zigbee2MQTT)
PROBES = ("button_pushed", "test_mode")      # Prueftaste und Testmodus, erkannt an der unique_id (Zigbee2MQTT)
NOTE = f"{DOMAIN}_smoke"


class SmokeManager:
    """Reagiert auf Rauchmelder und achtet darauf, dass sie erreichbar bleiben."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.smoke")
        # told = gemeldete Maengel {Melder: Art}, log = letzte Alarme
        self._data: dict[str, Any] = {}
        self._alarms: dict[str, str] = {}      # Melder -> seit (UTC, ISO)
        self._ack = False                      # jemand hat reagiert
        self._sounding: set[str] = set()       # von hier eingeschaltete Sirenen
        self._later: CALLBACK_TYPE | None = None
        self._retry: CALLBACK_TYPE | None = None
        self._muted: set[str] = set()          # Alarme, deren Melder am Geraet stummgeschaltet wurden
        self._clear_later: dict[str, CALLBACK_TYPE] = {}
        self._wail: str | None = None          # Sirenen heulen von selbst, seit (UTC, ISO)
        self._wailing: list[str] = []          # Melder, deren Sirenen das sind oder waren
        self._siren_later: CALLBACK_TYPE | None = None
        self._quiet: datetime | None = None    # bis dahin gehoeren laufende Sirenen noch zu uns
        self._cleanup = False                  # eigene Sirenen danach einmal nachfassen
        self._testing = False                  # Sirenenprobe laeuft
        self._probe: dict[str, str] | None = None
        self._probe_later: CALLBACK_TYPE | None = None
        self.voice = Announcer(hass)
        self._speak_later: CALLBACK_TYPE | None = None
        self._spoken = 0
        self._warm_later: CALLBACK_TYPE | None = None
        self._warm = ""                        # dafuer liegen die Durchsagen bereit
        self._before: list[State] = []         # Stand vor einer Probe
        self._held: set[str] = set()           # Geraete, die eine Probe gerade bewegt
        self._back_later: CALLBACK_TYPE | None = None
        self._count = self._fails = 0
        self._known: list[dict[str, Any]] = []
        self._reach: dict[str, str] = {}

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        self._data = {"told": {}, "log": [], **(await self._store.async_load() or {})}
        tracker = async_track_state_change_filtered(self.hass, TrackStates(False, set(), {"binary_sensor", "siren", "switch"}), self._event)
        entry.async_on_unload(tracker.async_remove)
        entry.async_on_unload(async_track_time_interval(self.hass, self._check, CHECK))
        entry.async_on_unload(self._stop)
        for state in self._detectors():        # brennt es schon beim Start?
            if state.state == STATE_ON:
                self._raise(state)
        if self._loud():
            self._look(SETTLE)
        entry.async_on_unload(self._cancel_looks)
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._rule_changed))
        self._prepare(WARM)

    @callback
    def _cancel_looks(self) -> None:
        self.voice.async_stop()
        for later in self._clear_later.values():
            later()
        self._clear_later = {}
        for later in (self._siren_later, self._probe_later, self._warm_later, self._back_later):
            if later:
                later()
        self._siren_later = self._probe_later = self._warm_later = self._back_later = None

    @callback
    def _stop(self) -> None:
        """Meldungen und Durchsagen beenden."""
        self._cancel_plan()
        if self._speak_later:
            self._speak_later()
            self._speak_later = None

    async def async_remove(self) -> None:
        self._data, self._alarms = {"told": {}, "log": []}, {}
        await self._store.async_remove()

    # ---- Melder ---------------------------------------------------------------
    @callback
    def rule(self) -> dict[str, Any]:
        return {**SMOKE_DEFAULTS, **self.hass.data[DOMAIN]["config"].get("smoke", {})}

    @callback
    def _detectors(self) -> list[State]:
        return [s for s in self.hass.states.async_all("binary_sensor") if s.attributes.get("device_class") in KINDS]

    @callback
    def _related(self, entity: str) -> dict[str, str]:
        """Batterie und Sirene desselben Geraets."""
        registry = er.async_get(self.hass)
        entry, out = registry.async_get(entity), {}
        if entry is None or entry.device_id is None:
            return out
        for e in er.async_entries_for_device(registry, entry.device_id):
            kind = e.device_class or e.original_device_class
            if e.domain == "siren":
                out["siren"] = e.entity_id
            elif e.domain == "binary_sensor" and SILENCED in e.unique_id:
                out["silenced"] = e.entity_id
            elif kind == "battery" and e.domain == "binary_sensor":
                out["low"] = e.entity_id
            elif kind == "battery" and e.domain == "sensor":
                out["level"] = e.entity_id
        return out

    @callback
    def _place(self, entity: str) -> str:
        """Raum mit Etage, sonst der Name des Melders."""
        entry = er.async_get(self.hass).async_get(entity)
        area_id = entry.area_id if entry else None
        if entry and not area_id and entry.device_id and (device := dr.async_get(self.hass).async_get(entry.device_id)):
            area_id = device.area_id
        area = ar.async_get(self.hass).async_get_area(area_id) if area_id else None
        if area is None:
            state = self.hass.states.get(entity)
            return tr("Melder ohne Raum ({0})", state.name if state else entity)
        floor = fr.async_get(self.hass).async_get_floor(area.floor_id) if area.floor_id else None
        return f"{area.name}, {floor.name}" if floor else area.name

    @callback
    def _kind(self, entity: str) -> str:
        state = self.hass.states.get(entity)
        return tr(KINDS.get(state.attributes.get("device_class") if state else "", "Rauch"))

    @callback
    def phones(self) -> dict[str, str]:
        """Handys und Tablets mit der App von Home Assistant: Dienst -> Name."""
        out = {}
        for entry in self.hass.config_entries.async_entries("mobile_app"):
            name = entry.data.get("device_name") or entry.title
            if self.hass.services.has_service("notify", service := f"mobile_app_{slugify(name)}"):
                out[service] = name
        return out

    @callback
    def describe(self) -> dict[str, Any]:
        """Stand fuer die Anzeige."""
        self._reach = self.phones()
        self._known = [{"e": s.entity_id, **self._related(s.entity_id)} for s in self._detectors()]
        return {
            "alarms": dict(self._alarms),
            "ack": self._ack,
            "muted": sorted(self._muted),
            "siren": {"at": self._wail, "places": [self._place(e) for e in self._wailing]} if self._wail else None,
            "probe": self._probe,
            "detectors": self._known,
            "phones": self._reach,
            "engines": self.voice.engines(),
            "log": self._data.get("log", []),
        }

    # ---- Alarm ----------------------------------------------------------------
    @callback
    def _event(self, event: Event) -> None:
        new: State | None = event.data["new_state"]
        if new is None:
            return
        if new.domain == "siren":
            self._siren_event(new)
            return
        if new.domain == "switch" or new.attributes.get("device_class") not in KINDS:
            for entity in [e for e in self._alarms if self._related(e).get("silenced") == new.entity_id]:
                self._settle(entity)
            old: State | None = event.data["old_state"]
            if new.state == STATE_ON and old is not None and old.state == STATE_OFF:
                self._button(new.entity_id)
            return
        if new.state == STATE_ON and new.entity_id in self._muted:
            self._alarms.pop(new.entity_id, None)      # nach der Stummschaltung immer noch Rauch: wieder voller Alarm
            self._muted.discard(new.entity_id)
        if new.state == STATE_ON and new.entity_id not in self._alarms:
            self._raise(new)
        elif new.state == STATE_OFF and new.entity_id in self._alarms:
            if self._related(new.entity_id).get("silenced"):
                self._settle(new.entity_id)
            else:
                self._clear(new.entity_id)

    # ---- Ende eines Alarms: wirklich vorbei oder nur stummgeschaltet? ------------------
    @callback
    def _settle(self, entity: str) -> None:
        """Kurz warten: "kein Rauch" kommt einen Moment vor "stummgeschaltet"."""
        if later := self._clear_later.pop(entity, None):
            later()

        @callback
        def check(_now: datetime) -> None:
            self._clear_later.pop(entity, None)
            if entity not in self._alarms or not self.hass.states.is_state(entity, STATE_OFF):
                return
            silenced = self.hass.states.get(self._related(entity).get("silenced", ""))
            if silenced is not None and silenced.state == STATE_ON:
                self._mute(entity)
            elif silenced is None or silenced.state == STATE_OFF:
                self._clear(entity)

        self._clear_later[entity] = async_call_later(self.hass, SETTLE, check)

    @callback
    def _mute(self, entity: str) -> None:
        """Am Melder stummgeschaltet: Jemand ist dort. Leise weiter warnen, aber nicht entwarnen."""
        if entity in self._muted:
            return
        self._muted.add(entity)
        _LOGGER.warning("Detector silenced, this is not an all-clear: %s", self._place(entity))
        if self._muted >= set(self._alarms):           # schlaegt kein anderer mehr an, zaehlt es wie "Gesehen"
            self._ack = True
            self._stop()
            self._run(self._sirens(False))
            self._run(self._send(tr("Melder stummgeschaltet"), tr("{0}. Das ist keine Entwarnung, bitte selbst nachsehen.", self._place(entity)), critical=False))
            self._run(self._say(tr("Der Rauchmelder wurde stummgeschaltet. {0}. Das ist keine Entwarnung. Bitte selbst nachsehen.", self._place(entity))))
        self._changed()

    @callback
    def _raise(self, state: State) -> None:
        self._wail, self._probe = None, None   # Rauch geht vor
        self._forget()
        entity, rule, first = state.entity_id, self.rule(), not self._alarms or self._ack      # nach "Gesehen" ein neuer Ort: wieder alles
        if self._alarms and self._related(entity).get("siren") in self._sounding:
            # Meldet nur, weil wir seine Sirene eingeschaltet haben? Manche Anbindungen tun das.
            # Als weiterer Ort melden, aber der Alarm haengt nicht von ihm ab.
            _LOGGER.warning("Smoke detector %s reports an alarm while its own siren is sounding along", entity)
        self._alarms[entity] = dt_util.utcnow().isoformat()
        self._ack = False
        self._count = self._fails = 0
        _LOGGER.warning("%s detected: %s", state.attributes.get("device_class", "smoke"), self._place(entity))
        self._note()
        self._plan()
        self._run(self._alert())
        self._announce()
        if first and rule["sirens"]:
            self._run(self._sirens(True))
        if first and rule["lights"]:
            self._run(self._lights())
        if first and rule["covers"]:
            self._run(self._covers())
        self._changed()

    @callback
    def _clear(self, entity: str) -> None:
        since = self._alarms.pop(entity)
        self._muted.discard(entity)
        log = [{"place": self._place(entity), "kind": self._kind(entity), "from": since, "to": dt_util.utcnow().isoformat()}]
        self._data["log"] = (log + self._data.get("log", []))[:10]
        self._save()
        rest = [e for e in self._alarms if self._related(e).get("siren") not in self._sounding or not self._sounding]
        if not self._alarms or not rest:       # niemand oder nur noch Melder, deren Sirene wir eingeschaltet haben
            self._stop()
            self._run(self._sirens(False))
        if not self._alarms:
            self._ack = False
            self._look(QUIET)                  # heult danach noch etwas?
            persistent_notification.async_dismiss(self.hass, NOTE)
            self._run(self._send(tr("Entwarnung"), tr("Kein Melder erkennt mehr {0}. Zuletzt: {1}", log[0]["kind"], log[0]["place"]), critical=False))
            self._run(self._say(tr("Entwarnung. Kein Melder erkennt mehr {0}.", log[0]["kind"])))
        else:
            self._note()
        self._changed()

    @callback
    def async_ack(self) -> None:
        """Jemand hat den Alarm gesehen: keine weiteren Meldungen, mitlaufende Sirenen aus."""
        if not self._alarms and not self._wail:
            self._end_probe()
            return
        self._ack = True
        self._stop()
        self._run(self._sirens(False))
        self._changed()

    def _title(self) -> str:
        if not self._alarms:
            return tr("Rauchmelder heulen!")
        return tr("{0} erkannt!", tr(" und ").join(sorted({self._kind(e) for e in self._alarms})))

    def _body(self) -> str:
        if not self._alarms:
            return tr("{0}. Kein Melder hat Rauch gemeldet, bitte nachsehen.", "; ".join(self._place(e) for e in self._wailing))
        return "; ".join(self._place(e) for e in self._alarms)

    @callback
    def _note(self) -> None:
        persistent_notification.async_create(self.hass, self._body(), self._title(), NOTE)

    async def _alert(self, only: list[str] | None = None) -> None:
        """Alarm melden. Nicht erreichte Handys bald noch einmal versuchen, nur diese.

        Kurz nach einem HA-Start gibt es den Dienst des Handys noch nicht, oder das Internet ist weg.
        """
        wanted = self.rule()["phones"] if only is None else only
        done = await self._send(self._title(), self._body(), critical=True, phones=wanted)
        missed = [p for p in wanted if p not in done]
        if missed and self._hot and not self._ack and self._fails < MAX_RETRY:
            self._fails += 1
            self._cancel_retry()

            @callback
            def retry(_now: datetime) -> None:
                self._retry = None
                if self._hot and not self._ack:
                    self._run(self._alert(missed))

            self._retry = async_call_later(self.hass, RETRY, retry)

    @callback
    def _cancel_retry(self) -> None:
        if self._retry:
            self._retry()
            self._retry = None

    @callback
    def _cancel_plan(self) -> None:
        self._cancel_retry()
        if self._later:
            self._later()
            self._later = None

    @callback
    def _plan(self) -> None:
        """Meldung an alle wiederholen, solange niemand reagiert."""
        self._cancel_plan()

        @callback
        def again(_now: datetime) -> None:
            self._later = None
            if self._hot and not self._ack and self._count < MAX_REPEAT:
                self._count += 1
                self._plan()
                self._run(self._alert())

        self._later = async_call_later(self.hass, REPEAT, again)

    # ---- Sirenen, die von selbst heulen -------------------------------------------
    @property
    def _hot(self) -> bool:
        return bool(self._alarms or self._wail)

    @property
    def wake(self) -> bool:
        """Soll das Wandpanel an sein? Auch fuer eine Probe, sonst saehe man sie dort nicht."""
        return self._hot or self._probe is not None

    @callback
    def _loud(self) -> dict[str, str]:
        """Laufende Sirenen von Meldern, die nicht von hier eingeschaltet wurden: Sirene -> Melder."""
        out = {}
        for state in self._detectors():
            siren = self._related(state.entity_id).get("siren")
            if siren and siren not in self._sounding and self.hass.states.is_state(siren, STATE_ON):
                out[siren] = state.entity_id
        return out

    @callback
    def _siren_event(self, new: State) -> None:
        if new.state == STATE_ON:
            if new.entity_id not in self._sounding and not self._alarms:
                self._look(SETTLE)
        elif new.state == STATE_OFF and self._wail and not self._loud():
            since, self._wail = self._wail, None
            place = "; ".join(self._place(e) for e in self._wailing)
            self._data["log"] = ([{"place": place, "kind": tr("Sirene"), "from": since, "to": dt_util.utcnow().isoformat()}] + self._data.get("log", []))[:10]
            self._save()
            self._stop()
            self._ack = False
            persistent_notification.async_dismiss(self.hass, NOTE)
            self._run(self._send(tr("Sirenen sind aus"), tr("Zuletzt: {0}", place), critical=False))
            self._changed()

    @callback
    def _look(self, seconds: float) -> None:
        """Gleich nachsehen, ob Sirenen ohne Rauchmeldung heulen."""
        if self._siren_later:
            self._siren_later()
        self._siren_later = async_call_later(self.hass, seconds, self._siren_check)

    @callback
    def _siren_check(self, _now: datetime) -> None:
        self._siren_later = None
        if self._testing:
            self._look(QUIET)
            return
        if self._quiet and (left := (self._quiet - dt_util.utcnow()).total_seconds()) > 0:
            self._look(left + 0.1)
            return
        loud, cleanup, self._cleanup = self._loud(), self._cleanup, False
        if not loud or self._alarms:
            return
        if cleanup:                            # unsere eigenen sind haengen geblieben: noch einmal ausschalten
            self._quiet = dt_util.utcnow() + timedelta(seconds=QUIET)
            self._run(self._silence(list(loud)))
            self._look(QUIET + 1)
            return
        new = [e for e in loud.values() if e not in self._wailing or not self._wail]
        if not new:
            return
        self._wailing = [*(self._wailing if self._wail else []), *new]
        self._wail = self._wail or dt_util.utcnow().isoformat()
        self._probe, self._ack = None, False
        self._forget()
        self._count = self._fails = 0
        _LOGGER.warning("Siren is sounding without a smoke alarm: %s", "; ".join(self._place(e) for e in self._wailing))
        self._note()
        self._plan()
        self._run(self._alert())
        self._announce()
        self._changed()

    async def _silence(self, sirens: list[str]) -> None:
        await asyncio.gather(*(self._call("siren", "turn_off", {"entity_id": s}) for s in sirens))

    async def async_silence(self) -> None:
        """Taste im Alarmbild: Sirenen aus, die ohne Rauchmeldung heulen. Bei Rauch bleibt alles an."""
        if self._wail and not self._alarms:
            await self._silence(list(self._loud()))

    # ---- Durchsage ---------------------------------------------------------------------
    @callback
    def _text(self, place: str = "", kind: str = "") -> str:
        """Kurz und eindeutig, der Ort kommt frueh."""
        if place or self._alarms:
            kinds = (kind or tr("Rauch")) if place else tr(" und ").join(sorted({self._kind(e) for e in self._alarms}))
            where = place or tr(" und ").join(dict.fromkeys(self._place(e) for e in self._alarms))
            return tr("Achtung! {0} erkannt. {1}. Alle sofort das Haus verlassen!", kinds, where)
        return tr("Achtung! Die Rauchmelder heulen. {0}. Bitte sofort nachsehen!", tr(" und ").join(self._place(e) for e in self._wailing))

    async def _say(self, text: str, fallback: str = "") -> int:
        rule = self.rule()
        return await self.voice.async_say(text, rule, fallback) if rule["voice"] and rule["speakers"] else 0

    @callback
    def _announce(self) -> None:
        """Gleich ansagen und wiederholen, solange niemand reagiert hat."""
        if self._speak_later:
            self._speak_later()
            self._speak_later = None
        self._spoken = 0

        @callback
        def speak(_now: datetime | None = None) -> None:
            self._speak_later = None
            if not self._hot or self._ack or self._spoken >= MAX_SPEAK or not self.rule()["voice"]:
                return
            self._spoken += 1
            first = next(iter(self._alarms), None)
            self._run(self._say(self._text(), self._text(self._place(first), self._kind(first)) if first else ""))
            self._speak_later = async_call_later(self.hass, SPEAK, speak)

        speak()

    @callback
    def _rule_changed(self) -> None:
        self._prepare(5)

    @callback
    def _prepare(self, seconds: float) -> None:
        """Durchsagen fuer jeden Melder im Voraus erzeugen lassen."""
        if self._warm_later:
            self._warm_later()

        @callback
        def warm(_now: datetime) -> None:
            self._warm_later = None
            rule = self.rule()
            texts = [self._text(self._place(s.entity_id), self._kind(s.entity_id)) for s in self._detectors()]
            key = repr((texts, rule["engine"]))
            if not rule["voice"] or not texts or key == self._warm:
                return

            async def work() -> None:
                from .voice import spoken

                if await self.voice.async_prepare([spoken(t) for t in texts], rule["engine"]):
                    self._warm = key

            self.hass.async_create_background_task(work(), f"{DOMAIN} voice")

        self._warm_later = async_call_later(self.hass, seconds, warm)

    # ---- Umfang einer Probe: Licht, Rolllaeden, danach alles zurueck ------------------
    @callback
    def holds(self, entity: str) -> bool:
        """Bewegt eine Probe dieses Geraet? Dann mischen sich die Regeln nicht ein und werten es nicht als Handbedienung."""
        return entity in self._held or (entity.startswith("light.") and "light" in self._held)

    @callback
    def _rehearse(self, text: str) -> None:
        """Was ein echter Alarm tun wuerde, soweit es fuer Proben gewaehlt ist."""
        rule = self.rule()
        scope = rule["scope"]
        if "voice" in scope:
            self._run(self._say(text))
        if self._held:
            return                             # eine fruehere Probe stellt noch zurueck
        lamps = self._targets("light") if "lights" in scope and rule["lights"] else []
        covers = [c for c in rule["covers"] if (s := self.hass.states.get(c)) and s.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN)] if "covers" in scope else []
        self._before = [s for e in (*lamps, *covers) if (s := self.hass.states.get(e)) and s.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN)]
        if lamps:
            self._held |= {"light", *lamps}
            self._run(self._lights())
        if covers:
            self._held |= set(covers)
            self._run(self._covers())

    @callback
    def _forget(self) -> None:
        """Echter Alarm: nichts mehr zurueckstellen, Licht und Fluchtweg bleiben."""
        self._before, self._held = [], set()
        if self._back_later:
            self._back_later()
            self._back_later = None

    @callback
    def _restore(self) -> None:
        """Nach der Probe alles wie vorher. Ist inzwischen ein Fenster oder eine Tuer offen, bleibt der Rollladen oben."""
        if not self._held:
            return
        rules, back = self.hass.data[DOMAIN]["shades"].rules(), []
        for state in self._before:
            window = rules.get(state.entity_id, {}).get("window")
            if state.domain == "cover" and window and self.hass.states.is_state(window, STATE_ON):
                self._held.discard(state.entity_id)
                continue
            back.append(state)
        self._before = back

        async def work() -> None:
            # Lampen und Rolllaeden getrennt: Klemmt das eine, laeuft das andere trotzdem
            for domain in ("light", "cover"):
                if states := [s for s in back if s.domain == domain]:
                    try:
                        async with asyncio.timeout(30):
                            await async_reproduce_state(self.hass, states)
                    except Exception as err:  # noqa: BLE001
                        _LOGGER.warning("Not everything was restored after the test: %s", err or type(err).__name__)

        self._run(work())
        self._release(0)

    @callback
    def _release(self, tries: int) -> None:
        """Regeln erst wieder freigeben, wenn die Rolllaeden wirklich zurueck sind."""
        @callback
        def check(_now: datetime) -> None:
            self._back_later = None
            self._held -= {e for e in self._held if not e.startswith("cover.")}
            for state in self._before:
                now = self.hass.states.get(state.entity_id)
                want, have = state.attributes.get("current_position"), now.attributes.get("current_position") if now else None
                if now is None or (now.state not in ("opening", "closing") and (want is None or have is None or abs(want - have) <= 3)):
                    self._held.discard(state.entity_id)
            if self._held and tries < MAX_BACK:
                self._release(tries + 1)
            else:
                self._before, self._held = [], set()

        self._back_later = async_call_later(self.hass, BACK, check)

    # ---- Probealarm auf allen Geraeten -----------------------------------------------
    @callback
    def _show_probe(self, place: str) -> None:
        if self._hot:
            return
        if self._probe_later:
            self._probe_later()
        self._probe = {"at": dt_util.utcnow().isoformat(), "place": place}
        self._probe_later = async_call_later(self.hass, PROBE, self._end_probe)
        self._changed()

    @callback
    def _end_probe(self, _now: datetime | None = None) -> None:
        if self._probe_later:
            self._probe_later()
            self._probe_later = None
        if self._probe:
            self._probe = None
            self._restore()
            self._changed()

    @callback
    def _button(self, entity: str) -> None:
        """Prueftaste am Melder oder Testmodus: derselbe Weg wie ein Alarm, aber als Probe."""
        entry = er.async_get(self.hass).async_get(entity)
        if self._hot or entry is None or not entry.device_id or not any(p in entry.unique_id for p in PROBES):
            return
        registry = er.async_get(self.hass)
        for state in self._detectors():
            if (e := registry.async_get(state.entity_id)) and e.device_id == entry.device_id:
                self._show_probe(place := self._place(state.entity_id))
                self._run(self._send(tr("Probealarm"), tr("Prüftaste oder Testmodus am Melder: {0}", place), critical=True))
                self._rehearse(tr("Dies ist eine Probe, kein echter Alarm. Rauchmelder {0}.", place))
                return

    # ---- Massnahmen -------------------------------------------------------------
    @callback
    def _run(self, job: Awaitable[Any]) -> None:
        async def safe() -> None:
            try:
                await job
            except Exception:
                _LOGGER.exception("Smoke alarm: action failed")

        self.hass.async_create_task(safe(), f"{DOMAIN} smoke")

    async def _call(self, domain: str, service: str, data: dict[str, Any]) -> str | None:
        """Einzeln aufrufen und Fehler nur vermerken: Ein Geraet darf die anderen nicht aufhalten."""
        try:
            async with asyncio.timeout(20):
                await self.hass.services.async_call(domain, service, data, blocking=True)
        except Exception as err:  # noqa: BLE001
            _LOGGER.error("Smoke alarm: %s.%s failed for %s: %s", domain, service, data.get("entity_id", ""), err or type(err).__name__)
            return str(err) or type(err).__name__
        return None

    async def _send(self, title: str, body: str, *, critical: bool, phones: list[str] | None = None) -> list[str]:
        """An die gewaehlten Handys. Kritisch: laut, auch bei "Nicht stoeren" (iPhone: muss in der App erlaubt sein)."""
        data: dict[str, Any] = {"tag": NOTE, "group": NOTE, "url": "/home-panel-mobil", "clickAction": "/home-panel-mobil"}
        if critical:
            data |= {
                "push": {"sound": {"name": "default", "critical": 1, "volume": 1.0}, "interruption-level": "critical"},
                "ttl": 0, "priority": "high", "channel": "alarm_stream",
            }
        phones = [p for p in (self.rule()["phones"] if phones is None else phones) if self.hass.services.has_service("notify", p)]
        done = await asyncio.gather(*(self._call("notify", p, {"title": title, "message": body, "data": data}) for p in phones))
        return [p for p, err in zip(phones, done, strict=True) if err is None]

    async def _sirens(self, on: bool) -> None:
        """Die uebrigen Rauchmelder mitheulen lassen. Am ausloesenden heult die Sirene schon von selbst."""
        if on:
            for state in self._detectors():
                siren = self._related(state.entity_id).get("siren")
                if siren and state.entity_id not in self._alarms:
                    self._sounding.add(siren)
            await asyncio.gather(*(self._call("siren", "turn_on", self._tone(s)) for s in self._sounding))
        elif self._sounding:
            sirens, self._sounding = self._sounding, set()
            self._calm()
            await self._silence(list(sirens))

    @callback
    def _calm(self) -> None:
        """Eigene Sirenen gehen aus: Nachzuegler abwarten, dann nachsehen und einmal nachfassen."""
        self._quiet, self._cleanup = dt_util.utcnow() + timedelta(seconds=QUIET), True
        self._look(QUIET + 1)

    @callback
    def _tone(self, siren: str) -> dict[str, Any]:
        state = self.hass.states.get(siren)
        tones = (state.attributes.get("available_tones") if state else None) or []
        return {"entity_id": siren, **({"tone": "smoke"} if "smoke" in tones else {})}

    @callback
    def _targets(self, domain: str) -> list[str]:
        """Sichtbare Geraete mit Raum, ohne Gruppen, deren Mitglieder selbst dabei sind."""
        registry, devices, out = er.async_get(self.hass), dr.async_get(self.hass), []
        for state in self.hass.states.async_all(domain):
            e = registry.async_get(state.entity_id)
            if e is None or e.hidden_by or e.entity_category or state.state == STATE_UNAVAILABLE or state.attributes.get("is_hue_group"):
                continue
            device = devices.async_get(e.device_id) if e.device_id else None
            if e.area_id or (device and device.area_id):
                out.append(state.entity_id)
        return out

    async def _lights(self) -> None:
        await asyncio.gather(*(self._call("light", "turn_on", {"entity_id": i, **({"brightness_pct": 100} if self._dims(i) else {})}) for i in self._targets("light")))

    @callback
    def _dims(self, light: str) -> bool:
        state = self.hass.states.get(light)
        return any(m != "onoff" for m in (state.attributes.get("supported_color_modes") if state else None) or [])

    async def _covers(self) -> None:
        """Nur die gewaehlten Rolllaeden: Fluchtweg und Sicht fuer die Feuerwehr."""
        await asyncio.gather(*(self._call("cover", "open_cover", {"entity_id": c}) for c in self.rule()["covers"]))

    # ---- Proben -----------------------------------------------------------------
    async def async_test(self, what: str) -> int:
        """Probe: Meldung an die Handys oder Sirenen fuer wenige Sekunden. Liefert die Zahl der erreichten Geraete."""
        if self._hot:
            raise HomeAssistantError(tr("Während eines Alarms ist keine Probe möglich"))
        if what == "push":
            phones = self.rule()["phones"]
            done = await self._send(tr("Probealarm"), tr("Das ist nur ein Test der Rauchmelder-Meldung."), critical=True)
            if phones and not done:
                raise HomeAssistantError(tr("Die Meldung wurde von keinem Gerät angenommen"))
            self._show_probe(tr("Testmeldung"))
            self._rehearse(tr("Dies ist eine Probe, kein echter Alarm. Bei Rauch hörst du hier, in welchem Raum es brennt."))
            return len(done)
        if what == "voice":
            rule = self.rule()
            if not rule["speakers"]:
                raise HomeAssistantError(tr("Es ist noch kein Lautsprecher gewählt"))
            done = await self.voice.async_say(tr("Dies ist ein Test der Durchsage, kein echter Alarm."), rule)
            if not done:
                raise HomeAssistantError(tr("Kein Lautsprecher hat die Durchsage angenommen"))
            return done
        sirens = [s for d in self._detectors() if (s := self._related(d.entity_id).get("siren"))]
        if not sirens:
            raise HomeAssistantError(tr("Keine Sirene gefunden"))
        self._testing = True
        self._show_probe(tr("Sirenentest"))
        try:
            errors = await asyncio.gather(*(self._call("siren", "turn_on", self._tone(s)) for s in sirens))
            await asyncio.sleep(SIREN_TEST)
        finally:
            self._testing = False
            if not self._alarms:               # inzwischen echter Alarm: weiterlaufen lassen
                self._calm()
                await self._silence(sirens)
        return sum(e is None for e in errors)

    # ---- Zustand der Melder -------------------------------------------------------
    @callback
    def _check(self, _now: datetime) -> None:
        known = [{"e": s.entity_id, **self._related(s.entity_id)} for s in self._detectors()]
        if known != self._known or self.phones() != self._reach:               # Melder neu, entfernt oder nach dem Start erst angekommen
            self._changed()
        told, found = self._data.setdefault("told", {}), {}
        for d in known:
            if problem := self._problem(d):
                found[d["e"]] = problem
        if self.rule()["service"]:
            for entity, problem in found.items():
                if told.get(entity) != problem:
                    text = tr("Batterie schwach") if problem == "low" else tr("Seit über einer Stunde nicht erreichbar")
                    self._run(self._send(tr("Rauchmelder: {0}", text), self._place(entity), critical=False))
                    persistent_notification.async_create(self.hass, self._place(entity), tr("Rauchmelder: {0}", text), f"{NOTE}_{slugify(entity)}")
        for entity in set(told) - set(found):
            persistent_notification.async_dismiss(self.hass, f"{NOTE}_{slugify(entity)}")
        if found != told:
            self._data["told"] = found
            self._save()

    @callback
    def _problem(self, detector: dict[str, str]) -> str | None:
        state = self.hass.states.get(detector["e"])
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return "lost" if state is None or dt_util.utcnow() - state.last_changed >= LOST else self._data["told"].get(detector["e"])
        if self.hass.states.is_state(detector.get("low", ""), STATE_ON):
            return "low"
        level = self.hass.states.get(detector.get("level", ""))
        try:
            return "low" if level and float(level.state) <= LOW else None
        except ValueError:
            return None

    @callback
    def _save(self) -> None:
        self._store.async_delay_save(lambda: self._data, 1)

    @callback
    def _changed(self) -> None:
        async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")
