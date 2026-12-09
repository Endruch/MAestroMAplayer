from __future__ import annotations

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from . import dsp, group, info, library, playback, queue
from .const import DOMAIN


@callback
def async_register_player(hass: HomeAssistant) -> None:
    if hass.data.get(f"{DOMAIN}_player"):
        return
    hass.data[f"{DOMAIN}_player"] = True
    for module in (dsp, queue, info, library, playback, group):
        for command in module.COMMANDS:
            websocket_api.async_register_command(hass, command)
