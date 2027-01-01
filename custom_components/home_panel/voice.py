"""Durchsagen bei Rauchalarm: gesprochener Text auf den gewaehlten Lautsprechern.

Gesprochen wird mit der Sprachausgabe von Home Assistant (Domain "tts"). Gibt es mehrere, kommt die
gewaehlte zuerst dran, sonst eine eigene im Haus, dann Home Assistant Cloud, dann der Rest. Faellt eine
aus, ist sofort die naechste dran. Spricht gar keine, laeuft stattdessen ein Alarmton (alarm.wav).

Die Texte fuer jeden Melder werden im Voraus erzeugt und von Home Assistant gespeichert. So klappt die
Durchsage auch dann, wenn im Ernstfall das Internet weg ist.

Music Assistant und Sonos spielen eine Durchsage mit eigener Lautstaerke und setzen die Musik danach fort.
Bei allen anderen wird die Lautstaerke vorher gesetzt und danach zurueckgestellt, wenn sie bekannt war.
"""

from __future__ import annotations

import asyncio
import logging
import re
from datetime import datetime
from typing import Any

from homeassistant.components.media_player import MediaPlayerEntityFeature
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, State, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_call_later

from .const import URL_STATIC
from .texte import german, language

_LOGGER = logging.getLogger(__name__)

MAKE = 12                             # so lange darf das Erzeugen eines Textes dauern (s)
PLAY = 20                             # so lange darf ein Lautsprecher brauchen (s)
BACK = 15                             # danach die alte Lautstaerke zurueckstellen (s)
TONE = f"{URL_STATIC}/alarm.wav"
FLOORS = {"KG": "Keller", "UG": "Untergeschoss", "EG": "Erdgeschoss", "OG": "Obergeschoss", "DG": "Dachgeschoss"}


def spoken(text: str) -> str:
    """Abkuerzungen so, wie man sie spricht: "Bad, EG" -> "Bad, Erdgeschoss"."""
    if not german():
        return text
    return re.sub(r"\b(KG|UG|EG|OG|DG)\b", lambda m: FLOORS[m[1]], text)


