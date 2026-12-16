from __future__ import annotations

import logging
import time
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv

from .helpers import (
    UNPLAYABLE,
    get_queue,
    is_live,
    item_uri,
    members,
    plain,
    queue_items,
    run,
    service,
    station,
    target,
    uri_type,
    val,
)

_LOGGER = logging.getLogger(__name__)
_STALE_RADIO = 600
_STALE_TRACK = 3600
_BROWSE_LIMIT = 500
_FOLDER_DEPTH = 6
_SNAPSHOT_MAX = 1000
_UNPLAYABLE_HINTS = ("invalid", "nothing to play")
_QUEUED_TYPES = ("radio", "playlist")


async def _replace(mass: Any, qid: str, media: str) -> dict:
    await mass.send_command("player_queues/play_media", queue_id=qid, media=media, option="replace")
    return {"action": "station"}


async def _restart(mass: Any, qid: str, index: int, seek: int, count: int, radio: str | None) -> dict:
    try:
        await mass.send_command("player_queues/play_index", queue_id=qid, index=index, seek_position=seek)
        return {"action": "restart"}
    except Exception as err:
        _LOGGER.warning("Restarting %s at item %s failed: %s", qid, index, err)
        failure = err
    if radio:
        try:
            return await _replace(mass, qid, radio)
        except Exception as err:
            failure = err
    for nxt in range(index + 1, min(count, index + 4)):
        try:
            await mass.send_command("player_queues/play_index", queue_id=qid, index=nxt)
            return {"action": "skip", "index": nxt}
        except Exception as err:
            failure = err
    raise HomeAssistantError(UNPLAYABLE) from failure


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/resume", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_resume(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        mass, _pid, qid = target(hass, connection, entity_id, POLICY_CONTROL)
        queue = await get_queue(mass, qid)
        if val(queue.get("state")) == "playing":
            await mass.send_command("player_queues/pause", queue_id=qid)
            for member in members(hass, entity_id):
                state = hass.states.get(member)
                if state and state.state == "playing" and state.attributes.get("active_queue") != qid:
                    await service(hass, "media_pause", member)
            return {"action": "pause"}
        radio = station(queue)
        count = int(queue.get("items") or 0)
        index = queue.get("current_index")
        if index is None and count:
            return await _restart(mass, qid, 0, 0, count, radio)
        if not count:
            if not radio:
                raise HomeAssistantError("Nothing to play")
            return await _replace(mass, qid, radio)
        live = is_live(plain(queue.get("current_item")) or {})
        updated = float(queue.get("elapsed_time_last_updated") or 0)
        idle = time.time() - updated if updated else float("inf")
        if queue.get("is_dynamic") and radio and idle > _STALE_RADIO:
            return await _replace(mass, qid, radio)
        seek = 0 if live else int(queue.get("elapsed_time") or 0)
        if not live and idle <= _STALE_TRACK:
            try:
                await mass.send_command("player_queues/resume", queue_id=qid)
                return {"action": "resume"}
            except Exception as err:
                _LOGGER.debug("Resume of %s failed, restarting the stream: %s", qid, err)
        return await _restart(mass, qid, index, seek, count, radio)

    await run(connection, msg, _do())


async def _play_media(mass: Any, context: Any, qid: str, media: Any, option: str | None) -> None:
    try:
        from homeassistant.components.music_assistant.helpers import user_from_context
        from music_assistant_models.enums import QueueOption

        user = user_from_context(context)
        if user is not None:
            await mass.player_queues.play_media(qid, media=media, option=QueueOption(option) if option else None, user=user)
            return
    except (ImportError, AttributeError, TypeError):
        pass
    extra = {"option": option} if option else {}
    await mass.send_command("player_queues/play_media", queue_id=qid, media=media, **extra)


def _default_option(media: Any) -> str | None:
    return None if isinstance(media, str) and uri_type(media) in _QUEUED_TYPES else "replace"


async def _folder_tracks(mass: Any, path: str) -> list[str]:
    uris: list[str] = []
    pending = [(path, 0)]
    while pending and len(uris) < _BROWSE_LIMIT:
        current, depth = pending.pop(0)
        try:
            raw = await mass.send_command("music/browse", path=current)
        except Exception as err:
            _LOGGER.debug("Could not browse %s: %s", current, err)
            continue
        folders = []
        for obj in raw or []:
            obj = plain(obj) or {}
            kind = val(obj.get("media_type"))
            if kind == "folder":
                sub = obj.get("path")
                if depth < _FOLDER_DEPTH and sub and obj.get("name") != ".." and sub != current and sub.startswith(path):
                    folders.append((sub, depth + 1))
            elif kind == "track" and obj.get("uri"):
                uris.append(obj["uri"])
        pending[:0] = folders
    return uris[:_BROWSE_LIMIT]


async def _snapshot(mass: Any, qid: str) -> tuple[dict, list[dict]] | None:
    try:
        queue = await get_queue(mass, qid)
        count = int(queue.get("items") or 0)
        if not count or count > _SNAPSHOT_MAX:
            return None
        return queue, await queue_items(mass, qid, count + 10)
    except Exception as err:
        _LOGGER.debug("Could not snapshot queue %s: %s", qid, err)
        return None


async def _restore(mass: Any, qid: str, queue: dict, items: list[dict]) -> None:
    uris = [u for u in (item_uri(qi) for qi in items) if u]
    current = queue.get("current_index")
    index = current if isinstance(current, int) and current < len(uris) else 0
    live = is_live(plain(queue.get("current_item")) or {})
    try:
        await mass.send_command("player_queues/clear", queue_id=qid)
        if not uris:
            return
        if val(queue.get("state")) == "playing":
            await mass.send_command("player_queues/play_media", queue_id=qid, media=uris, option="add")
            seek = 0 if live else int(queue.get("elapsed_time") or 0)
            await mass.send_command("player_queues/play_index", queue_id=qid, index=index, seek_position=seek)
        else:
            await mass.send_command("player_queues/play_media", queue_id=qid, media=uris[index:], option="add")
    except Exception as err:
        _LOGGER.warning("Could not restore queue %s after a failed start: %s", qid, err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/play",
        vol.Required("entity_id"): cv.entity_id,
        vol.Exclusive("media", "source"): vol.Any(str, [str]),
        vol.Exclusive("folder", "source"): str,
        vol.Optional("option"): vol.In(["play", "replace", "next", "replace_next", "add"]),
        vol.Optional("start", default=0): vol.All(int, vol.Range(min=0)),
    }
)
@websocket_api.async_response
async def ws_play(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_CONTROL)
        media = await _folder_tracks(mass, msg["folder"]) if "folder" in msg else msg.get("media")
        if not media:
            raise HomeAssistantError("Nothing to play")
        if isinstance(media, list) and 0 < msg.get("start", 0) < len(media):
            media = media[msg["start"]:] + media[:msg["start"]]
        option = msg.get("option") or _default_option(media)
        snapshot = await _snapshot(mass, qid) if option in (None, "play", "replace") else None
        try:
            await _play_media(mass, connection.context(msg), qid, media, option)
        except Exception as err:
            if snapshot:
                await _restore(mass, qid, *snapshot)
            if any(hint in str(err).lower() for hint in _UNPLAYABLE_HINTS):
                raise HomeAssistantError(UNPLAYABLE) from err
            raise
        return {"ok": True}

    await run(connection, msg, _do())


COMMANDS = (ws_resume, ws_play)
