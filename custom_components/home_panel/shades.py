"""Automationen: eine Regel je Rollladen.

Alle Gruende, einen Rollladen zu bewegen, laufen hier zusammen. Es gewinnt immer der
wichtigste, dadurch arbeiten nie zwei Automationen gegeneinander:

    1. Sturm (nur bei geschlossenem Fenster)   2. Nacht          3. Fenster offen
    4. Handbedienung                           5. Raum in Nutzung (Melder oder Geraet)
    6. Sonnenschutz                            7. sonst offen

Gefahren wird nur, wenn sich der Grund aendert oder die Sonne merklich weiterwandert.
Wer den Rollladen selbst verstellt, behaelt das letzte Wort bis zum naechsten Wechsel
zwischen Tag und Nacht (oder bis zu einem Sturm).
"""

from __future__ import annotations

import logging
from datetime import datetime, time, timedelta
from math import cos, radians, tan
from typing import Any

from homeassistant.components.automation import automations_with_entity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    EVENT_HOMEASSISTANT_STARTED,
    STATE_ON,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
    UnitOfSpeed,
    UnitOfTemperature,
)
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, State, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import (
    async_call_later,
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import SpeedConverter, TemperatureConverter

from .const import DOMAIN, SHADE_DEFAULTS, SIGNAL_CONFIG, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)

DEAD = (None, STATE_UNAVAILABLE, STATE_UNKNOWN)
TICK = timedelta(seconds=30)          # so oft wird spaetestens geprueft
GRACE = 120                           # nach einem HA-Start erst alle Geraete ankommen lassen
CONTACT = 2                           # Fensterkontakt: so lange muss er gleich bleiben (s)
DEVICE_ON = 30                        # Geraet gilt nach dieser Zeit als eingeschaltet (s)
PRESENCE_ON = 60                      # nur kurz im Raum: noch keine Beschattung (s)
TRAVEL = 90                           # laengste Fahrzeit eines Rollladens (s)
SETTLE = 8                            # so lange ruhig, bis eine Stellung als erreicht gilt (s)
TOLERANCE = 5                         # Abweichung in %, die noch als gleich gilt
STORM_CALM = 10                       # Sturm endet erst 10 km/h unter der Grenze
FAIR = ("sunny", "partlycloudy", *DEAD)
BAD_WEATHER = 600                     # schlechtes Wetter muss 10 min anhalten


def _seconds(now: datetime, since: datetime) -> float:
    return (now - since).total_seconds()


def parse_time(value: str) -> time | None:
    """ "08:00" als Uhrzeit, leer = keine."""
    return dt_util.parse_time(value) if value else None


def is_night(rule: dict[str, Any], clock: time) -> bool:
    """Zwischen Schliess- und Oeffnungszeit. Fehlt eine der beiden, gibt es keine Nacht."""
    opens, closes = parse_time(rule["open"]), parse_time(rule["close"])
    if opens is None or closes is None or opens == closes:
        return False
    if opens < closes:
        return clock < opens or clock >= closes
    return closes <= clock < opens     # Schliesszeit nach Mitternacht


def sun_on_window(rule: dict[str, Any], azimuth: float, elevation: float) -> bool:
    """Scheint die Sonne auf dieses Fenster? Fensterrichtung in Grad, Nord = 0."""
    side = (azimuth - rule["azimuth"] + 180) % 360 - 180
    return elevation >= rule["elevation"] and abs(side) <= rule["angle"]


def sun_position(rule: dict[str, Any], azimuth: float, elevation: float) -> int:
    """Je hoeher die Sonne, desto weiter darf der Rollladen offen bleiben.

    Gerechnet wird mit 10 cm Lichteinfall auf dem Boden und 2 m Glashoehe.
    """
    side = (azimuth - rule["azimuth"] + 180) % 360 - 180
    ray = 0.1 * tan(radians(elevation)) / max(cos(radians(side)), 0.087)
    free = min(max((ray - 0.1) / 2, 0), 1)
    return round(rule["sun_pos"] + free * (100 - rule["sun_pos"]))


