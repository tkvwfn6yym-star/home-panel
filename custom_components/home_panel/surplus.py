"""PV-Prognose der naechsten Tage und PV-Ueberschuss.

Ueberschuss heisst: Es ist Solarstrom uebrig, den niemand braucht. Weil die Anlage nicht einspeist,
regelt sie bei vollem Akku ab. Die gemessene Leistung zeigt das nicht, deshalb zaehlt die Prognose.
Der Hinweis erscheint, wenn alles zutrifft:
  Speicher mindestens "soc" Prozent
  Solarprognose der laufenden Stunde mindestens "power" Watt
  restliche Prognose von heute mindestens "share" Prozent eines Tagesverbrauchs
  keiner der gewaehlten Grossverbraucher laeuft (mehr als RUNNING Watt, danach 30 Minuten Nachlauf)
Er kommt erst, wenn das WAIT lang gilt, und bleibt mit etwas gelockerten Grenzen stehen, damit er
an der Grenze nicht staendig wechselt. Ein nicht erreichbarer Verbraucher gilt als aus.
Geschaltet wird hier nichts. Prognose und Durchschnitt liest battery.py aus dem Energie-Dashboard.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIGNAL_CONFIG, STORAGE_VERSION, SURPLUS_DEFAULTS
from .texte import tr

_LOGGER = logging.getLogger(__name__)

TICK = timedelta(seconds=60)
GRACE = 120                          # nach einem HA-Start erst alle Geraete ankommen lassen (s)
WAIT = timedelta(minutes=5)          # so lange muss alles zutreffen, bevor der Hinweis kommt
RUNNING = 50                         # ab so viel Watt gilt ein Grossverbraucher als laufend
AFTER = timedelta(minutes=30)        # Programmpausen ueberbruecken
DAYS = 7                             # so viele Tage zeigt die Prognose hoechstens
SCALE = {"kW": 1000, "MW": 1_000_000, "mW": 0.001}

Forecast = list[tuple[datetime, float]]


def by_day(sun: Forecast, today: date) -> list[list[Any]]:
    """Prognose je Tag ab heute: [Datum, kWh]. Ein angebrochener letzter Tag faellt weg."""
    total: dict[date, float] = {}
    last: dict[date, int] = {}
    for when, kwh in sun:
        local = dt_util.as_local(when)
        day = local.date()
        if day < today:
            continue
        total[day] = total.get(day, 0) + kwh
        if kwh > 0:
            last[day] = max(last.get(day, 0), local.hour)
    days = sorted(total)
    if len(days) > 1 and last.get(days[-1], 0) < last.get(days[-2], 0) - 2:
        days.pop()                   # die Daten enden mitten am Tag
    return [[d.isoformat(), round(total[d], 1)] for d in days[:DAYS]]


def rest_of_day(sun: Forecast, now: datetime) -> tuple[float, int]:
    """Was heute noch kommt (kWh) und die mittlere Leistung der laufenden Stunde (W)."""
    hour = now.replace(minute=0, second=0, microsecond=0)
    current = later = 0.0
    for when, kwh in sun:
        local = dt_util.as_local(when)
        if local.date() != now.date():
            continue
        if local.hour == hour.hour:
            current += kwh
        elif local > now:
            later += kwh
    left = 1 - (now - hour).total_seconds() / 3600
    return later + current * left, round(current * 1000)


class SurplusManager:
    """Prueft jede Minute, ob gerade Solarstrom uebrig ist."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.surplus")
        self._told: str | None = None        # Tag der letzten Meldung aufs Handy
        self._show: dict[str, Any] = {}
        self._good: datetime | None = None   # seit wann alles zutrifft
        self._since: datetime | None = None  # seit wann der Hinweis steht
        self._ran: dict[str, datetime] = {}  # Grossverbraucher: zuletzt laufend gesehen
        self._ready = False
        self._busy = False
        self._entry: ConfigEntry | None = None

    # ---- Start und Ende -------------------------------------------------------
    async def async_setup(self, entry: ConfigEntry) -> None:
        self._entry = entry
        self._told = (await self._store.async_load() or {}).get("told")
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._kick))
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
        self._ready = True
        self._kick()

    @callback
    def _stop(self) -> None:
        self._ready = False

    async def async_remove(self) -> None:
        self._told, self._show = None, {}
        await self._store.async_remove()

    # ---- Anzeige ----------------------------------------------------------------
    @callback
    def rule(self) -> dict[str, Any]:
        return {**SURPLUS_DEFAULTS, **self.hass.data[DOMAIN]["config"].get("surplus", {})}

    @callback
    def describe(self) -> dict[str, Any]:
        return self._show

    # ---- Ablauf -----------------------------------------------------------------
    @callback
    def _kick(self, _now: datetime | None = None) -> None:
        if self._ready and not self._busy and self._entry:
            self._busy = True
            self._entry.async_create_background_task(self.hass, self._work(), f"{DOMAIN} surplus")

    async def _work(self) -> None:
        try:
            show = await self._check()
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("PV-Überschuss nicht berechnet: %s", err)
            show = {}
            self._good = self._since = None
        finally:
            self._busy = False
        if show != self._show:
            self._show = show
            async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

    async def _check(self) -> dict[str, Any]:
        from homeassistant.components.energy.data import async_get_manager

        battery = self.hass.data[DOMAIN]["battery"]
        now = dt_util.now()
        sun = await battery.read_forecast()
        if not sun:
            self._good = self._since = None
            return {"days": []}
        own = battery.rule()
        try:
            need = own["use"] or (await battery.read_average(own["days"]))[0]
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("Durchschnittsverbrauch nicht verfügbar: %s", err)
            need = None               # die Prognose bleibt trotzdem sichtbar
        left, power = rest_of_day(sun, now)
        show: dict[str, Any] = {"days": by_day(sun, now.date()), "left": round(left, 1), "need": need}
        rule = self.rule()
        if not rule["on"]:
            self._good = self._since = None
            return show

        prefs = (await async_get_manager(self.hass)).data or {}
        running = self._running(rule["devices"], prefs, now)
        soft = self._since is not None       # steht der Hinweis schon, gelten gelockerte Grenzen
        has_store, soc = self._soc(prefs)
        want = need * rule["share"] / 100 if need else None
        checks = {
            "soc": None if not has_store else soc is not None and soc >= rule["soc"] - (3 if soft else 0),
            "power": power >= rule["power"] * (0.8 if soft else 1),
            "left": want is not None and left >= want * (0.8 if soft else 1),
            "free": not running,
        }
        if all(ok is not False for ok in checks.values()):
            self._good = self._good or now
            if self._since is None and now - self._good >= WAIT:
                self._since = now
                await self._tell(rule, now)
        else:
            self._good = self._since = None
        return {
            **show, "checks": checks, "soc": None if soc is None else round(soc), "power": power,
            "want": None if want is None else round(want, 1), "running": running,
            "names": [self._name(e, prefs) for e in rule["devices"]],
            "on": self._since is not None, "soon": self._good is not None and self._since is None,
            "since": self._since.isoformat() if self._since else None,
        }

    @callback
    def _running(self, devices: list[str], prefs: dict[str, Any], now: datetime) -> list[str]:
        """Namen der Grossverbraucher, die laufen oder gerade erst fertig sind."""
        self._ran = {e: t for e, t in self._ran.items() if e in devices}
        for entity in devices:
            if (self._number(entity) or 0) > RUNNING:
                self._ran[entity] = now
        return [self._name(e, prefs) for e in devices if e in self._ran and now - self._ran[e] < AFTER]

    def _soc(self, prefs: dict[str, Any]) -> tuple[bool, float | None]:
        """Gibt es einen Speicher, und wie voll ist er? Mehrere zaehlen nach Kapazitaet."""
        stores = [s for s in prefs.get("energy_sources", []) if s["type"] == "battery"]
        values = [(v, s.get("capacity") or 1) for s in stores if s.get("stat_soc") and (v := self._number(s["stat_soc"])) is not None]
        return bool(stores), sum(v * c for v, c in values) / sum(c for _, c in values) if values else None

    def _name(self, entity: str, prefs: dict[str, Any]) -> str:
        """Name aus dem Energie-Dashboard, sonst der des Sensors."""
        for device in prefs.get("device_consumption", []):
            if device.get("stat_rate") == entity and device.get("name"):
                return device["name"]
        state = self.hass.states.get(entity)
        return state.name if state else entity

    async def _tell(self, rule: dict[str, Any], now: datetime) -> None:
        """Hoechstens eine Meldung am Tag, leise."""
        today = now.date().isoformat()
        phones = [p for p in rule["phones"] if self.hass.services.has_service("notify", p)]
        if not phones or self._told == today:
            return
        self._told = today
        await self._store.async_save({"told": today})
        from homeassistant.components.energy.data import async_get_manager

        prefs = (await async_get_manager(self.hass)).data or {}
        names = [self._name(e, prefs) for e in rule["devices"]]
        text = tr("Guter Zeitpunkt für: {0}.", ', '.join(names)) if names else tr("Guter Zeitpunkt für große Verbraucher.")
        for phone in phones:
            try:
                await self.hass.services.async_call("notify", phone, {
                    "title": tr("Solarstrom übrig"), "message": text,
                    "data": {"tag": f"{DOMAIN}_surplus", "url": "/home-panel-mobil", "clickAction": "/home-panel-mobil"},
                }, blocking=True)
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("Meldung an %s fehlgeschlagen: %s", phone, err)

    def _number(self, entity: str) -> float | None:
        state = self.hass.states.get(entity)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return None
        try:
            return float(state.state) * SCALE.get(state.attributes.get("unit_of_measurement"), 1)
        except ValueError:
            return None
