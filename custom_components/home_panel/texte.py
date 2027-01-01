"""Sprache fuer Meldungen, Durchsagen und Fehler aus Home Assistant.

Die Texte stehen im Code auf Deutsch. Uebersetzungen liegen zusammen mit denen der Oberflaeche in
frontend/texte/<sprache>.json ({"deutscher Text": "Uebersetzung"}). Fehlt ein Eintrag, bleibt der
deutsche Text. {0}, {1} ... sind Platzhalter. Es gilt die Sprache der Home-Assistant-Installation,
weil Handy-Meldungen und Durchsagen keinem einzelnen Benutzer gehoeren.
"""

from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant

_LOGGER = logging.getLogger(__name__)

LANGS = ("de", "en", "fr", "nl", "es", "it")      # wie in frontend/texte.js
_words: dict[str, str] = {}
_lang = ["de"]                        # gerade geladene Sprache


def pick(language: str | None) -> str:
    """Sprache der Texte; alles Unbekannte wird Englisch."""
    short = (language or "de").lower().replace("_", "-").split("-")[0]
    return short if short in LANGS else "en"


def _read(lang: str) -> dict[str, str]:
    return json.loads((Path(__file__).parent / "frontend" / "texte" / f"{lang}.json").read_text("utf-8"))


async def async_load(hass: HomeAssistant) -> None:
    """Texte beim Start laden."""
    lang, words = pick(hass.config.language), {}
    if lang != "de":
        try:
            words = await hass.async_add_executor_job(_read, lang)
        except (OSError, ValueError) as err:
            _LOGGER.warning("Could not load the language %s, falling back to German: %s", lang, err)
    _lang[0] = lang if words else "de"
    _words.clear()
    _words.update(words)


def tr(text: str, *values: Any) -> str:
    """Text in der eingestellten Sprache, Werte der Reihe nach eingesetzt."""
    out = _words.get(text, text)
    return re.sub(r"\{(\d)\}", lambda m: str(values[int(m[1])]), out) if values else out


def language() -> str:
    """Sprache der Meldungen und Durchsagen, z. B. "fr"."""
    return _lang[0]


def german() -> bool:
    """Gilt gerade Deutsch?"""
    return not _words