class ShadeManager:
    """Wertet die Regeln aller Rolllaeden aus und faehrt sie."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.shades")
        self._run: dict[str, dict[str, Any]] = {}       # Laufzeitdaten je Rollladen
        self._since: dict[tuple[str, str], datetime] = {}   # seit wann ein Melder abweicht
        self._ready = False
        self._watched: set[str] = set()
        self._unwatch: CALLBACK_TYPE | None = None
        self._later: dict[str, CALLBACK_TYPE] = {}
        self._public: dict[str, Any] = {}

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        """Stand von vorher laden. Gefahren wird erst, wenn HA fertig gestartet ist."""
        self._run = await self._store.async_load() or {}
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._rules_changed))
        entry.async_on_unload(async_track_time_interval(self.hass, self._tick, TICK))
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
        """Beim Loeschen der Integration auch die Laufzeitdaten entfernen."""
        self._run = {}
        await self._store.async_remove()

    # ---- Regeln ---------------------------------------------------------------
    @callback
    def rules(self) -> dict[str, dict[str, Any]]:
        """Nur eingeschaltete Regeln, fehlende Angaben mit Vorgaben ergaenzt."""
        saved = self.hass.data[DOMAIN]["config"].get("shades", {})
        return {c: {**SHADE_DEFAULTS, **r} for c, r in saved.items() if r.get("on")}

    @callback
    def _rules_changed(self) -> None:
        if not self._ready:
            return
        rules = self.rules()
        for cover in [c for c in self._run if c not in rules]:
            self._run.pop(cover)           # ausgeschaltet: beim Einschalten neu beginnen
            for key in [k for k in self._since if k[0] == cover]:
                self._since.pop(key)
            self._store.async_delay_save(lambda: self._run, 5)
        weather = self._weather_id()
        ids = {"sun.sun", weather} if rules else set()
        for cover, rule in rules.items():
            ids |= {cover, rule["window"], rule["night"], *rule["presence"], *(d["e"] for d in rule["devices"])}
        ids -= {"", None}
        if ids != self._watched:
            if self._unwatch:
                self._unwatch()
            self._watched = ids
            self._unwatch = async_track_state_change_event(self.hass, ids, self._event) if ids else None
        self._tick()

    @callback
    def _event(self, event: Event) -> None:
        self._tick()

    @callback
    def _tick(self, _now: datetime | None = None) -> None:
        if not self._ready:
            return
        for cover, rule in self.rules().items():
            try:
                self._evaluate(cover, rule)
            except Exception:              # eine fehlerhafte Regel darf die anderen nicht anhalten
                _LOGGER.exception("Could not evaluate the shading rule for %s", cover)
        self._publish()

    # ---- Messwerte ------------------------------------------------------------
    def _weather_id(self) -> str | None:
        chosen = self.hass.data[DOMAIN]["config"].get("weather")
        if chosen and self.hass.states.get(chosen):
            return chosen
        return next(iter(sorted(self.hass.states.async_entity_ids("weather"))), None)

    def _weather(self) -> tuple[State | None, float | None, float | None]:
        """Wetter mit Wind in km/h und Temperatur in °C."""
        state = self.hass.states.get(self._weather_id() or "")
        if state is None or state.state in DEAD:
            return None, None, None
        wind, temp = state.attributes.get("wind_speed"), state.attributes.get("temperature")
        if wind is not None:
            unit = state.attributes.get("wind_speed_unit") or UnitOfSpeed.KILOMETERS_PER_HOUR
            wind = SpeedConverter.convert(float(wind), unit, UnitOfSpeed.KILOMETERS_PER_HOUR)
        if temp is not None:
            unit = state.attributes.get("temperature_unit") or UnitOfTemperature.CELSIUS
            temp = TemperatureConverter.convert(float(temp), unit, UnitOfTemperature.CELSIUS)
        return state, wind, temp

    def _held_for(self, cover: str, key: str, value: bool, seconds: float, now: datetime) -> bool:
        """True, wenn value seit mindestens so vielen Sekunden durchgehend gilt."""
        slot = (cover, key)
        if not value:
            self._since.pop(slot, None)
            return False
        since = self._since.setdefault(slot, now)
        rest = seconds - _seconds(now, since)
        if rest > 0:
            self._wake(cover, key, rest)
        return rest <= 0

    @callback
    def _wake(self, cover: str, key: str, seconds: float) -> None:
        """Genau dann noch einmal pruefen, wenn eine Wartezeit ablaeuft."""
        name = f"{cover} {key}"
        if name in self._later:
            return

        @callback
        def fire(_now: datetime) -> None:
            self._later.pop(name, None)
            self._tick()

        self._later[name] = async_call_later(self.hass, seconds + 0.05, fire)

    def _switch(self, cover: str, run: dict[str, Any], key: str, on: bool | None,
                off: bool | None, wait_on: float, wait_off: float, now: datetime) -> bool:
        """Schaltet erst um, wenn der neue Zustand lange genug anhaelt. None = unbekannt, bleibt."""
        active = run["src"].get(key)
        if active is None:                     # neue Regel: jetzigen Zustand uebernehmen
            active = bool(on)
        elif active:
            active = not self._held_for(cover, key, bool(off), wait_off, now)
        else:
            active = self._held_for(cover, key, bool(on), wait_on, now)
        if active != run["src"].get(key):
            self._since.pop((cover, key), None)
        run["src"][key] = active
        return active

    def _binary(self, entity: str) -> bool | None:
        state = self.hass.states.get(entity) if entity else None
        return None if state is None or state.state in DEAD else state.state == STATE_ON

    # ---- Entscheiden ----------------------------------------------------------
    def _facts(self, cover: str, rule: dict[str, Any], run: dict[str, Any], now: datetime) -> dict[str, Any]:
        sun = self.hass.states.get("sun.sun")
        azimuth = float(sun.attributes.get("azimuth", 0)) if sun else 0.0
        elevation = float(sun.attributes.get("elevation", -90)) if sun else -90.0
        weather, wind, temp = self._weather()
        night = is_night(rule, dt_util.as_local(now).time()) or self._binary(rule["night"]) is True

        if not rule["storm"] or (run["storm"] and wind is not None and wind < rule["storm"] - STORM_CALM):
            run["storm"] = False
        elif wind is not None and wind >= rule["storm"]:
            run["storm"] = True

        window = self._binary(rule["window"])
        open_ = self._switch(cover, run, "window", window, window is False, CONTACT, CONTACT, now) if rule["window"] else False

        shines = sun_on_window(rule, azimuth, elevation)
        fair = weather is None or weather.state in FAIR
        if not rule["sun"] or not shines:
            run["sun"] = False
        elif run["sun"]:                       # Ende: zu kuehl oder laenger schlechtes Wetter
            bad = not fair and _seconds(now, weather.last_changed) > BAD_WEATHER
            run["sun"] = not (bad or (temp is not None and temp <= rule["temp_off"]))
        else:
            run["sun"] = fair and temp is not None and temp >= rule["temp_on"]

        after = rule["use_after"] * 60
        people, running = [], []
        for entity in rule["presence"]:
            on = self._binary(entity)
            if self._switch(cover, run, entity, on, on is False, PRESENCE_ON, after, now):
                people.append(entity)
        for device in rule["devices"]:
            watt = self._number(device["e"])
            if self._switch(cover, run, device["e"], watt is not None and watt > device["on"],
                            watt is not None and watt < device["off"], DEVICE_ON, after, now):
                running.append(device["e"])
        use = bool(people or running)
        if (rule["use_day"] and elevation <= 0) or (rule["use_sun"] and not (shines and fair)):
            use = False
        return {
            "night": night, "window": open_, "storm": run["storm"], "use": use,
            "by": running + people, "running": bool(running),
            "sun_pos": sun_position(rule, azimuth, elevation) if run["sun"] else None,
        }

    def _number(self, entity: str) -> float | None:
        state = self.hass.states.get(entity)
        try:
            value = float(state.state) if state else None
        except ValueError:
            return None
        if value is not None and state.attributes.get("unit_of_measurement") == "kW":
            value *= 1000
        return value

    @staticmethod
    def _goal(rule: dict[str, Any], fact: dict[str, Any], held: int | None,
              current: int, old: str | None) -> tuple[str, int]:
        """Wichtigster Grund und Zielstellung (0 = zu, 100 = offen)."""
        if fact["storm"] and not fact["window"]:
            return "sturm", 0
        if fact["night"]:
            if fact["window"]:                 # nachts nur einen Spalt
                if old == "nacht":             # steht er schon weiter offen, bleibt er so
                    return "fenster_nacht", max(rule["vent"], current if held is None else held)
                return "fenster_nacht", rule["vent"]
            return "nacht", 0
        if fact["window"]:
            return "fenster", 100
        if fact["use"]:
            return "nutzung", min(rule["use_pos"], 100 if fact["sun_pos"] is None else fact["sun_pos"])
        if fact["sun_pos"] is not None:
            return "sonne", fact["sun_pos"]
        return "tag", 100

    @callback
    def _evaluate(self, cover: str, rule: dict[str, Any]) -> None:
        if self.hass.data[DOMAIN]["smoke"].holds(cover):
            return                             # ein Probealarm bewegt ihn gerade und stellt ihn zurueck
        now = dt_util.utcnow()
        state = self.hass.states.get(cover)
        current = state.attributes.get("current_position") if state else None
        if state is None or state.state in DEAD or current is None:
            return                             # nicht erreichbar: spaeter nachholen, nichts verwerfen
        current = int(current)
        moving = state.state in ("opening", "closing")
        fresh = cover not in self._run
        if fresh and moving:
            self._wake(cover, "start", SETTLE)
            return                             # faehrt beim Einschalten noch: erst danach beginnen
        run = self._run.setdefault(cover, {
            "reason": None, "goal": None, "target": current, "held": None, "night": None,
            "storm": False, "sun": False, "lights": False, "src": {}, "cmd": None, "from": None, "tries": 0,
        })
        before = repr(run)

        # 1. Letzte eigene Fahrt abschliessen, danach fremde Bewegungen als Handbedienung werten
        if run["cmd"]:
            sent = dt_util.parse_datetime(run["cmd"])
            if abs(current - run["target"]) <= TOLERANCE and not moving:
                run["cmd"], run["tries"] = None, 0
            elif _seconds(now, sent) > TRAVEL:
                if abs(current - run["from"]) <= 1 and run["tries"] < 2:   # gar nicht losgefahren
                    run["tries"] += 1
                    self._drive(cover, run, run["target"], current, now)
                else:
                    run["cmd"], run["tries"] = None, 0
        if not run["cmd"] and not moving and _seconds(now, state.last_updated) >= SETTLE:
            if abs(current - run["target"]) > TOLERANCE:
                run["held"] = run["target"] = current
        elif not run["cmd"]:
            self._wake(cover, "settle", SETTLE)

        # 2. Lage feststellen
        fact = self._facts(cover, rule, run, now)
        old = run["reason"]
        if run["night"] is not None and fact["night"] != run["night"]:
            run["held"] = None                 # Tag/Nacht-Wechsel beendet die Handbedienung
        if fact["storm"] and old != "sturm" and not fact["window"]:
            run["held"] = None
        reason, goal = self._goal(rule, fact, run["held"], current, old)
        if old in ("fenster", "fenster_nacht") and reason not in ("fenster", "fenster_nacht", "sturm"):
            if not rule["back"]:               # nach dem Schliessen stehen lassen
                run["held"] = current
            elif reason == "nacht":
                run["held"] = None

        # 3. Licht beim laufenden Geraet
        self._lights(cover, rule, run, fact["running"], fresh)

        # 4. Fahren
        window = reason in ("fenster", "fenster_nacht")
        if reason == "fenster_nacht" and old == reason:
            goal = run["goal"]                 # der Spalt wird beim Oeffnen einmal festgelegt
        if window and moving and not run["cmd"] and old != reason:
            self._wake(cover, "settle", SETTLE)    # jemand faehrt gerade selbst: nicht dazwischenfunken
        else:
            changed = reason != old or run["goal"] is None or abs(goal - run["goal"]) >= TOLERANCE
            if fresh:
                run.update(reason=reason, goal=goal)       # neue Regel bewegt nicht sofort etwas
            elif changed:
                run.update(reason=reason, goal=goal)
                want = goal if window or run["held"] is None else run["held"]
                if reason == "nutzung" and run["held"] is None and old == "tag" and not run["cmd"]:
                    want = min(goal, current)          # nur absenken, nie weiter oeffnen
                if abs(want - (run["target"] if run["cmd"] else current)) > 2:
                    run["tries"] = 0
                    self._drive(cover, run, want, current, now)
                elif not run["cmd"]:
                    run["target"] = current
            run["night"] = fact["night"]
        run["by"] = fact["by"]
        if repr(run) != before:
            self._store.async_delay_save(lambda: self._run, 5)

    @callback
    def _drive(self, cover: str, run: dict[str, Any], position: int, current: int, now: datetime) -> None:
        run.update(target=position, cmd=now.isoformat())
        run["from"] = current
        self._call("cover", "set_cover_position", {"entity_id": cover, "position": position})
        self._wake(cover, "travel", TRAVEL + 1)

    @callback
    def _call(self, domain: str, service: str, data: dict[str, Any]) -> None:
        async def run() -> None:
            try:
                await self.hass.services.async_call(domain, service, data, blocking=True)
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("%s.%s failed for %s: %s", domain, service, data.get("entity_id", ""), err)

        self.hass.async_create_task(run(), f"{DOMAIN} {service}")

    # ---- Licht ----------------------------------------------------------------
    def _room_lights(self, cover: str) -> list[str]:
        """Einzelne Lampen im Raum des Rollladens (Gruppen wuerden doppelt schalten)."""
        reg, devices = er.async_get(self.hass), dr.async_get(self.hass)

        def area(entry: er.RegistryEntry | None) -> str | None:
            if entry is None:
                return None
            device = devices.async_get(entry.device_id) if entry.device_id else None
            return entry.area_id or (device.area_id if device else None)

        if not (room := area(reg.async_get(cover))):
            return []
        lights = [s for s in self.hass.states.async_all("light") if area(reg.async_get(s.entity_id)) == room]
        single = [s for s in lights if not s.attributes.get("entity_id") and not s.attributes.get("is_hue_group")]
        return [s.entity_id for s in single or lights]

    @callback
    def _lights(self, cover: str, rule: dict[str, Any], run: dict[str, Any], running: bool, fresh: bool) -> None:
        """Lichtszene, solange ein Geraet laeuft. Danach Licht wie vorher."""
        was = run.get("running")
        run["running"] = running
        if fresh or was is None or was == running:
            return
        lights, memory = self._room_lights(cover), f"home_panel_{cover.split('.')[1]}"
        if running and rule["scene"]:
            run["lights"] = bool(lights)

            async def switch() -> None:
                try:
                    if lights:
                        await self.hass.services.async_call(
                            "scene", "create", {"scene_id": memory, "snapshot_entities": lights}, blocking=True)
                    await self.hass.services.async_call("scene", "turn_on", {"entity_id": rule["scene"]}, blocking=True)
                except Exception as err:  # noqa: BLE001
                    _LOGGER.warning("Could not activate the light scene %s: %s", rule["scene"], err)

            self.hass.async_create_task(switch(), f"{DOMAIN} scene")
        elif not running and run["lights"]:
            run["lights"] = False
            # Alles aus (z. B. Schlafmodus): nichts wieder einschalten. Nach einem HA-Neustart
            # ist das gemerkte Licht weg, dann bleibt es, wie es ist.
            if any(self.hass.states.is_state(i, STATE_ON) for i in lights) and self.hass.states.get(f"scene.{memory}"):
                self._call("scene", "turn_on", {"entity_id": f"scene.{memory}"})

    # ---- Bedienung und Anzeige ------------------------------------------------
    @callback
    def async_resume(self, cover: str) -> bool:
        """Handbedienung beenden und die Regel sofort anwenden."""
        run = self._run.get(cover)
        if run is None:
            return False
        run.update(held=None, reason=None, goal=None)
        self._tick()
        return True

    @callback
    def describe(self) -> dict[str, Any]:
        """Stand fuer die Oberflaeche, dazu andere Automationen fuer denselben Rollladen."""
        covers = self.hass.states.async_entity_ids("cover")
        return {
            cover: {
                **self._public.get(cover, {}),
                "automations": sorted(automations_with_entity(self.hass, cover)),
            }
            for cover in covers
        }

    @callback
    def _publish(self) -> None:
        public = {
            c: {"reason": r["reason"], "goal": r["goal"], "held": r["held"], "by": r.get("by", [])}
            for c, r in self._run.items()
        }
        if public != self._public:
            self._public = public
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")