class Announcer:
    """Erzeugt Durchsagen und spielt sie ab."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._good = ""               # zuletzt erfolgreiche Sprachausgabe
        self._levels: dict[str, tuple[CALLBACK_TYPE, float]] = {}      # Lautstaerken, die noch zurueckzustellen sind

    # ---- Sprachausgabe ----------------------------------------------------------
    @callback
    def engines(self) -> dict[str, str]:
        """Vorhandene Sprachausgaben: Entitaet -> Name."""
        return {s.entity_id: s.name for s in self.hass.states.async_all("tts") if s.state != STATE_UNAVAILABLE}

    @callback
    def _order(self, wanted: str) -> list[str]:
        registry = er.async_get(self.hass)

        def rank(entity: str) -> int:
            entry = registry.async_get(entity)
            platform = entry.platform if entry else ""
            return 0 if entity == wanted else 1 if entity == self._good else {"cloud": 3, "google_translate": 4}.get(platform, 2)

        return sorted(self.engines(), key=rank)

    @callback
    def _language(self, entity: str) -> str | None:
        """Sprache der Durchsage in der Schreibweise dieser Sprachausgabe. None = kann sie nicht sprechen."""
        from homeassistant.components import tts

        engine = self.hass.data[tts.DATA_COMPONENT].get_entity(entity)
        known = list(engine.supported_languages) if engine else []
        short = language()
        home = {"en": "US"}.get(short, short.upper())           # zuerst das Stammland der Sprache, dann jede Variante
        wanted = (f"{short}-{home}", f"{short}_{home}", short)
        return next((x for want in wanted for x in known if x == want), None) or next(
            (x for x in known if re.split(r"[-_]", x.lower())[0] == short), None
        )

    async def _make(self, text: str, wanted: str) -> str | None:
        """Text erzeugen (und speichern lassen). Liefert die Adresse oder None."""
        from homeassistant.components import tts
        from homeassistant.components.tts.media_source import generate_media_source_id

        for entity in self._order(wanted):
            try:
                if (language := self._language(entity)) is None:
                    continue
                source = generate_media_source_id(self.hass, text, engine=entity, language=language, cache=True)
                async with asyncio.timeout(MAKE):
                    _kind, audio = await tts.async_get_media_source_audio(self.hass, source)
                if audio:
                    self._good = entity
                    return source
            except Exception as err:  # noqa: BLE001
                _LOGGER.debug("Sprachausgabe %s: %s", entity, err or type(err).__name__)
        return None

    async def async_prepare(self, texts: list[str], wanted: str) -> bool:
        """Im Voraus erzeugen, damit sie im Ernstfall ohne Internet bereitliegen."""
        return all([await self._make(t, wanted) is not None for t in texts])

    # ---- Lautsprecher -------------------------------------------------------------
    @callback
    def _usable(self, entity: str) -> State | None:
        state = self.hass.states.get(entity)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return None
        return state if state.attributes.get("supported_features", 0) & MediaPlayerEntityFeature.PLAY_MEDIA else None

    @callback
    def _area(self, entity: str) -> str | None:
        entry = er.async_get(self.hass).async_get(entity)
        if entry is None:
            return None
        device = dr.async_get(self.hass).async_get(entry.device_id) if entry.device_id else None
        return entry.area_id or (device.area_id if device else None)

    @callback
    def targets(self, chosen: list[str]) -> list[str]:
        """Erreichbare Lautsprecher. Ist Music Assistant weg, springt das Original im selben Raum ein."""
        out, registry = [], er.async_get(self.hass)
        for entity in chosen:
            if self._usable(entity):
                out.append(entity)
                continue
            area, entry = self._area(entity), registry.async_get(entity)
            if area and entry and entry.platform == "music_assistant":
                for state in self.hass.states.async_all("media_player"):
                    other = registry.async_get(state.entity_id)
                    if other and other.platform in ("sonos", "apple_tv", "cast") and self._area(state.entity_id) == area and self._usable(state.entity_id):
                        out.append(state.entity_id)
        return list(dict.fromkeys(out))

    async def async_say(self, text: str, rule: dict[str, Any], fallback: str = "") -> int:
        """Auf allen gewaehlten Lautsprechern zugleich. Liefert, wie viele es angenommen haben."""
        targets = self.targets(rule["speakers"])
        if not targets:
            return 0
        source = await self._make(spoken(text), rule["engine"]) or (fallback and await self._make(spoken(fallback), rule["engine"]))
        if not source:
            from homeassistant.components.media_player import async_process_play_media_url

            _LOGGER.error("Keine Sprachausgabe möglich, es läuft der Alarmton")
            source = async_process_play_media_url(self.hass, TONE)
        done = await asyncio.gather(*(self._play(t, source, rule["volume"]) for t in targets))
        return sum(done)

    async def _play(self, entity: str, source: str, volume: int) -> bool:
        entry, state = er.async_get(self.hass).async_get(entity), self.hass.states.get(entity)
        platform, before = entry.platform if entry else "", state.attributes.get("volume_level") if state else None
        extra = {"music_assistant": {"announce_volume": volume, "use_pre_announce": True}, "sonos": {"volume": volume}}.get(platform, {})
        set_volume = not extra and state and state.attributes.get("supported_features", 0) & MediaPlayerEntityFeature.VOLUME_SET
        try:
            async with asyncio.timeout(PLAY):
                if set_volume:
                    await self._call("volume_set", {"entity_id": entity, "volume_level": volume / 100})
                await self._call("play_media", {"entity_id": entity, "media_content_id": source, "media_content_type": "music", "announce": True, **({"extra": extra} if extra else {})})
        except TimeoutError:
            # Music Assistant meldet sich erst, wenn die Durchsage zu Ende ist
            return True
        except Exception as err:  # noqa: BLE001
            _LOGGER.error("Durchsage auf %s fehlgeschlagen: %s", entity, err or type(err).__name__)
            return False
        finally:
            if set_volume and before is not None and (entity in self._levels or abs(before - volume / 100) > 0.01):
                self._give_back(entity, before)
        return True

    @callback
    def _give_back(self, entity: str, level: float) -> None:
        """Alte Lautstaerke zurueckstellen, sobald die Durchsage sicher vorbei ist."""
        if entity in self._levels:             # Wiederholung: es gilt die Lautstaerke vor der ersten
            cancel, level = self._levels.pop(entity)
            cancel()

        async def restore(_now: datetime) -> None:
            self._levels.pop(entity, None)
            try:
                await self._call("volume_set", {"entity_id": entity, "volume_level": level})
            except Exception as err:  # noqa: BLE001
                _LOGGER.debug("Lautstärke von %s nicht zurückgestellt: %s", entity, err)

        self._levels[entity] = async_call_later(self.hass, BACK, restore), level

    @callback
    def async_stop(self) -> None:
        for cancel, _level in self._levels.values():
            cancel()
        self._levels = {}

    async def _call(self, service: str, data: dict[str, Any]) -> None:
        await self.hass.services.async_call("media_player", service, data, blocking=True)
