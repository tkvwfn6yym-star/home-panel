"""Automationen: Licht bei Bewegung, eine Regel je Raum.

Eingeschaltet wird, wenn ein Melder neu anspringt oder eine Tuer aufgeht, es dunkel genug
ist und noch keine der gewaehlten Lampen brennt. Helligkeit und Lichtfarbe richten sich
nach der Tageszeit, nachts brennt auf Wunsch nur ein Nachtlicht.

Ausgeschaltet wird nur, was die Regel selbst eingeschaltet hat. Wer das Licht dazwischen
mit Taster, App oder Szene aendert, behaelt das letzte Wort, bis der Raum wieder leer ist.
Ein Tastendruck im Raum zaehlt immer, auch wenn die Lampen dabei schon passend stehen.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.components.automation import automations_with_entity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    EVENT_HOMEASSISTANT_STARTED,
    STATE_OFF,
    STATE_ON,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
)
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import (
    async_call_later,
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, LIGHT_DEFAULTS, LIGHT_TIMES, SIGNAL_CONFIG, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)

DEAD = (None, STATE_UNAVAILABLE, STATE_UNKNOWN)
TICK = timedelta(seconds=30)          # so oft wird spaetestens geprueft
GRACE = 60                            # nach einem HA-Start erst alle Geraete ankommen lassen
SETTLE = 5                            # so lange gehoeren Aenderungen noch zum eigenen Befehl (s)
PRESS = 10                            # aelter darf ein Tastendruck beim Eintreffen nicht sein (s)
DIMMED = 26                           # Helligkeit um mehr als 10 % veraendert = von Hand gedimmt


def level_at(times: dict[str, Any], clock: str) -> str:
    """Tageszeit zu einer Uhrzeit "HH:MM": day, eve oder night (zuletzt begonnener Abschnitt)."""
    starts = sorted((times[k], k) for k in ("day", "eve", "night"))
    current = starts[-1][1]               # vor dem ersten Beginn gilt der letzte von gestern
    for start, key in starts:
        if clock >= start:
            current = key
    return current


def _is_button(state: Any) -> bool:
    return state is not None and state.attributes.get("device_class") == "button"


class LightManager:
    """Wertet die Lichtregeln aller Raeume aus."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.lights")
        # Je Raum: set = selbst eingeschaltete Lampen, last = zuletzt jemand da,
        # hand = von Hand geaendert, sent = Zeit des letzten eigenen Befehls
        self._run: dict[str, dict[str, Any]] = {}
        self._ready = False
        self._unwatch: CALLBACK_TYPE | None = None
        self._watched: set[str] = set()
        self._press: dict[str, set[str]] = {}      # Taster je Regel
        self._later: dict[str, CALLBACK_TYPE] = {}
        self._public: dict[str, Any] = {}

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        """Merker von vorher laden, damit auch nach einem Neustart ausgeschaltet wird."""
        self._run = await self._store.async_load() or {}
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._rules_changed))
        entry.async_on_unload(async_track_time_interval(self.hass, self._refresh, TICK))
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
        now = dt_util.utcnow().isoformat()
        for run in self._run.values():     # Nachlauf nach dem Neustart neu beginnen
            run["last"] = now
        self._rules_changed()

    @callback
    def _stop(self) -> None:
        self._ready = False
        if self._unwatch:
            self._unwatch()
            self._unwatch = None
        self._watched = set()
        for cancel in self._later.values():
            cancel()
        self._later.clear()

    async def async_remove(self) -> None:
        """Beim Loeschen der Integration auch die Merker entfernen."""
        self._run = {}
        await self._store.async_remove()

    # ---- Regeln ---------------------------------------------------------------
    @callback
    def rules(self) -> dict[str, dict[str, Any]]:
        """Nur eingeschaltete Regeln, fehlende Angaben mit Vorgaben ergaenzt."""
        saved = self.hass.data[DOMAIN]["config"].get("light_rules", {})
        return {a: {**LIGHT_DEFAULTS, **r} for a, r in saved.items() if r.get("on")}

    def _times(self) -> dict[str, Any]:
        return {**LIGHT_TIMES, **self.hass.data[DOMAIN]["config"].get("light_times", {})}

    @callback
    def _buttons(self) -> dict[str, set[str]]:
        """Taster je Raum, der Raum kommt vom Geraet oder von der Entitaet."""
        entities, devices = er.async_get(self.hass), dr.async_get(self.hass)
        result: dict[str, set[str]] = {}
        for state in self.hass.states.async_all("event"):
            if not _is_button(state) or not (entry := entities.async_get(state.entity_id)):
                continue
            device = devices.async_get(entry.device_id) if entry.device_id else None
            if area := entry.area_id or (device.area_id if device else None):
                result.setdefault(area, set()).add(state.entity_id)
        return result

    @callback
    def _refresh(self, _now: datetime) -> None:
        """Regelmaessig pruefen, dabei auch neu angelernte oder umgezogene Taster finden."""
        self._rules_changed()

    @callback
    def _rules_changed(self) -> None:
        if not self._ready:
            return
        rules = self.rules()
        for area in [a for a in self._run if a not in rules]:
            self._run.pop(area)            # ausgeschaltet: Licht bleibt, wie es ist
            self._save()
        ids: set[str] = set()
        found = self._buttons() if rules else {}
        self._press = {
            a: (found.get(a, set()) - set(r["no_buttons"])) | set(r["buttons"]) for a, r in rules.items()
        }
        for area, rule in rules.items():
            ids |= {*rule["motion"], *rule["doors"], *rule["lights"], *rule["night_lights"], *self._press[area]}
        if ids != self._watched:
            if self._unwatch:
                self._unwatch()
            self._watched = ids
            self._unwatch = async_track_state_change_event(self.hass, ids, self._event) if ids else None
        self._tick()

    @callback
    def _save(self) -> None:
        self._store.async_delay_save(lambda: self._run, 5)

    # ---- Ereignisse -----------------------------------------------------------
    @callback
    def _event(self, event: Event) -> None:
        entity, old, new = event.data["entity_id"], event.data["old_state"], event.data["new_state"]
        if self._ready and entity.startswith("event."):
            self._pressed(entity, new)
            return
        if not self._ready or old is None or new is None or old.state in DEAD or new.state in DEAD:
            return                         # Ausfall oder Rueckkehr eines Geraets ist keine Bewegung
        rises = old.state != STATE_ON and new.state == STATE_ON
        for area, rule in self.rules().items():
            try:
                if entity in rule["motion"] or entity in rule["doors"]:
                    if rises:
                        self._arrive(area, rule)
                    elif entity in rule["motion"] and area in self._run:
                        self._run[area]["last"] = dt_util.utcnow().isoformat()   # Nachlauf beginnt jetzt
                elif (entity in rule["lights"] or entity in rule["night_lights"]) and not self.hass.data[DOMAIN]["smoke"].holds(entity):
                    self._touched(area, entity, old, new)
            except Exception:              # eine fehlerhafte Regel darf die anderen nicht anhalten
                _LOGGER.exception("Lichtregel für %s nicht ausgewertet", area)
        self._tick()

    @callback
    def _pressed(self, entity: str, new: Any) -> None:
        """Taster im Raum gedrueckt: Ab jetzt entscheidet der Mensch, bis der Raum leer ist."""
        # Der Zustand ist der Zeitpunkt des Drucks. Kommt ein Geraet nach einem Ausfall
        # zurueck, steht dort ein alter Zeitpunkt, das ist kein neuer Tastendruck.
        stamp = dt_util.parse_datetime(new.state) if new and new.state not in DEAD else None
        if stamp is None or abs((dt_util.utcnow() - stamp).total_seconds()) > PRESS:
            return
        for area in self.rules():
            if entity in self._press.get(area, ()):
                self._by_hand(area)
        self._tick()

    @callback
    def _by_hand(self, area: str) -> None:
        run = self._run.setdefault(area, {"set": [], "last": None, "hand": False, "sent": None})
        run.update(set=[], hand=True, last=dt_util.utcnow().isoformat())
        self._save()

    @callback
    def _touched(self, area: str, entity: str, old: Any, new: Any) -> None:
        """Hat jemand anderes eine Lampe dieser Regel veraendert?"""
        run = self._run.get(area) or {"set": [], "sent": None}
        if not run["set"] and new.state == STATE_ON:
            return                         # Licht von Hand an: gehoert nicht zur Regel
        # Eigene Befehle wirken nach. Hat ein Benutzer in der App geschaltet, zaehlt es sofort
        if new.context.user_id is None and run["sent"] and self._ago(run["sent"]) < SETTLE:
            return
        before, after = old.attributes.get("brightness"), new.attributes.get("brightness")
        dimmed = before is not None and after is not None and abs(before - after) > DIMMED
        if old.state != new.state or (entity in run["set"] and dimmed):
            self._by_hand(area)

    @staticmethod
    def _ago(stamp: str) -> float:
        return (dt_util.utcnow() - dt_util.parse_datetime(stamp)).total_seconds()

    def _is_on(self, entity: str) -> bool:
        return self.hass.states.is_state(entity, STATE_ON)

    def _number(self, entity: str) -> float | None:
        state = self.hass.states.get(entity) if entity else None
        try:
            value = float(state.state) if state else None
        except ValueError:
            return None
        if value is not None and state.attributes.get("unit_of_measurement") == "kW":
            value *= 1000
        return value

    # ---- Einschalten ----------------------------------------------------------
    def _dark(self, rule: dict[str, Any]) -> bool:
        if rule["cond"] == "always":
            return True
        if rule["cond"] == "lux" and (lux := self._number(rule["lux_e"])) is not None:
            return lux < rule["lux"]
        sun = self.hass.states.get("sun.sun")      # auch Ersatz, wenn der Helligkeitssensor ausfaellt
        return sun is None or float(sun.attributes.get("elevation", -90)) < rule["sun"]

    def _paused(self, rule: dict[str, Any]) -> bool:
        if rule["block"] and self._is_on(rule["block"]):
            return True
        return any((self._number(d["e"]) or 0) > d["on"] for d in rule["devices"])

    @callback
    def _arrive(self, area: str, rule: dict[str, Any]) -> None:
        run = self._run.setdefault(area, {"set": [], "last": None, "hand": False, "sent": None})
        clear = run["last"] is None or self._ago(run["last"]) >= rule["after"]
        run["last"] = dt_util.utcnow().isoformat()
        if clear:
            run["hand"] = False
        self._save()
        if run["set"] or run["hand"] or self._paused(rule) or not self._dark(rule):
            return
        if any(self._is_on(i) for i in {*rule["lights"], *rule["night_lights"]}):
            return                         # es brennt schon Licht, das jemand so wollte
        times = self._times()
        level = level_at(times, dt_util.now().strftime("%H:%M"))
        wanted = rule["night_lights"] if level == "night" and rule["night_lights"] else rule["lights"]
        lamps = [i for i in wanted if self.hass.states.is_state(i, STATE_OFF)]
        if not lamps:
            return
        run.update(set=lamps, sent=run["last"])
        calls: dict[tuple, list[str]] = {}     # Lampen mit gleichen Werten gemeinsam schalten
        for lamp in lamps:
            data = self._look(lamp, times[f"{level}_bri"], times[f"{level}_ct"]) if rule["adapt"] else {}
            calls.setdefault(tuple(sorted(data.items())), []).append(lamp)
        for data, group in calls.items():
            self._call("turn_on", {"entity_id": group, **dict(data)})

    def _look(self, lamp: str, bri: int, kelvin: int) -> dict[str, int]:
        """Helligkeit und Lichtfarbe, soweit die Lampe das kann."""
        attrs = self.hass.states.get(lamp).attributes
        modes = [str(m) for m in attrs.get("supported_color_modes") or []]
        data = {}
        if any(m != "onoff" for m in modes):
            data["brightness_pct"] = bri
        if "color_temp" in modes:
            low, high = attrs.get("min_color_temp_kelvin") or 2000, attrs.get("max_color_temp_kelvin") or 6500
            data["color_temp_kelvin"] = min(max(kelvin, low), high)
        return data

    # ---- Ausschalten ----------------------------------------------------------
    @callback
    def _tick(self, _now: datetime | None = None) -> None:
        if not self._ready:
            return
        for area, rule in self.rules().items():
            run = self._run.get(area)
            if run is None or not (run["set"] or run["hand"]):
                continue
            if any(self._is_on(i) for i in rule["motion"]):
                run["last"] = dt_util.utcnow().isoformat()
                continue
            if any(self.hass.data[DOMAIN]["smoke"].holds(i) for i in run["set"]):
                self._wake(area, 30)           # Probealarm laeuft: erst danach ausschalten
                continue
            rest = rule["after"] - (self._ago(run["last"]) if run["last"] else rule["after"])
            if rest > 0:
                self._wake(area, rest)
                continue
            lamps = [i for i in run["set"] if self._is_on(i)]
            run.update(set=[], hand=False, sent=dt_util.utcnow().isoformat())
            self._save()
            if lamps:
                self._call("turn_off", {"entity_id": lamps})
        self._publish()

    @callback
    def _wake(self, area: str, seconds: float) -> None:
        """Genau dann noch einmal pruefen, wenn der Nachlauf endet."""
        if cancel := self._later.pop(area, None):
            cancel()

        @callback
        def fire(_now: datetime) -> None:
            self._later.pop(area, None)
            self._tick()

        self._later[area] = async_call_later(self.hass, seconds + 0.05, fire)

    @callback
    def _call(self, service: str, data: dict[str, Any]) -> None:
        async def run() -> None:
            try:
                await self.hass.services.async_call("light", service, data, blocking=True)
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("light.%s für %s nicht ausgeführt: %s", service, data["entity_id"], err)

        self.hass.async_create_task(run(), f"{DOMAIN} light.{service}")

    # ---- Anzeige --------------------------------------------------------------
    @callback
    def describe(self) -> dict[str, Any]:
        """Stand je Raum und Automationen, die dieselben Melder und Lampen verbinden."""
        saved = self.hass.data[DOMAIN]["config"].get("light_rules", {})
        result = {}
        for area, part in saved.items():
            rule = {**LIGHT_DEFAULTS, **part}
            lamps = {*rule["lights"], *rule["night_lights"]}
            # Alte Automationen schalten oft eine Gruppe statt der einzelnen Lampen
            lamps |= {
                s.entity_id for s in self.hass.states.async_all("light")
                if lamps & set(s.attributes.get("entity_id") or [])
            }
            sensors = {*rule["motion"], *rule["doors"]}
            by_lamp = {a for i in lamps for a in automations_with_entity(self.hass, i)}
            by_sensor = {a for i in sensors for a in automations_with_entity(self.hass, i)}
            result[area] = {**self._public.get(area, {}), "automations": sorted(by_lamp & by_sensor)}
        return result

    @callback
    def _publish(self) -> None:
        public = {a: {"lit": bool(r["set"]), "hand": r["hand"]} for a, r in self._run.items()}
        if public != self._public:
            self._public = public
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")
