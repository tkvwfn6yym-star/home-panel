"""Einrichtung ueber Einstellungen > Geraete & Dienste (ohne Eingaben)."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from .const import DOMAIN


class HomePanelConfigFlow(ConfigFlow, domain=DOMAIN):
    """Legt genau einen Eintrag an. Alles Weitere wird im Panel eingestellt."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Bestaetigung anzeigen und Eintrag anlegen."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if user_input is not None:
            return self.async_create_entry(title="Easy-Home-Panel", data={})
        return self.async_show_form(step_id="user")
