"""Automationen: Reinigungsplan mit Wochentagen und Uhrzeit.

Gestartet wird ueber die vorhandene Raumreinigung (cleaning.py). Ist der Roboter gerade
beschaeftigt oder jemand zu Hause, wird bis zu drei Stunden gewartet. Klappt es nicht, gibt
es eine Meldung in Home Assistant. Jeder Plan laeuft hoechstens einmal je Termin.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.components.automation import automations_with_entity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Context, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, PLAN_DEFAULTS, SIGNAL_CONFIG, STORAGE_VERSION
from .texte import tr

_LOGGER = logging.getLogger(__name__)

TICK = timedelta(seconds=30)
GRACE = 120                           # nach einem HA-Start erst alle Geraete ankommen lassen
WINDOW = timedelta(hours=3)           # so lange nach der Uhrzeit wird es noch versucht
HOME_OR_LOST = ("home", STATE_UNAVAILABLE, STATE_UNKNOWN)   # unbekannt gilt nicht als weg


def last_slot(plan: dict[str, Any], now: datetime) -> datetime:
    """Letzter Zeitpunkt mit dieser Uhrzeit, heute oder gestern."""
    hour, minute = (int(x) for x in plan["time"].split(":"))
    slot = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    return slot if slot <= now else slot - timedelta(days=1)


class PlanManager:
    """Startet geplante Reinigungen."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.plans")
        # Je Plan: seen = Fassung, fuer die der Merker gilt, last = Tag des letzten Termins,
        # result = ok | warten | weg | fehler, text = Grund, at = Zeitpunkt
        self._run: dict[str, dict[str, Any]] = {}
        self._ready = False
        self._busy = False

    async def async_setup(self, entry: ConfigEntry) -> None:
        self._run = await self._store.async_load() or {}
        entry.async_on_unload(async_dispatcher_connect(self.hass, SIGNAL_CONFIG, self._plans_changed))

        @callback
        def tick(_now: datetime) -> None:
            if self._ready and not self._busy and self.plans():
                self._busy = True
                entry.async_create_background_task(self.hass, self._work(), f"{DOMAIN} plan")

        entry.async_on_unload(async_track_time_interval(self.hass, tick, TICK))

        @callback
        def stop() -> None:
            self._ready = False

        entry.async_on_unload(stop)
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

    async def async_remove(self) -> None:
        self._run = {}
        await self._store.async_remove()

    @callback
    def _begin(self) -> None:
        self._ready = True
        self._plans_changed()

    @callback
    def plans(self) -> dict[str, dict[str, Any]]:
        """Eingeschaltete, vollstaendige Plaene."""
        saved = self.hass.data[DOMAIN]["config"].get("clean_plans", {})
        plans = {k: {**PLAN_DEFAULTS, **p} for k, p in saved.items() if p.get("on")}
        return {k: p for k, p in plans.items() if p["vacuum"] and p["areas"] and p["days"] and p["time"]}

    @callback
    def _plans_changed(self) -> None:
        """Neu, eingeschaltet oder geaendert: Der schon vergangene Termin zaehlt als erledigt.

        So faehrt nie ein Roboter los, nur weil jemand eine Einstellung aendert.
        """
        if not self._ready:
            return
        plans, now, changed = self.plans(), dt_util.now(), False
        for key in [k for k in self._run if k not in plans]:
            self._run.pop(key)
            changed = True
        for key, plan in plans.items():
            seen = json.dumps(plan, sort_keys=True)
            if self._run.get(key, {}).get("seen") != seen:
                old = {k: v for k, v in self._run.get(key, {}).items() if k in ("result", "text", "at") and v != "warten"}
                self._run[key] = {**old, "seen": seen, "last": last_slot(plan, now).date().isoformat()}
                changed = True
        if changed:
            self._store.async_delay_save(lambda: self._run, 1)

    async def _work(self) -> None:
        try:
            for key, plan in self.plans().items():
                if (run := self._run.get(key)) is not None:
                    await self._check(key, plan, run)
        except Exception:
            _LOGGER.exception("Could not evaluate the cleaning schedule")
        finally:
            self._busy = False

    async def _check(self, key: str, plan: dict[str, Any], run: dict[str, Any]) -> None:
        now = dt_util.now()
        slot = last_slot(plan, now)
        day = slot.date().isoformat()
        if run["last"] == day:
            return
        if slot.weekday() not in plan["days"]:
            run["last"] = day
            return
        late = now - slot > WINDOW
        if late:                           # auch nach laengerem Ausfall von Home Assistant
            reason = run.get("text") if run.get("result") == "warten" else None
            self._note(run, "fehler", reason or tr("Home Assistant war zur geplanten Zeit nicht aktiv"), day)
            if not run.pop("quiet", False):
                self._tell(key, plan, run["text"])
            return
        if there := [p for p in plan["away"] if self._home(p)]:
            names = ", ".join(self._name(p) for p in there)
            run["quiet"] = True            # niemand weg: kein Fehler, also keine Meldung
            self._note(run, "warten", tr("Noch zu Hause oder unbekannt: {0}", names))
            return
        run.pop("quiet", None)
        options = {k: plan[k] for k in ("mode", "fan", "water", "route", "passes") if plan[k]}
        try:
            await self.hass.data[DOMAIN]["cleaning"].async_start(
                plan["vacuum"], list(plan["areas"]), options, Context()
            )
        except HomeAssistantError as err:
            self._note(run, "warten", str(err))
            return
        self._note(run, "ok", "", day)

    def _home(self, person: str) -> bool:
        state = self.hass.states.get(person)
        return state is None or state.state in HOME_OR_LOST

    def _name(self, entity: str) -> str:
        state = self.hass.states.get(entity)
        return state.name if state else entity

    @callback
    def _note(self, run: dict[str, Any], result: str, text: str, day: str | None = None) -> None:
        if day is None and run.get("result") == result and run.get("text") == text:
            return
        run.update(result=result, text=text, at=dt_util.utcnow().isoformat())
        if day:
            run["last"] = day              # Termin erledigt
        self._store.async_delay_save(lambda: self._run, 1)
        async_dispatcher_send(self.hass, f"{SIGNAL_CONFIG}_state")

    @callback
    def _tell(self, key: str, plan: dict[str, Any], reason: str) -> None:
        persistent_notification.async_create(
            self.hass,
            tr("{0} sollte um {1} Uhr reinigen, ist aber nicht gestartet. Grund: {2}",
               self._name(plan["vacuum"]), plan["time"], reason),
            tr("Easy-Home-Panel: Reinigung ausgefallen"),
            f"{DOMAIN}_plan_{key}",
        )

    @callback
    def describe(self) -> dict[str, Any]:
        """Letztes Ergebnis je Plan und Automationen, die denselben Roboter steuern."""
        config = self.hass.data[DOMAIN]["config"]
        robots = {p.get("vacuum") for p in config.get("clean_plans", {}).values()} - {None, ""}
        rivals = {}
        for robot in robots:
            script = config.get("clean_scripts", {}).get(robot)
            found = {*automations_with_entity(self.hass, robot), *(automations_with_entity(self.hass, script) if script else [])}
            rivals[robot] = sorted(found)
        return {
            "plans": {k: {x: r.get(x) for x in ("result", "text", "at")} for k, r in self._run.items()},
            "automations": rivals,
        }
