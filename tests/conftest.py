"""Bluetooth wird hier nicht gebraucht; der Ersatz passt nicht zur installierten Testversion."""

import pytest


@pytest.fixture(scope="session")
def mock_bluetooth_adapters():
    """Leerer Ersatz."""
    yield


@pytest.fixture
def hass_config_dir():
    """Dieses Projekt als Konfigurationsordner verwenden (enthaelt custom_components)."""
    from pathlib import Path

    return str(Path(__file__).parent.parent)


@pytest.fixture(autouse=True)
def _german(request):
    """Die Tests pruefen die deutschen Texte. Mit @pytest.mark.english gilt Englisch."""
    if "hass" in request.fixturenames:
        hass = request.getfixturevalue("hass")
        hass.config.language = "en" if request.node.get_closest_marker("english") else "de"
