"""Warteschlange von Music Assistant mit nachgestellter Verbindung."""

from types import SimpleNamespace as N
from unittest.mock import AsyncMock

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.home_panel.const import DOMAIN


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def spiel(hass, hass_ws_client):
    assert await async_setup_component(hass, "http", {})
    own = MockConfigEntry(domain=DOMAIN)
    own.add_to_hass(hass)
    assert await hass.config_entries.async_setup(own.entry_id)
    titles = [N(queue_item_id=f"q{i}", name=f"X - T{i}", media_item=N(name=f"T{i}", artists=[N(name="A"), N(name="B")]) if i else None) for i in range(6)]
    queue = N(queue_id="p1", current_index=1, last_locked_index=2, index_in_buffer=2, items=150, sources=[N(name="Liste")])
    queues = N(get=lambda i: queue if i == "p1" else None, get_queue_items=AsyncMock(return_value=titles[2:5]),
               play_index=AsyncMock(), move_item=AsyncMock(), delete_item=AsyncMock())
    players = {"p1": N(active_source="p1")}
    mass = N(players=players, player_queues=queues, get_media_item_image_url=lambda i: f"http://x/{i.queue_item_id}")
    entry = MockConfigEntry(domain="music_assistant", state=ConfigEntryState.LOADED)
    entry.add_to_hass(hass)
    entry.runtime_data = N(mass=mass)
    reg = er.async_get(hass)
    reg.async_get_or_create("media_player", "music_assistant", "p1", suggested_object_id="ma", config_entry=entry)
    reg.async_get_or_create("media_player", "sonos", "p1", suggested_object_id="sonos")
    ws = await hass_ws_client(hass)

    async def ask(path="", **data):
        await ws.send_json_auto_id({"type": f"home_panel/queue{path}", **data})
        return await ws.receive_json()

    yield N(ask=ask, queue=queue, queues=queues, players=players, entry=entry)
    entry.mock_state(hass, ConfigEntryState.NOT_LOADED)      # sonst wollte HA die echte Integration entladen


async def test_queue(spiel):
    """Nur kommende Titel, mit Kuenstlern, Rest und gesperrten Plaetzen."""
    r = (await spiel.ask(entity="media_player.ma"))["result"]
    assert [x["title"] for x in r["items"]] == ["T2", "T3", "T4"] and r["items"][0]["sub"] == "A, B"
    assert (r["more"], r["fixed"], r["from"]) == (150 - 2 - 3, 1, "Liste")
    assert spiel.queues.get_queue_items.await_args.kwargs["offset"] == 2
    # Andere Quelle oder anderer Anbieter: keine Warteschlange, kein Fehler
    spiel.players["p1"].active_source = "tv"
    assert (await spiel.ask(entity="media_player.ma"))["result"] is None
    assert (await spiel.ask(entity="media_player.sonos"))["result"] is None


async def test_queue_changed_or_gone(spiel):
    """Fehlt etwas an der Verbindung, kommt eine Meldung statt eines Absturzes."""
    spiel.queues.get_queue_items.side_effect = AttributeError("weg")
    r = await spiel.ask(entity="media_player.ma")
    assert not r["success"] and "lässt sich nicht lesen" in r["error"]["message"]


async def test_queue_do(spiel):
    assert (await spiel.ask("/do", entity="media_player.ma", item="q3", what="play"))["success"]
    spiel.queues.play_index.assert_awaited_once_with("p1", "q3")
    assert (await spiel.ask("/do", entity="media_player.ma", item="q4", what="move", shift=-1))["success"]
    spiel.queues.move_item.assert_awaited_once_with("p1", "q4", -1)
    assert (await spiel.ask("/do", entity="media_player.ma", item="q4", what="move", shift=0))["success"]
    assert spiel.queues.move_item.await_count == 1           # 0 wuerde "als Naechstes" heissen
    assert not (await spiel.ask("/do", entity="media_player.sonos", item="q4", what="play"))["success"]
