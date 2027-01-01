"""Warteschlange von Music Assistant lesen und bedienen.

Home Assistant zeigt ueber seine Aktionen nur den laufenden und den naechsten Titel. Die ganze Liste
kennt die Verbindung der Integration "music_assistant" (runtime_data.mass, geprueft mit HA 2026.12).
Aendert sich diese Verbindung in einer spaeteren Version, fehlt nur die Warteschlange, sonst nichts.
"""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from .texte import tr

_LOGGER = logging.getLogger(__name__)

MA = "music_assistant"
LIMIT = 100                          # so viele kommende Titel zeigt das Panel hoechstens


def _find(hass: HomeAssistant, entity_id: str) -> tuple[Any, Any]:
    """Verbindung und Warteschlange eines Lautsprechers. Beides None, wenn es keine gibt."""
    entry = er.async_get(hass).async_get(entity_id)
    if entry is None or entry.platform != MA or not entry.config_entry_id:
        return None, None
    config = hass.config_entries.async_get_entry(entry.config_entry_id)
    if config is None or config.state is not ConfigEntryState.LOADED:
        return None, None
    mass = config.runtime_data.mass
    player = mass.players.get(entry.unique_id)
    # Spielt gerade eine andere Quelle (Fernseher, App des Herstellers), gehoert die Liste nicht dazu
    source = (player.active_source if player else None) or entry.unique_id
    return mass, mass.player_queues.get(source)


def _row(mass: Any, item: Any) -> dict[str, Any]:
    media = item.media_item
    artists = getattr(media, "artists", None) or []
    return {
        "id": item.queue_item_id,
        "title": (media.name if media else None) or item.name,
        "sub": ", ".join(a.name for a in artists),
        "img": mass.get_media_item_image_url(item),
    }


async def async_queue(hass: HomeAssistant, entity_id: str) -> dict[str, Any] | None:
    """Kommende Titel. None = hier gibt es keine Warteschlange von Music Assistant."""
    try:
        mass, queue = _find(hass, entity_id)
        if queue is None:
            return None
        first = 0 if queue.current_index is None else queue.current_index + 1
        items = await mass.player_queues.get_queue_items(queue.queue_id, limit=LIMIT, offset=first)
        lock = getattr(queue, "last_locked_index", None)
        if lock is None:
            lock = queue.index_in_buffer
        sources = getattr(queue, "sources", None) or []
        return {
            "items": [_row(mass, i) for i in items],
            "more": max(0, queue.items - first - len(items)),
            # so viele Titel am Anfang sind schon im Lautsprecher und lassen sich nicht verschieben
            "fixed": max(0, (lock if lock is not None else -1) - first + 1),
            "from": ", ".join(s.name for s in sources[:2]),
        }
    except Exception as err:             # Verbindung weg oder in dieser HA-Version anders aufgebaut
        _LOGGER.debug("Warteschlange nicht gelesen", exc_info=True)
        raise HomeAssistantError(tr("Die Warteschlange lässt sich nicht lesen")) from err


async def async_queue_do(hass: HomeAssistant, entity_id: str, item: str, what: str, shift: int) -> None:
    """Titel starten ("play"), verschieben ("move", shift = Plaetze nach unten) oder entfernen."""
    try:
        mass, queue = _find(hass, entity_id)
        if queue is None:
            raise HomeAssistantError(tr("Hier gibt es keine Warteschlange"))
        queues = mass.player_queues
        if what == "play":
            await queues.play_index(queue.queue_id, item)
        elif what == "remove":
            await queues.delete_item(queue.queue_id, item)
        elif shift:                      # 0 hiesse bei Music Assistant "als Naechstes"
            await queues.move_item(queue.queue_id, item, shift)
    except HomeAssistantError:
        raise
    except Exception as err:
        raise HomeAssistantError(str(err) or tr("Music Assistant antwortet nicht")) from err
