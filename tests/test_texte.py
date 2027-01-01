"""Prueft Uebersetzungen: vollstaendig, Platzhalter passen, richtige Sprache in Meldungen."""

import ast
import json
import re
from pathlib import Path

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry
from homeassistant.setup import async_setup_component

from custom_components.home_panel import texte
from custom_components.home_panel.const import DOMAIN, VERSION

BASE = Path(__file__).parents[1] / "custom_components" / DOMAIN
FRONT = BASE / "frontend"
DYNAMIC = {"morgen", "heute", "Rauch", "Gas", "Kohlenmonoxid", "voll"}      # werden ueber Variablen angesprochen


def _keys() -> set[str]:
    groups = re.search(r"export const ITEM_GROUPS = \{(.*?)\n\};", (FRONT / "raum.js").read_text("utf-8"), re.S)[1]
    out = DYNAMIC | {a or b for a, b in re.findall(r'(?m)^  (?:"([^"]+)"|(\w+)):', groups)}      # Moebelgruppen
    for file in FRONT.glob("*.js"):
        if file.name not in ("texte.js", "start.js"):
            out |= {json.loads(m) for m in re.findall(r'\btr\(("(?:[^"\\]|\\.)*")', file.read_text("utf-8"))}
    for file in BASE.glob("*.py"):
        for node in ast.walk(ast.parse(file.read_text("utf-8"))):
            if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "tr" and isinstance(node.args[0], ast.Constant):
                out.add(node.args[0].value)
    return out


@pytest.mark.parametrize("lang", [x for x in texte.LANGS if x != "de"])
def test_complete(lang):
    words = json.loads((FRONT / "texte" / f"{lang}.json").read_text("utf-8"))
    keys = _keys()
    assert sorted(keys - set(words)) == []                # fehlt
    assert sorted(set(words) - keys) == []                # veraltet
    holes = lambda s: sorted(set(re.findall(r"\{\d\}", s)))  # noqa: E731
    assert [k for k, v in words.items() if holes(k) != holes(v) or not v] == []
    # Leerzeichen am Rand verbinden Satzteile; gerade Anfuehrungszeichen wuerden HTML-Attribute beenden
    assert [k for k, v in words.items() if (k[0] == " ") != (v[0] == " ") or (k[-1] == " ") != (v[-1] == " ")] == []
    assert [k for k, v in words.items() if '"' in v or "<" in v] == []


def test_same_languages_and_version():
    script = (FRONT / "texte.js").read_text("utf-8")
    assert json.loads(re.search(r"LANGS = (\[.*?\])", script)[1]) == list(texte.LANGS)
    for file in FRONT.glob("*.js"):                       # alle Dateien teilen sich dieselbe texte.js
        for found in re.findall(r"texte\.js\?v=([\d.]+)", file.read_text("utf-8")):
            assert found == VERSION, file.name
    assert f"home-panel.js?v={VERSION}" in (FRONT / "start.js").read_text("utf-8")


def test_pick():
    assert [texte.pick(x) for x in ("de", "de-CH", "en-GB", "fr-CA", "pt", None)] == ["de", "de", "en", "fr", "en", "de"]


@pytest.mark.english
async def test_english(hass, enable_custom_integrations):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert texte.tr("Zuletzt: {0}", "Bad, EG") == "Last: Bad, EG"
    from custom_components.home_panel.voice import spoken

    assert spoken("Bad, EG") == "Bad, EG"                 # Abkuerzungen nur im Deutschen ausschreiben


@pytest.mark.parametrize("lang", texte.LANGS)
def test_setup_dialog(lang):
    """Auch der Einrichtungsdialog von Home Assistant ist uebersetzt."""
    words = json.loads((BASE / "translations" / f"{lang}.json").read_text("utf-8"))
    assert words["config"]["step"]["user"]["title"] and words["config"]["abort"]["already_configured"]


def test_voice_language(monkeypatch):
    """Die Durchsage nimmt eine Stimme in der Sprache der Texte, nicht immer eine deutsche."""
    from types import SimpleNamespace

    from homeassistant.components import tts

    from custom_components.home_panel import voice

    known = ["de-AT", "de-DE", "en-GB", "en-US", "fr-CA", "fr-FR", "nl", "es_MX"]
    hass = SimpleNamespace(data={tts.DATA_COMPONENT: SimpleNamespace(get_entity=lambda _: SimpleNamespace(supported_languages=known))})
    got = {}
    for lang in texte.LANGS:
        monkeypatch.setattr(voice, "language", lambda lang=lang: lang)
        got[lang] = voice.Announcer(hass)._language("tts.x")
    assert got == {"de": "de-DE", "en": "en-US", "fr": "fr-FR", "nl": "nl", "es": "es_MX", "it": None}
