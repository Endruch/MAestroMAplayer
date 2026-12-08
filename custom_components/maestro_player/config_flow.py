from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er, selector

from .const import DOMAIN

THEMES = [
    "night_sage",
    "velvet_lilac",
    "blue_hour",
    "dusty_rose",
    "warm_taupe",
    "milk_sage",
    "lilac_mist",
    "cloud_blue",
    "peach_veil",
    "rose_milk",
    "deep_lagoon",
    "plum_haze",
    "apricot_dusk",
    "pistachio_cream",
    "pearl_linen",
]
DEFAULT_THEME = "pearl_linen"
POWER_DOMAINS = ["media_player", "switch", "input_boolean", "light"]


UNAVAILABLE = ("unavailable", "unknown")
LEGACY_DOMAIN = "maestro_cards"
LEGACY_KEYS = ("player_theme", "multiroom", "players", "power")


def _legacy(hass: HomeAssistant) -> dict[str, Any]:
    old = hass.config_entries.async_entries(LEGACY_DOMAIN)
    o = old[0].options if old else {}
    return {k: o[k] for k in LEGACY_KEYS if k in o}


def _theme(value: Any) -> str:
    return value if value in THEMES else DEFAULT_THEME


def _name(hass: HomeAssistant, entity_id: str, fallback: str | None = None) -> str:
    state = hass.states.get(entity_id)
    return (state.attributes.get("friendly_name") if state else None) or fallback or entity_id


def _available(hass: HomeAssistant, entity_id: str) -> bool:
    state = hass.states.get(entity_id)
    return state is not None and state.state not in UNAVAILABLE


def ma_players(hass: HomeAssistant) -> list[tuple[str, str]]:
    reg = er.async_get(hass)
    found = []
    for ent in reg.entities.values():
        if ent.platform != "music_assistant" or ent.domain != "media_player" or ent.disabled_by:
            continue
        found.append((ent.entity_id, _name(hass, ent.entity_id, ent.name or ent.original_name)))
    return sorted(found, key=lambda p: (not _available(hass, p[0]), p[1].lower()))


def _options(hass: HomeAssistant, items: list[tuple[str, str]]) -> list[selector.SelectOptionDict]:
    return [
        selector.SelectOptionDict(value=eid, label=name if _available(hass, eid) else f"{name} (unavailable)")
        for eid, name in items
    ]


class MAestroPlayerConfigFlow(ConfigFlow, domain=DOMAIN):

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title="MAestro Player", data={}, options=_legacy(self.hass))
        return self.async_show_form(step_id="user")

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return MAestroPlayerOptionsFlow()


class MAestroPlayerOptionsFlow(OptionsFlow):

    def __init__(self) -> None:
        self._opts: dict[str, Any] = {}

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            self._opts = {**self.config_entry.options, **user_input}
            return await self.async_step_power()
        o = self.config_entry.options
        players = ma_players(self.hass)
        found_p = [eid for eid, _ in players]
        default_p = [e for e in o.get("players", []) if e in found_p] or [e for e in found_p if _available(self.hass, e)]
        schema = vol.Schema(
            {
                vol.Optional("player_theme", default=_theme(o.get("player_theme"))): selector.SelectSelector(
                    selector.SelectSelectorConfig(options=THEMES, translation_key="theme", mode=selector.SelectSelectorMode.DROPDOWN)
                ),
                vol.Optional("multiroom", default=o.get("multiroom", True)): selector.BooleanSelector(),
                vol.Optional("players", default=default_p): selector.SelectSelector(
                    selector.SelectSelectorConfig(options=_options(self.hass, players), multiple=True, mode=selector.SelectSelectorMode.LIST)
                ),
            }
        )
        return self.async_show_form(
            step_id="init",
            data_schema=schema,
            description_placeholders={"players": str(len(players))},
        )
    async def async_step_power(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        chosen = self._opts.get("players") or []
        players = [(eid, name) for eid, name in ma_players(self.hass) if not chosen or eid in chosen]
        if user_input is not None or not players:
            power = {eid: user_input[name] for eid, name in players if user_input and user_input.get(name)}
            return self.async_create_entry(data={**self._opts, "power": power})
        current = self.config_entry.options.get("power", {})
        schema = vol.Schema(
            {
                vol.Optional(name, description={"suggested_value": current.get(eid)}): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain=POWER_DOMAINS)
                )
                for eid, name in players
            }
        )
        return self.async_show_form(step_id="power", data_schema=schema)
