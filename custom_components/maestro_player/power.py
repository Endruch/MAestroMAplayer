from __future__ import annotations

import asyncio
import logging
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv

from .group import regroup
from .helpers import check, is_playing, members, run, service, switch, wake

_LOGGER = logging.getLogger(__name__)
_SILENCE = 3.0


async def _silence(hass: HomeAssistant, entity_id: str) -> None:
    if members(hass, entity_id):
        await regroup(hass, entity_id, [], [entity_id])
    elif is_playing(hass, entity_id):
        await service(hass, "media_pause", entity_id)


def _report(entity_id: str):
    def done(task: asyncio.Task) -> None:
        if not task.cancelled() and (err := task.exception()):
            _LOGGER.warning("Could not silence %s before power off: %s", entity_id, err)

    return done


async def power_off(hass: HomeAssistant, entity_id: str, power_entity: str) -> None:
    task = hass.async_create_task(_silence(hass, entity_id))
    task.add_done_callback(_report(entity_id))
    await asyncio.wait([task], timeout=_SILENCE)
    await switch(hass, power_entity, False)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/power",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("power_entity"): cv.entity_id,
        vol.Required("on"): bool,
    }
)
@websocket_api.async_response
async def ws_power(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id, power_entity = msg["entity_id"], msg["power_entity"]
        check(connection, entity_id, POLICY_CONTROL)
        check(connection, power_entity, POLICY_CONTROL)
        if msg["on"]:
            await wake(hass, power_entity)
        else:
            await power_off(hass, entity_id, power_entity)
        return {"on": msg["on"]}

    await run(connection, msg, _do())


COMMANDS = (ws_power,)
