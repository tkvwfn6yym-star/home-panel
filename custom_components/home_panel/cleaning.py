"""Raumreinigung: Roboter einstellen, Raeume reinigen, danach alles zuruecksetzen.

Der Ablauf laeuft hier in Home Assistant und nicht im Browser. Er geht also weiter,
wenn das Tablet schlaeft oder das iPhone die Seite schliesst.
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Context, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store

from .const import DOMAIN, SIGNAL_CONFIG, STORAGE_VERSION
from .texte import tr

_LOGGER = logging.getLogger(__name__)

DEAD = (None, STATE_UNAVAILABLE, STATE_UNKNOWN)
READY = ("docked", "idle")            # nur aus diesen Zustaenden wird gestartet

POLL = 10                             # Sekunden zwischen zwei Pruefungen
START_TIMEOUT = 300                   # so lange darf das Losfahren dauern
CALM = 120                            # so lange muss Ruhe sein, bis "fertig" gilt
MAX_RUNTIME = 8 * 3600                # Notbremse

# Zugehoerige Entitaeten des Roboters, gefunden ueber ihren Uebersetzungsschluessel.
# Dadurch duerfen Roboter und Entitaeten umbenannt werden.
SIBLINGS = {
    "cleaning_mode": "mode",
    "mop_intensity": "water",
    "mop_mode": "route",
    "vacuum_error": "error",
    "current_room": "room",
    "clean_percent": "percent",
    "in_cleaning": "active",
}


class CleaningManager:
    """Verwaltet je Roboter hoechstens einen Reinigungsauftrag."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.jobs: dict[str, dict[str, Any]] = {}
        self._store: Store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.jobs")
        self._entry: ConfigEntry | None = None

    async def async_setup(self, entry: ConfigEntry) -> None:
        """Nach einem HA-Neustart offene Auftraege weiter beobachten."""
        self._entry = entry
        self.jobs = await self._store.async_load() or {}
        for vacuum in self.jobs:
            self._watch_in_background(vacuum, started=True)

        @callback
        def registry_changed(event: Event) -> None:
            # Raumzuordnung oder Name eines Roboters geaendert: Panels informieren
            if event.data.get("entity_id", "").startswith("vacuum."):
                async_dispatcher_send(self.hass, SIGNAL_CONFIG)

        entry.async_on_unload(
            self.hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, registry_changed)
        )

    async def async_remove(self) -> None:
        """Beim Loeschen der Integration auch die Auftragsdatei entfernen."""
        self.jobs = {}
        await self._store.async_remove()

    # ---- Was kann welcher Roboter? -------------------------------------------
    @callback
    def describe(self) -> dict[str, Any]:
        """Roboter mit Raumzuordnung samt zugehoeriger Entitaeten fuer die Oberflaeche."""
        reg = er.async_get(self.hass)
        result = {}
        for entry in list(reg.entities.values()):
            if entry.domain != "vacuum" or entry.disabled_by:
                continue
            options = entry.options.get("vacuum", {})
            if not (mapping := options.get("area_mapping")):
                continue               # ohne Zuordnung ist keine Raumreinigung moeglich
            segment_area = {s: area for area, segs in mapping.items() for s in segs}
            result[entry.entity_id] = {
                "areas": [area for area, segs in mapping.items() if segs],
                # Raumname in der Hersteller-App -> Bereich in HA ("Gästezimmer")
                "rooms": {
                    seg["name"]: segment_area[seg["id"]]
                    for seg in options.get("last_seen_segments") or []
                    if seg["id"] in segment_area
                },
                "entities": self._siblings(entry),
                "repeat": entry.platform == "roborock",
                "job": self._public_job(entry.entity_id),
            }
        return result

    def _public_job(self, vacuum: str) -> dict[str, Any] | None:
        job = self.jobs.get(vacuum)
        return {"areas": job["areas"], "mode": job["mode"]} if job else None

    def _siblings(self, vacuum: er.RegistryEntry) -> dict[str, str]:
        reg = er.async_get(self.hass)
        found: dict[str, str] = {}
        if not vacuum.device_id:
            return found
        for entry in er.async_entries_for_device(reg, vacuum.device_id):
            if key := SIBLINGS.get(entry.translation_key or ""):
                found[key] = entry.entity_id
            elif entry.domain == "sensor" and entry.original_device_class == "battery":
                found["battery"] = entry.entity_id
        # Die Station ist bei Roborock ein eigenes Geraet. Verbunden sind beide nur ueber
        # die Kennung: Roboter "abc", Station "abc_dock".
        devices = dr.async_get(self.hass)
        if not (robot := devices.async_get(vacuum.device_id)):
            return found
        docks = {(i[0], f"{i[1]}_dock") for i in robot.identifiers}
        for device in dr.async_entries_for_config_entry(devices, vacuum.config_entry_id or ""):
            if docks & device.identifiers:
                for entry in er.async_entries_for_device(reg, device.id):
                    if entry.translation_key == "dock_error":
                        found["dock"] = entry.entity_id
        return found

    # ---- Starten --------------------------------------------------------------
    async def async_start(
        self, vacuum: str, areas: list[str], options: dict[str, Any], context: Context
    ) -> None:
        """Pruefen, einstellen, losfahren. Fehlertexte sind fuer den Nutzer gedacht."""
        info = self.describe().get(vacuum)
        if info is None:
            raise HomeAssistantError(tr("Dieser Roboter hat keine Raumzuordnung in Home Assistant"))
        if not areas or (unknown := [a for a in areas if a not in info["areas"]]):
            raise HomeAssistantError(
                tr("Raum nicht zugeordnet: {0}", ', '.join(unknown)) if areas else tr("Kein Raum gewählt")
            )
        config = self.hass.data[DOMAIN]["config"]
        if vacuum in config.get("locked_entities", []):
            raise HomeAssistantError(tr("Der Roboter ist im Panel gesperrt"))
        if vacuum in self.jobs:
            raise HomeAssistantError(tr("Es läuft schon eine Reinigung"))
        if self._script_running(vacuum):
            raise HomeAssistantError(tr("Dein Reinigungs-Skript läuft gerade"))
        state = self.hass.states.get(vacuum)
        if state is None or state.state not in READY:
            raise HomeAssistantError(tr("Der Roboter ist gerade nicht bereit"))

        ent = info["entities"]
        wanted = self._wanted(ent, state.attributes.get("fan_speed_list") or [], options)
        # Sofort eintragen, damit ein zweiter Tipp nicht doppelt startet
        self.jobs[vacuum] = {
            "areas": areas,
            "mode": options.get("mode"),
            "before": self._current(vacuum, ent),
            "since": time.time(),
        }
        await self._changed()
        try:
            await self._apply(vacuum, ent, wanted, context)
            await self._clean(vacuum, areas, options.get("passes", 1), context)
        except Exception:
            await self._finish(vacuum)
            raise
        self._watch_in_background(vacuum, started=False)

    def _wanted(
        self, ent: dict[str, str], speeds: list[str], options: dict[str, Any]
    ) -> dict[str, str]:
        """Nur Werte uebernehmen, die dieser Roboter wirklich anbietet."""
        mode = options.get("mode")
        use = {"mode"}
        if mode in (None, "vacuum", "vac_and_mop"):
            use.add("fan")
        if mode in ("mop", "vac_and_mop"):
            use |= {"water", "route"}
        wanted = {}
        for key in ("mode", "fan", "water", "route"):    # Modus zuerst, er setzt den Rest mit
            if key not in use or not (value := options.get(key)):
                continue
            if key == "fan":
                allowed = speeds
            else:
                st = self.hass.states.get(ent.get(key, ""))
                allowed = st.attributes.get("options", []) if st else []
            if value not in allowed:
                raise HomeAssistantError(tr("Der Roboter kennt die Einstellung „{0}“ nicht", value))
            wanted[key] = value
        return wanted

    def _current(self, vacuum: str, ent: dict[str, str]) -> dict[str, str]:
        values = {}
        for key in ("mode", "water", "route"):
            st = self.hass.states.get(ent.get(key, ""))
            if st and st.state not in DEAD:
                values[key] = st.state
        fan = self.hass.states.get(vacuum).attributes.get("fan_speed")
        if fan:
            values["fan"] = fan
        return values

    async def _apply(
        self, vacuum: str, ent: dict[str, str], values: dict[str, str], context: Context | None
    ) -> None:
        for key in ("mode", "fan", "water", "route"):
            if not (value := values.get(key)):
                continue
            if key == "fan":
                await self.hass.services.async_call(
                    "vacuum", "set_fan_speed", {"entity_id": vacuum, "fan_speed": value},
                    blocking=True, context=context,
                )
            elif key in ent:
                await self.hass.services.async_call(
                    "select", "select_option", {"entity_id": ent[key], "option": value},
                    blocking=True, context=context,
                )

    async def _clean(
        self, vacuum: str, areas: list[str], passes: int, context: Context
    ) -> None:
        entry = er.async_get(self.hass).async_get(vacuum)
        if passes > 1 and entry and entry.platform == "roborock":
            # Mehrere Durchgaenge kennt die HA-Aktion clean_area nicht. Roborock kann sie
            # direkt: Segment "0_17" bedeutet Karte 0, Raum 17.
            options = entry.options["vacuum"]
            all_maps = {s["id"].split("_")[0] for s in options.get("last_seen_segments") or []}
            if len(all_maps) > 1:
                raise HomeAssistantError(tr("Mehrere Durchgänge gehen nur mit einer einzigen Karte"))
            segments = [
                int(s.split("_")[1]) for a in areas for s in options["area_mapping"][a]
            ]
            await self.hass.services.async_call(
                "vacuum", "send_command",
                {
                    "entity_id": vacuum,
                    "command": "app_segment_clean",
                    "params": [{"segments": segments, "repeat": passes}],
                },
                blocking=True, context=context,
            )
            return
        if passes > 1:
            raise HomeAssistantError(tr("Dieser Roboter unterstützt nur einen Durchgang"))
        await self.hass.services.async_call(
            "vacuum", "clean_area", {"entity_id": vacuum, "cleaning_area_id": areas},
            blocking=True, context=context,
        )

    # ---- Beobachten und zuruecksetzen -----------------------------------------
    @callback
    def _watch_in_background(self, vacuum: str, started: bool) -> None:
        self._entry.async_create_background_task(
            self.hass, self._watch(vacuum, started), f"{DOMAIN} {vacuum}"
        )

    async def _watch(self, vacuum: str, started: bool) -> None:
        """Warten, bis die Reinigung wirklich vorbei ist.

        "docked" allein reicht nicht: Roborock meldet das auch, wenn mitten in der
        Reinigung die Mopps gewaschen werden. Deshalb zaehlt zusaetzlich der Sensor
        "Reinigen", und es muss eine Weile Ruhe sein.
        """
        begin, calm_since = time.monotonic(), None
        while time.monotonic() - begin < MAX_RUNTIME:
            await asyncio.sleep(POLL)
            state = self.hass.states.get(vacuum)
            if state is None or state.state in DEAD:
                calm_since = None          # keine Verbindung: weiter abwarten
                continue
            active_id = self.describe().get(vacuum, {}).get("entities", {}).get("active", "")
            active = self.hass.states.get(active_id)
            if state.state not in READY or (active and active.state == STATE_ON):
                started, calm_since = True, None
                continue
            now = time.monotonic()
            if not started:
                if now - begin > START_TIMEOUT:
                    _LOGGER.warning("%s ist nicht losgefahren", vacuum)
                    break
                continue
            calm_since = calm_since or now
            if now - calm_since >= CALM:
                break
        await self._finish(vacuum)

    async def _finish(self, vacuum: str) -> None:
        """Einstellungen von vorher wiederherstellen und Auftrag schliessen."""
        job = self.jobs.get(vacuum)
        if job is None:
            return
        info = self.describe().get(vacuum)
        # Laeuft inzwischen das eigene Skript, stellt dieses den Roboter selbst ein
        if info and not self._script_running(vacuum):
            try:
                await self._apply(vacuum, info["entities"], job["before"], None)
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("Einstellungen von %s nicht zurückgesetzt: %s", vacuum, err)
        self.jobs.pop(vacuum, None)
        await self._changed()

    def _script_running(self, vacuum: str) -> bool:
        script = self.hass.data[DOMAIN]["config"].get("clean_scripts", {}).get(vacuum)
        return bool(script) and self.hass.states.is_state(script, STATE_ON)

    async def _changed(self) -> None:
        await self._store.async_save(self.jobs)
        async_dispatcher_send(self.hass, SIGNAL_CONFIG)
