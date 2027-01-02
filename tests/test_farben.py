"""Farben von Moebeln: feste Namen und freie Farben, aber nichts anderes (landet im style-Attribut)."""

import pytest
import voluptuous as vol

from custom_components.home_panel import websocket

ITEM = {"t": "counter", "x": 1, "y": 1}
_CHECK = vol.Schema(websocket._LOOK)


def _items(**more):
    return _CHECK({"items": [{**ITEM, **more}]})["items"][0]


def test_paint():
    assert _items(c="white", c2="#a1B2c3")["c2"] == "#a1B2c3"
    for bad in ("#12345", "#12345g", "red;}", "url(x)", ""):
        with pytest.raises(Exception):  # noqa: B017
            _items(c2=bad)
