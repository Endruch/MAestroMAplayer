from __future__ import annotations

import asyncio
import random
import time
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN
from .helpers import check, get_queue, group_targets, members, playing_entity, run, service, target, val

DYNAMIC = "Shuffle and repeat are not available in radio mode"
_REPEAT = ("off", "all", "one")
_LEVEL_TTL = 3.0


def _lead(hass: HomeAssistant, connection, entity_id: str) -> str:
    check(connection, entity_id, POLICY_CONTROL)
    lead = playing_entity(hass, entity_id)
    check(connection, lead, POLICY_CONTROL)
    return lead


def _attrs(hass: HomeAssistant, entity_id: str) -> dict[str, Any]:
    state = hass.states.get(entity_id)
    if state is None:
        raise HomeAssistantError(f"{entity_id} not found")
    return dict(state.attributes)


def _level(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _volume_targets(hass: HomeAssistant, entity_id: str, level: float, sync_group: bool) -> dict[str, float]:
    sent = hass.data.setdefault(f"{DOMAIN}_levels", {})
    now = time.monotonic()

    def current(target_id: str) -> float | None:
        raw, at = sent.get(target_id, (None, 0.0))
        if raw is not None and now - at < _LEVEL_TTL:
            return raw
        state = hass.states.get(target_id)
        return _level(state.attributes.get("volume_level")) if state else None

    delta = level - (current(entity_id) or 0)
    targets = {entity_id: level}
    if sync_group:
        for member in members(hass, entity_id):
            own = current(member)
            if member != entity_id and own is not None:
                targets[member] = own + delta
    sent.update({target_id: (raw, now) for target_id, raw in targets.items()})
    return targets


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/next", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_next(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_CONTROL)
        lead = _lead(hass, connection, msg["entity_id"])
        queue = await get_queue(mass, qid)
        count = int(queue.get("items") or 0)
        idx = queue.get("current_index")
        at_end = idx is not None and count > 1 and idx >= count - 1
        if queue.get("shuffle_enabled") and not queue.get("is_dynamic") and val(queue.get("repeat_mode")) != "one" and at_end:
            pick = random.choice([i for i in range(count) if i != idx])
            await mass.send_command("player_queues/play_index", queue_id=qid, index=pick)
            return {"index": pick, "random": True}
        await service(hass, "media_next_track", lead)
        return {"random": False}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/previous", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_previous(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        await service(hass, "media_previous_track", _lead(hass, connection, msg["entity_id"]))
        return {"ok": True}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/seek",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("position"): vol.All(vol.Coerce(float), vol.Range(min=0)),
    }
)
@websocket_api.async_response
async def ws_seek(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        await service(hass, "media_seek", _lead(hass, connection, msg["entity_id"]), seek_position=round(msg["position"]))
        return {"ok": True}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/mode",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("mode"): vol.In(["shuffle", "repeat"]),
    }
)
@websocket_api.async_response
async def ws_mode(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_CONTROL)
        lead = _lead(hass, connection, msg["entity_id"])
        if (await get_queue(mass, qid)).get("is_dynamic"):
            raise HomeAssistantError(DYNAMIC)
        attrs = _attrs(hass, lead)
        if msg["mode"] == "shuffle":
            shuffle = not attrs.get("shuffle")
            await service(hass, "shuffle_set", lead, shuffle=shuffle)
            return {"shuffle": shuffle}
        cur = attrs.get("repeat") if attrs.get("repeat") in _REPEAT else "off"
        repeat = _REPEAT[(_REPEAT.index(cur) + 1) % len(_REPEAT)]
        await service(hass, "repeat_set", lead, repeat=repeat)
        return {"repeat": repeat}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/volume",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("volume_level"): vol.All(vol.Coerce(float), vol.Range(min=0, max=1)),
        vol.Optional("sync_group", default=False): bool,
    }
)
@websocket_api.async_response
async def ws_volume(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        check(connection, entity_id, POLICY_CONTROL)
        _attrs(hass, entity_id)
        if msg["sync_group"]:
            for member in members(hass, entity_id):
                check(connection, member, POLICY_CONTROL)
        level = round(msg["volume_level"], 2)
        targets = _volume_targets(hass, entity_id, level, msg["sync_group"])
        try:
            await asyncio.gather(*(
                service(hass, "volume_set", target_id, volume_level=round(min(1.0, max(0.0, raw)), 2))
                for target_id, raw in targets.items()
            ))
        except Exception:
            for target_id in targets:
                hass.data[f"{DOMAIN}_levels"].pop(target_id, None)
            raise
        return {"volume_level": level}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/mute",
        vol.Required("entity_id"): cv.entity_id,
        vol.Optional("group", default=True): bool,
    }
)
@websocket_api.async_response
async def ws_mute(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        ids = [i for i in (group_targets(hass, entity_id) if msg["group"] else [entity_id]) if hass.states.get(i)]
        if not ids:
            raise HomeAssistantError(f"{entity_id} not found")
        for i in ids:
            check(connection, i, POLICY_CONTROL)
        mute = not all(hass.states.get(i).attributes.get("is_volume_muted") for i in ids)
        await asyncio.gather(*(service(hass, "volume_mute", i, is_volume_muted=mute) for i in ids))
        return {"mute": mute}

    await run(connection, msg, _do())


COMMANDS = (ws_next, ws_previous, ws_seek, ws_mode, ws_volume, ws_mute)
