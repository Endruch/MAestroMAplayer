from __future__ import annotations

import asyncio
import logging
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN
from .helpers import check, is_playing, members, name, resolve, run, service, settle, wake

_LOGGER = logging.getLogger(__name__)


async def reset_stream(mass: Any, player_id: str) -> None:
    for command in ("player_queues/stop", "player_queues/clear"):
        try:
            await mass.send_command(command, queue_id=player_id)
        except Exception as err:
            _LOGGER.debug("%s for %s failed: %s", command, player_id, err)


async def _detach(hass: HomeAssistant, entity_id: str) -> None:
    group = members(hass, entity_id)
    if not group:
        return
    targets = [x for x in group if x != entity_id] if group[0] == entity_id else [entity_id]
    for t in targets:
        await service(hass, "unjoin", t)
    await settle(lambda: not members(hass, entity_id))


async def _join(hass: HomeAssistant, leader: str, joining: list[str]) -> None:
    missing = joining
    for step in range(3):
        await service(hass, "join", leader, group_members=missing)
        if await settle(lambda: all(x in members(hass, leader) for x in joining), 4.0):
            return
        missing = [x for x in joining if x not in members(hass, leader)]
        await asyncio.sleep(1.0 + step)
    names = ", ".join(name(hass, x) for x in missing)
    raise HomeAssistantError(
        f"Music Assistant refused to group {names} with {name(hass, leader)}: "
        "it only syncs players of the same type, e.g. AirPlay with AirPlay"
    )


async def _leave(hass: HomeAssistant, mass: Any, group: list[str], entity_id: str) -> list[str]:
    rest = [x for x in group if x != entity_id]
    if entity_id != group[0]:
        await service(hass, "unjoin", entity_id)
        await settle(lambda: entity_id not in members(hass, rest[0]))
        await reset_stream(mass, resolve(hass, entity_id)[1])
        return rest
    playing = is_playing(hass, entity_id)
    await _detach(hass, entity_id)
    await service(hass, "transfer_queue", rest[0], domain="music_assistant", source_player=entity_id, auto_play=playing)
    if playing:
        await settle(lambda: getattr(hass.states.get(rest[0]), "state", None) == "playing")
    if len(rest) > 1:
        await _join(hass, rest[0], rest[1:])
    return rest


async def _regroup(hass: HomeAssistant, entity_id: str, add_ids: list[str], remove_ids: list[str]) -> dict:
    mass, _ = resolve(hass, entity_id)
    group = members(hass, entity_id) or [entity_id]
    for t in remove_ids:
        if t in group and len(group) > 1:
            group = await _leave(hass, mass, group, t)
    add = [x for x in dict.fromkeys(add_ids) if x not in group]
    if not add:
        return {"group": group}
    source = next((x for x in add if is_playing(hass, x)), None)
    if source and not any(is_playing(hass, x) for x in group):
        await _detach(hass, group[0])
        joining = [*group, *add]
        group = members(hass, source) or [source]
        add = [x for x in joining if x not in group]
    for t in add:
        other = members(hass, t)
        if other:
            await _leave(hass, mass, other, t)
        await reset_stream(mass, resolve(hass, t)[1])
    await _join(hass, group[0], add)
    return {"group": members(hass, group[0]) or group}


async def regroup(hass: HomeAssistant, entity_id: str, add_ids: list[str], remove_ids: list[str]) -> dict:
    async with hass.data.setdefault(f"{DOMAIN}_group_lock", asyncio.Lock()):
        return await _regroup(hass, entity_id, add_ids, remove_ids)


def changes(hass: HomeAssistant, entity_id: str, room: str | None) -> tuple[list[str], list[str]]:
    group = members(hass, entity_id)
    if room is None:
        return [], group[1:] if group[:1] == [entity_id] else group and [entity_id]
    if room == entity_id or room in group:
        return [], group and [room]
    return [room], []


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/group",
        vol.Required("entity_id"): cv.entity_id,
        vol.Optional("room"): cv.entity_id,
        vol.Optional("power", default={}): {cv.entity_id: cv.entity_id},
    }
)
@websocket_api.async_response
async def ws_group(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        add, remove = changes(hass, entity_id, msg.get("room"))
        named = {entity_id, *add, *remove}
        for t in named | {m for x in named for m in members(hass, x)}:
            check(connection, t, POLICY_CONTROL)
            resolve(hass, t)
        wakes = [pe for t, pe in msg["power"].items() if add and t in (entity_id, *add)]
        for pe in wakes:
            check(connection, pe, POLICY_CONTROL)
        for pe in wakes:
            await wake(hass, pe)
        return await regroup(hass, entity_id, add, remove)

    await run(connection, msg, _do())


COMMANDS = (ws_group,)
