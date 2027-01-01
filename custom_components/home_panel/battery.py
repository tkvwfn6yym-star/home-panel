"""Akku nach Prognose: Abgabeleistung der Anker Solarbank drosseln, wenn wenig Sonne kommt.

Entscheidung:
  Prognose mindestens so hoch wie der Durchschnittsverbrauch  -> volle Leistung
  sonst, feste Abgabe ("fix"):
    Ladestand ab "high" Prozent                               -> volle Leistung, bis "low" erreicht ist
    sonst                                                     -> gedrosselt auf "limit" Watt
  sonst, dynamische Abgabe ("dyn"):
    Ladestand hoechstens "min" Prozent                        -> nur "least" Watt, auch bei guter Prognose
    Speicher ueber "min" plus Sonne der naechsten 24 Stunden  -> gleichmaessig auf 24 Stunden verteilt,
                                                                 volle Leistung, wenn es fuer den Tag reicht
Tagsueber zaehlt die Prognose von heute, nach Sonnenuntergang die von morgen.

Umsetzung ueber die offizielle Anker-Integration (Domain anker_solix_official):
  Volle Leistung = Modus "self_consumption", die Solarbank regelt selbst nach Verbrauch.
  Gedrosselt     = Modus "third_party_control" mit fester Leistung am Netzanschluss. Sie folgt dem
                   Verbrauch nach unten, damit nichts ins Netz geht. Solarstrom darueber laedt den Akku.
Aus dem Netz wird nie geladen. Faellt Home Assistant aus, behaelt die Solarbank laut Anker den
letzten Wert. Stellt jemand den Modus von Hand um, pausiert die
Regel bis zum naechsten Tag.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.helpers.sun import get_astral_event_date
from homeassistant.util import dt as dt_util

from .const import BATTERY_DEFAULTS, DOMAIN, SIGNAL_CONFIG, STORAGE_VERSION
from .texte import tr

_LOGGER = logging.getLogger(__name__)

PLATFORM = "anker_solix_official"
OWN, REMOTE = "self_consumption", "third_party_control"
# Werte der Solarbank, erkannt am Uebersetzungsschluessel der Anker-Integration
NEEDED = ("operating_mode", "battery_power_direction", "battery_power_setpoint", "battery_soc")
KEYS = (*NEEDED, "load_power", "grid_export_power", "rated_energy")
TICK = timedelta(seconds=30)
GRACE = 120                           # nach einem HA-Start erst alle Geraete ankommen lassen (s)
SETTLE = 8                            # so lange braucht die Solarbank nach einem Moduswechsel (s)
STEP = 20                             # kleinere Abweichungen nicht nachregeln (W)
FORECAST_AGE = timedelta(minutes=15)  # Prognose und Durchschnitt so oft neu lesen
AVERAGE_AGE = timedelta(hours=6)


def statistic_ids(prefs: dict[str, Any] | None) -> tuple[set[str], set[str]]:
    """Zaehler aus dem Energie-Dashboard: was den Verbrauch erhoeht und was abzuziehen ist."""
    plus: set[str | None] = set()
    minus: set[str | None] = set()
    for src in (prefs or {}).get("energy_sources", []):
        if src["type"] == "grid":          # neuer Aufbau flach, aelterer mit flow_from und flow_to
            plus |= {f.get("stat_energy_from") for f in src.get("flow_from") or [src]}
            minus |= {f.get("stat_energy_to") for f in src.get("flow_to") or [src]}
        elif src["type"] == "solar":
            plus.add(src.get("stat_energy_from"))
        elif src["type"] == "battery":
            plus.add(src.get("stat_energy_from"))
            minus.add(src.get("stat_energy_to"))
    return {i for i in plus if i}, {i for i in minus if i}


class BatteryManager:
    """Stellt die Solarbank nach Prognose, Durchschnittsverbrauch und Ladestand ein."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.battery")
        # sent = zuletzt gewuenschter Modus, seen = er war schon einmal bestaetigt,
        # free = ueber "high", darf bis "low" entladen, pause = Tag, an dem jemand von Hand umgestellt hat
        self._run: dict[str, Any] = {}
        self._show: dict[str, Any] = {}    # Anzeige in den Einstellungen
        self._forecast: tuple[datetime, list[tuple[datetime, float]]] | None = None
        self._average: tuple[datetime, int, float | None, int] | None = None
        self._ready = False
        self._busy = False
        self._again: CALLBACK_TYPE | None = None
        self._miss = 0
        self._entry: ConfigEntry | None = None

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        self._entry = entry
        self._run = await self._store.async_load() or {}
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._kick))
        entry.async_on_unload(async_track_time_interval(self.hass, self._kick, TICK))
        entry.async_on_unload(self._stop)
        if self.hass.is_running:
            self._begin()
            return

        @callback
        def started(_event: Event) -> None:
            cancel.append(async_call_later(self.hass, GRACE, self._begin))

        cancel = [self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, started)]
        entry.async_on_unload(lambda: cancel[-1]())

    @callback
    def _begin(self, _now: datetime | None = None) -> None:
        self._ready = True
        self._kick()

    async def _stop(self) -> None:
        """Integration entladen: Solarbank wieder selbst regeln lassen. Bei einem HA-Neustart nicht."""
        self._ready = False
        if self._again:
            self._again()
            self._again = None
        if not self.hass.is_stopping:
            await self._release(self.entities())

    async def async_remove(self) -> None:
        self._run, self._show = {}, {}
        await self._store.async_remove()

    # ---- Bedienung und Anzeige --------------------------------------------------
    @callback
    def rule(self) -> dict[str, Any]:
        return {**BATTERY_DEFAULTS, **self.hass.data[DOMAIN]["config"].get("battery", {})}

    @callback
    def async_resume(self) -> None:
        """Pause nach einer Umstellung von Hand beenden."""
        for key in ("pause", "sent", "seen"):
            self._run.pop(key, None)
        self._save()
        self._kick()

    @callback
    def describe(self) -> dict[str, Any]:
        return {"found": bool(self.entities()), **self._show}

    @callback
    def entities(self) -> dict[str, str]:
        """Die erste Solarbank der Anker-Integration, die sich steuern laesst."""
        found: dict[str, dict[str, str]] = {}
        for e in er.async_get(self.hass).entities.values():
            if e.platform == PLATFORM and e.device_id and not e.disabled_by and e.translation_key in KEYS:
                found.setdefault(e.device_id, {})[e.translation_key] = e.entity_id
        return next((v for v in found.values() if all(k in v for k in NEEDED)), {})

    # ---- Ablauf ---------------------------------------------------------------
    @callback
    def _kick(self, _now: datetime | None = None) -> None:
        if self._ready and not self._busy and self._entry and (self.rule()["mode"] != "off" or self._run.get("sent") or self._show):
            self._busy = True
            self._entry.async_create_background_task(self.hass, self._work(), f"{DOMAIN} battery")

    async def _work(self) -> None:
        try:
            await self._check()
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("Akku-Regel nicht ausgeführt: %s", err)
            self._note(error=str(err) or type(err).__name__)
        finally:
            self._busy = False

    async def _check(self) -> None:
        rule, ids = self.rule(), self.entities()
        if rule["mode"] != "on":           # ausgeschaltet oder nur anzeigen: Solarbank freigeben
            await self._release(ids)
            if rule["mode"] == "off":
                if self._show:
                    self._show = {}
                    async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")
                return
        if not ids:
            self._note(want=None, reason="device", error=None)
            return
        soc, mode = self._number(ids["battery_soc"]), self._state(ids["operating_mode"])
        if soc is None or mode is None:
            self._note(want=None, reason="offline", error=None)
            return
        shown = await self._decide(rule, soc)
        want = shown["want"]
        if rule["mode"] == "watch" or want is None:
            self._note(**shown, power=None, paused=False, error=None)
            return
        if self._by_hand(mode):
            self._note(**shown, power=None, paused=True, error=None)
            return
        power, error = await self._apply(ids, want, mode, shown["limit"])
        self._note(**shown, power=power, paused=False, error=error)

    async def _decide(self, rule: dict[str, Any], soc: float) -> dict[str, Any]:
        """Volle Leistung oder drosseln, auf wie viel Watt und warum. want = None: nichts tun."""
        now = dt_util.now()
        sunset = get_astral_event_date(self.hass, "sunset", now.date())
        late = sunset is not None and dt_util.utcnow() >= sunset
        date = now.date() + timedelta(days=1 if late else 0)
        sun = await self.read_forecast()
        day = [kwh for when, kwh in sun if dt_util.as_local(when).date() == date]
        forecast = round(sum(day), 2) if day else None
        need, days = (rule["use"], 0) if rule["use"] else await self.read_average(rule["days"])
        out = {"day": "morgen" if late else "heute", "forecast": forecast, "need": need, "days": days,
               "limit": rule["limit"], "store": None, "sun": None}
        free = bool(self._run.get("free"))      # Merker, damit es an den Grenzen nicht staendig wechselt
        if forecast is None or need is None:
            return {**out, "want": self._show.get("want"), "limit": self._show.get("limit") or rule["limit"],
                    "reason": "forecast" if forecast is None else "average"}
        if rule["style"] == "dyn":
            # Verfuegbar in den naechsten 24 Stunden: Speicher ueber dem Mindestladestand und Sonne
            capacity = await self.capacity()
            if capacity is None:
                return {**out, "want": self._show.get("want"), "limit": self._show.get("limit") or rule["least"], "reason": "capacity"}
            store = max(0.0, soc - rule["min"]) / 100 * capacity
            end = now + timedelta(hours=24)
            rays = sum(kwh for when, kwh in sun if now <= when < end)
            have = store + rays
            out |= {"store": round(store, 1), "sun": round(rays, 1)}
            free = soc > rule["min"] and have >= need * (0.9 if free else 1)
            reason = "min" if soc <= rule["min"] else "enough" if free else "share"
            share = 0 if reason == "min" else int(have * 1000 / 24 // 10 * 10)
            out["limit"] = max(rule["least"], share)
        else:
            free = soc >= rule["high"] or (free and soc > rule["low"])
            reason = "high" if free else "low" if soc <= rule["low"] else "fill"
        if free != bool(self._run.get("free")):
            self._run["free"] = free
            self._save()
        if forecast >= need and reason != "min":
            return {**out, "want": "full", "reason": "sun"}
        return {**out, "want": "full" if free else "save", "reason": reason}

    # ---- Prognose und Durchschnitt ----------------------------------------------
    async def capacity(self) -> float | None:
        """Kapazitaet in kWh: aus dem Energie-Dashboard, sonst vom Geraet."""
        from homeassistant.components.energy.data import async_get_manager

        prefs = (await async_get_manager(self.hass)).data or {}
        total = sum(s.get("capacity") or 0 for s in prefs.get("energy_sources", []) if s["type"] == "battery")
        ids = self.entities()
        return total or (self._number(ids["rated_energy"]) if "rated_energy" in ids else None) or None

    async def read_forecast(self) -> list[tuple[datetime, float]]:
        """Solarprognose des Energie-Dashboards: Beginn und kWh je Abschnitt."""
        if self._forecast and dt_util.utcnow() - self._forecast[0] < FORECAST_AGE:
            return self._forecast[1]
        from homeassistant.components.energy.data import async_get_manager
        from homeassistant.components.energy.websocket_api import async_get_energy_platforms

        prefs = (await async_get_manager(self.hass)).data or {}
        entries = {i for s in prefs.get("energy_sources", []) for i in s.get("config_entry_solar_forecast") or []}
        platforms = await async_get_energy_platforms(self.hass) if entries else {}
        total: list[tuple[datetime, float]] = []
        for entry_id in entries:
            entry = self.hass.config_entries.async_get_entry(entry_id)
            if entry is None or entry.domain not in platforms:
                continue
            for stamp, wh in ((await platforms[entry.domain](self.hass, entry_id)) or {}).get("wh_hours", {}).items():
                if when := dt_util.parse_datetime(stamp):
                    total.append((when, wh / 1000))
        if total:                          # voruebergehend leer: beim naechsten Mal gleich wieder versuchen
            self._forecast = (dt_util.utcnow(), total)
        return total

    async def read_average(self, days: int) -> tuple[float | None, int]:
        """Durchschnittlicher Tagesverbrauch der letzten vollen Tage, dazu die Zahl der Tage mit Werten."""
        if (a := self._average) and a[1] == days and dt_util.utcnow() - a[0] < AVERAGE_AGE and dt_util.as_local(a[0]).date() == dt_util.now().date():
            return a[2], a[3]
        from homeassistant.components.energy.data import async_get_manager
        from homeassistant.components.recorder import get_instance
        from homeassistant.components.recorder.statistics import statistics_during_period

        plus, minus = statistic_ids((await async_get_manager(self.hass)).data)
        if not plus:
            return None, 0
        end = dt_util.start_of_local_day()
        start = dt_util.start_of_local_day(end.date() - timedelta(days=days))
        rows = await get_instance(self.hass).async_add_executor_job(
            statistics_during_period, self.hass, start, end, plus | minus, "day", {"energy": "kWh"}, {"change"}
        )
        total: dict[float, float] = {}
        for stat, points in rows.items():
            for p in points:
                if not start.timestamp() <= p["start"] < end.timestamp():
                    continue               # HA liefert den angefangenen Tag mit
                # ein Minus entsteht nur, wenn ein Zaehler neu beginnt
                total[p["start"]] = total.get(p["start"], 0) + max(0, p["change"] or 0) * (1 if stat in plus else -1)
        used = [v for v in total.values() if v > 0.1]
        mean = round(sum(used) / len(used), 2) if used else None
        if mean is not None:
            self._average = (dt_util.utcnow(), days, mean, len(used))
        return mean, len(used)

    # ---- Solarbank ------------------------------------------------------------
    @callback
    def _by_hand(self, mode: str) -> bool:
        """Hat jemand den Modus seit unserer letzten Vorgabe umgestellt? Dann bis morgen nichts tun."""
        today = dt_util.now().date().isoformat()
        if self._run.get("pause") == today:
            return True
        if self._run.pop("pause", None):   # neuer Tag: wieder uebernehmen
            self._run.pop("sent", None)
            self._run.pop("seen", None)
            self._save()
        sent = self._run.get("sent")
        if sent and mode == sent and not self._run.get("seen"):
            self._run["seen"] = True
            self._save()
        elif sent and mode != sent and self._run.get("seen"):
            self._run["pause"] = today
            self._save()
            return True
        return False

    async def _apply(self, ids: dict[str, str], want: str, mode: str, limit: int) -> tuple[int | None, str | None]:
        target = OWN if want == "full" else REMOTE
        if self._run.get("sent") != target:
            self._run.update(sent=target, seen=mode == target)
            self._save()
            self._miss = 0
        if mode != target:
            self._miss += 1
            await self._select(ids["operating_mode"], target)
            self._soon()
            return None, tr("Die Solarbank übernimmt den Modus nicht") if self._miss > 5 else None
        if want == "full":
            self._miss = 0
            return None, None
        return await self._power(ids, limit)

    async def _power(self, ids: dict[str, str], limit: int) -> tuple[int | None, str | None]:
        number, choice = ids["battery_power_setpoint"], ids["battery_power_direction"]
        now, flow = self._number(number), self._state(choice)
        if now is None or flow is None:    # erscheint erst kurz nach dem Moduswechsel
            self._miss += 1
            self._soon()
            return None, tr("Die Leistungssteuerung der Solarbank ist nicht verfügbar") if self._miss > 5 else None
        load = self._number(ids["load_power"]) if "load_power" in ids else None
        export = self._number(ids["grid_export_power"]) if "grid_export_power" in ids else None
        target = limit if load is None else min(limit, max(0, int(load // 10 * 10)))
        if export and export >= STEP and flow == "discharge":      # es geht schon etwas ins Netz: sofort weniger
            target = min(target, max(0, int((now - export) // 10 * 10)))
        # 0 W zeigt die Anker-Integration immer als "charge" an, das ist in Ordnung
        good = flow == "discharge" or (now == 0 and target == 0)
        close = abs(target - now) < STEP and now <= limit and bool(now) == bool(target)
        if good and close:
            self._miss = 0
            return int(now), None
        # Die Anker-Integration gibt dem Wert das Vorzeichen der Richtung. Steht dort noch ein Ladewert,
        # erst die Leistung klein stellen und dann die Richtung, sonst wuerde der alte Wert kurz abgegeben.
        if flow != "discharge" and not now:
            await self._select(choice, "discharge")
            flow = "discharge"
        await self._set(number, target)
        if flow != "discharge" and target:
            await self._select(choice, "discharge")
        self._miss += not good
        return target, tr("Die Solarbank übernimmt die Leistung nicht") if self._miss > 5 else None

    async def _release(self, ids: dict[str, str]) -> None:
        """Haben wir die Solarbank uebernommen, regelt sie danach wieder selbst."""
        sent = self._run.get("sent")
        if not sent:
            return
        mode = self._state(ids["operating_mode"]) if ids else None
        if sent == REMOTE and mode is None:
            return                         # nicht erreichbar: beim naechsten Mal
        if sent == REMOTE and mode == REMOTE:
            await self._select(ids["operating_mode"], OWN)
        self._run = {}
        self._save()

    async def _select(self, entity: str, option: str) -> None:
        await self.hass.services.async_call("select", "select_option", {"entity_id": entity, "option": option}, blocking=True)

    async def _set(self, entity: str, value: int) -> None:
        await self.hass.services.async_call("number", "set_value", {"entity_id": entity, "value": value}, blocking=True)

    # ---- Helfer ---------------------------------------------------------------
    @callback
    def _soon(self) -> None:
        if self._again:
            self._again()

        @callback
        def fire(_now: datetime) -> None:
            self._again = None
            self._kick()

        self._again = async_call_later(self.hass, SETTLE, fire)

    def _state(self, entity: str) -> str | None:
        state = self.hass.states.get(entity)
        return None if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN) else state.state

    def _number(self, entity: str) -> float | None:
        try:
            return float(self._state(entity))
        except (TypeError, ValueError):
            return None

    @callback
    def _save(self) -> None:
        self._store.async_delay_save(lambda: self._run, 1)

    @callback
    def _note(self, **part: Any) -> None:
        new = {**self._show, **part}
        if new != self._show:
            self._show = new
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")
