"""Durchsagen mit der echten Sprachausgabe von Home Assistant und zwei nachgestellten Stimmen."""

from unittest.mock import patch

import pytest
from homeassistant.components import tts
from homeassistant.setup import async_setup_component

from custom_components.home_panel.voice import Announcer, spoken


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


class Stimme(tts.TextToSpeechEntity):
    """Spricht nur, solange sie nicht kaputt ist."""

    def __init__(self, key, languages):
        self._attr_name = self._attr_unique_id = key
        self.entity_id = f"tts.{key}"
        self.languages, self.broken, self.log = languages, False, []

    @property
    def supported_languages(self):
        return self.languages

    @property
    def default_language(self):
        return self.languages[0]

    def get_tts_audio(self, message, language, options):
        self.log.append((message, language))
        if self.broken:
            raise RuntimeError("kein Internet")
        return "mp3", b"ID3" + bytes(64)


async def test_real_tts(hass, tmp_path):
    with patch("homeassistant.components.tts._init_tts_cache_dir", return_value=str(tmp_path)):
        assert await async_setup_component(hass, "media_source", {})
        assert await async_setup_component(hass, "tts", {})
    eins, zwei, drei = Stimme("eins", ["en", "de-AT", "de-DE"]), Stimme("zwei", ["de"]), Stimme("nur_englisch", ["en"])
    await hass.data[tts.DATA_COMPONENT].async_add_entities([eins, zwei, drei])
    await hass.async_block_till_done()
    ann = Announcer(hass)
    assert set(ann.engines()) == {"tts.eins", "tts.zwei", "tts.nur_englisch"}
    source = await ann._make("Achtung", "tts.eins")
    await hass.async_block_till_done()
    assert source.startswith("media-source://tts/tts.eins") and eins.log == [("Achtung", "de-DE")]
    # Internet weg: bereits erzeugte Texte kommen aus dem Speicher, neue von der naechsten Stimme
    eins.broken = True
    assert await ann._make("Achtung", "tts.eins") == source and len(eins.log) == 1
    assert (await ann._make("Neu", "tts.eins")).startswith("media-source://tts/tts.zwei") and not drei.log
    zwei.broken = True
    assert await ann._make("Ganz neu", "") is None


def test_spoken():
    assert spoken("Bad, EG und Küche, OG") == "Bad, Erdgeschoss und Küche, Obergeschoss" and spoken("EGAL") == "EGAL"
