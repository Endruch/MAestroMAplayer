from __future__ import annotations

import asyncio
import logging
import random
import re
import time
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers import config_validation as cv, entity_registry as er

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)
_STALE_RADIO = 600
_STALE_TRACK = 3600
_UNPLAYABLE = "Music Assistant could not start this stream: it may be offline or unavailable in your region"
_UNSUPPORTED = "This Music Assistant version is not supported by MAestro Player: update MAestro Player"


@callback
def async_register_player(hass: HomeAssistant) -> None:
    if hass.data.get(f"{DOMAIN}_player"):
        return
    hass.data[f"{DOMAIN}_player"] = True
    websocket_api.async_register_command(hass, ws_dsp_get)
    websocket_api.async_register_command(hass, ws_dsp_save)
    websocket_api.async_register_command(hass, ws_queue_get)
    websocket_api.async_register_command(hass, ws_queue_next)
    websocket_api.async_register_command(hass, ws_media_info)
    websocket_api.async_register_command(hass, ws_providers)
    websocket_api.async_register_command(hass, ws_browse)
    websocket_api.async_register_command(hass, ws_favorite)
    websocket_api.async_register_command(hass, ws_waveform)
    websocket_api.async_register_command(hass, ws_history)
    websocket_api.async_register_command(hass, ws_search)
    websocket_api.async_register_command(hass, ws_queue_items)
    websocket_api.async_register_command(hass, ws_queue_action)
    websocket_api.async_register_command(hass, ws_play)
    websocket_api.async_register_command(hass, ws_resume)
    websocket_api.async_register_command(hass, ws_group)


def _check(connection: websocket_api.ActiveConnection, entity_id: str, policy: str) -> None:
    if not connection.user.permissions.check_entity(entity_id, policy):
        raise Unauthorized(entity_id=entity_id)


def _resolve(hass: HomeAssistant, entity_id: str) -> tuple[Any, str]:
    ent = er.async_get(hass).async_get(entity_id)
    if ent is None or ent.platform != "music_assistant" or not ent.config_entry_id:
        raise HomeAssistantError(f"{entity_id} is not a Music Assistant player")
    entry = hass.config_entries.async_get_entry(ent.config_entry_id)
    mass = getattr(getattr(entry, "runtime_data", None), "mass", None)
    if mass is None:
        raise HomeAssistantError("Music Assistant is not loaded")
    return mass, ent.unique_id


def _queue_id(hass: HomeAssistant, entity_id: str, player_id: str) -> str:
    state = hass.states.get(entity_id)
    return (state.attributes.get("active_queue") if state else None) or player_id


def _source_name(mass: Any, item: Any) -> str | None:
    item = _plain(item) or {}
    details = item.get("streamdetails") or {}
    media = item.get("media_item") or {}
    instance = details.get("provider")
    if not instance:
        instance = media.get("provider")
        if instance in (None, "library"):
            maps = media.get("provider_mappings") or []
            instance = next((m.get("provider_instance") for m in maps if isinstance(m, dict) and m.get("provider_instance")), None)
    if not instance or instance == "library":
        return None
    for prov in getattr(mass, "providers", None) or []:
        if instance in (prov.instance_id, prov.domain):
            return prov.name or prov.domain
    return instance.split("--")[0].replace("_", " ").title()


def _plain(value: Any) -> Any:
    if hasattr(value, "to_dict"):
        return value.to_dict()
    return value


async def _run(connection, msg, coro) -> None:
    try:
        result = await coro
    except Unauthorized:
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed for this player")
        return
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "music_assistant_error", str(err))
        return
    except (AttributeError, ImportError, KeyError, TypeError) as err:
        _LOGGER.warning("%s failed, Music Assistant API changed: %r", msg.get("type"), err)
        connection.send_error(msg["id"], "music_assistant_unsupported", _UNSUPPORTED)
        return
    except Exception as err:
        text = str(err) or type(err).__name__
        if "command" in text.lower() and ("invalid" in text.lower() or "unknown" in text.lower() or "not found" in text.lower()):
            _LOGGER.warning("%s failed, Music Assistant API changed: %s", msg.get("type"), text)
            text = _UNSUPPORTED
        connection.send_error(msg["id"], "music_assistant_error", text)
        return
    connection.send_result(msg["id"], _plain(result))


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/dsp/get", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_dsp_get(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, player_id = _resolve(hass, msg["entity_id"])
        return await mass.send_command("config/players/dsp/get", player_id=player_id)

    await _run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/dsp/save",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("config"): dict,
    }
)
@websocket_api.async_response
async def ws_dsp_save(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        targets = [entity_id, *(m for m in _members(hass, entity_id) if m != entity_id)]
        for target in targets:
            _check(connection, target, POLICY_CONTROL)
        resolved = [_resolve(hass, target) for target in targets]
        results = await asyncio.gather(
            *(mass.send_command("config/players/dsp/save", player_id=pid, config=msg["config"]) for mass, pid in resolved),
            return_exceptions=True,
        )
        if isinstance(results[0], Exception):
            raise results[0]
        for target, result in zip(targets[1:], results[1:]):
            if isinstance(result, Exception):
                _LOGGER.warning("Could not apply DSP to %s: %s", target, result)
        return results[0]

    await _run(connection, msg, _do())


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/get", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_queue_get(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, player_id = _resolve(hass, msg["entity_id"])
        _watch_queues(hass, mass)
        queue_id = _queue_id(hass, _playing_entity(hass, msg["entity_id"]), player_id)
        queue = await mass.send_command("player_queues/get", queue_id=queue_id)
        queue = _plain(queue) or {}
        return {
            "source": _source_name(mass, queue.get("current_item")),
            "queue_id": queue.get("queue_id", queue_id),
            "is_dynamic": bool(queue.get("is_dynamic")),
            "station": _station(queue),
            "items": int(queue.get("items") or 0),
            "elapsed_time": queue.get("elapsed_time"),
            "elapsed_time_last_updated": queue.get("elapsed_time_last_updated"),
            "state": _val(queue.get("state")),
        }

    await _run(connection, msg, _do())



def _station(queue: dict) -> str | None:
    if not queue.get("is_dynamic"):
        return None
    for src in (_plain(x) or {} for x in queue.get("sources") or []):
        if src.get("uri") and _val(src.get("media_type")) in ("radio", "playlist"):
            return src["uri"]
    return None


def _members(hass: HomeAssistant, entity_id: str) -> list[str]:
    state = hass.states.get(entity_id)
    group = list((state.attributes.get("group_members") if state else None) or [])
    return group if len(group) > 1 else []


async def _service(hass: HomeAssistant, service: str, entity_id: str, domain: str = "media_player", **data: Any) -> None:
    await hass.services.async_call(domain, service, {"entity_id": entity_id, **data}, blocking=True)


async def _reset_stream(mass: Any, player_id: str) -> None:
    for command in ("player_queues/stop", "player_queues/clear"):
        try:
            await mass.send_command(command, queue_id=player_id)
        except Exception as err:
            _LOGGER.debug("%s for %s failed: %s", command, player_id, err)


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/resume", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_resume(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        _check(connection, entity_id, POLICY_CONTROL)
        mass, player_id = _resolve(hass, entity_id)
        queue_id = _queue_id(hass, _playing_entity(hass, entity_id), player_id)
        queue = _plain(await mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        if _val(queue.get("state")) == "playing":
            await mass.send_command("player_queues/pause", queue_id=queue_id)
            for member in _members(hass, entity_id):
                state = hass.states.get(member)
                if state and state.state == "playing" and state.attributes.get("active_queue") != queue_id:
                    await _service(hass, "media_pause", member)
            return {"action": "pause"}
        station = _station(queue)
        index = queue.get("current_index")
        if index is None and queue.get("items"):
            return await _restart(mass, queue_id, 0, 0, int(queue.get("items") or 0), station)
        if not queue.get("items"):
            if not station:
                raise HomeAssistantError("Nothing to play")
            await mass.send_command("player_queues/play_media", queue_id=queue_id, media=station, option="replace")
            return {"action": "station"}
        item = _plain(queue.get("current_item")) or {}
        media = _plain(item.get("media_item")) or {}
        live = not item.get("duration") or _val(media.get("media_type")) == "radio"
        updated = float(queue.get("elapsed_time_last_updated") or 0)
        idle = time.time() - updated if updated else float("inf")
        if queue.get("is_dynamic") and station and idle > _STALE_RADIO:
            await mass.send_command("player_queues/play_media", queue_id=queue_id, media=station, option="replace")
            return {"action": "station"}
        seek = 0 if live else int(queue.get("elapsed_time") or 0)
        if not live and idle <= _STALE_TRACK:
            try:
                await mass.send_command("player_queues/resume", queue_id=queue_id)
                return {"action": "resume"}
            except Exception as err:
                _LOGGER.debug("Resume of %s failed, restarting the stream: %s", queue_id, err)
        return await _restart(mass, queue_id, index, seek, int(queue.get("items") or 0), station)

    await _run(connection, msg, _do())


async def _restart(mass: Any, queue_id: str, index: int, seek: int, count: int, station: str | None) -> dict:
    try:
        await mass.send_command("player_queues/play_index", queue_id=queue_id, index=index, seek_position=seek)
        return {"action": "restart"}
    except Exception as err:
        _LOGGER.warning("Restarting %s at item %s failed: %s", queue_id, index, err)
        failure = err
    if station:
        try:
            await mass.send_command("player_queues/play_media", queue_id=queue_id, media=station, option="replace")
            return {"action": "station"}
        except Exception as err:
            failure = err
    for nxt in range(index + 1, min(count, index + 4)):
        try:
            await mass.send_command("player_queues/play_index", queue_id=queue_id, index=nxt)
            return {"action": "skip", "index": nxt}
        except Exception as err:
            failure = err
    raise HomeAssistantError(_UNPLAYABLE) from failure


async def _settle(check, timeout: float = 8.0) -> bool:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if check():
            return True
        await asyncio.sleep(0.25)
    return False


async def _detach(hass: HomeAssistant, entity_id: str) -> None:
    group = _members(hass, entity_id)
    if not group:
        return
    targets = [x for x in group if x != entity_id] if group[0] == entity_id else [entity_id]
    for target in targets:
        await _service(hass, "unjoin", target)
    await _settle(lambda: not _members(hass, entity_id))


async def _leave(hass: HomeAssistant, mass: Any, group: list[str], entity_id: str) -> list[str]:
    rest = [x for x in group if x != entity_id]
    if entity_id != group[0]:
        await _service(hass, "unjoin", entity_id)
        await _settle(lambda: entity_id not in _members(hass, rest[0]))
        await _reset_stream(mass, _resolve(hass, entity_id)[1])
        return rest
    playing = _playing(hass, entity_id)
    await _detach(hass, entity_id)
    await _service(
        hass, "transfer_queue", rest[0], domain="music_assistant", source_player=entity_id, auto_play=playing
    )
    if playing:
        await _settle(lambda: getattr(hass.states.get(rest[0]), "state", None) == "playing")
    if len(rest) > 1:
        await _join(hass, rest[0], rest[1:])
    return rest


def _playing(hass: HomeAssistant, entity_id: str) -> bool:
    state = hass.states.get(entity_id)
    return bool(state and state.state in ("playing", "buffering"))


def _name(hass: HomeAssistant, entity_id: str) -> str:
    state = hass.states.get(entity_id)
    return (state.attributes.get("friendly_name") if state else None) or entity_id


async def _join(hass: HomeAssistant, leader: str, members: list[str]) -> None:
    missing = members
    for attempt in range(3):
        await _service(hass, "join", leader, group_members=missing)
        if await _settle(lambda: all(x in _members(hass, leader) for x in members), 4.0):
            return
        missing = [x for x in members if x not in _members(hass, leader)]
        await asyncio.sleep(1.0 + attempt)
    names = ", ".join(_name(hass, x) for x in missing)
    raise HomeAssistantError(f"Music Assistant refused to group {names} with {_name(hass, leader)}")


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/group",
        vol.Required("entity_id"): cv.entity_id,
        vol.Optional("add", default=[]): [cv.entity_id],
        vol.Optional("remove", default=[]): [cv.entity_id],
    }
)
@websocket_api.async_response
async def ws_group(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        named = {entity_id, *msg["add"], *msg["remove"]}
        for target in named | {m for x in named for m in _members(hass, x)}:
            _check(connection, target, POLICY_CONTROL)
            _resolve(hass, target)
        async with hass.data.setdefault(f"{DOMAIN}_group_lock", asyncio.Lock()):
            return await _regroup(hass, entity_id, msg["add"], msg["remove"])

    await _run(connection, msg, _do())


async def _regroup(hass: HomeAssistant, entity_id: str, add_ids: list[str], remove_ids: list[str]) -> dict:
    mass, _ = _resolve(hass, entity_id)
    group = _members(hass, entity_id) or [entity_id]
    for target in remove_ids:
        if target in group and len(group) > 1:
            group = await _leave(hass, mass, group, target)
    add = [x for x in dict.fromkeys(add_ids) if x not in group]
    if not add:
        return {"group": group}
    source = next((x for x in add if _playing(hass, x)), None)
    if len(group) == 1 and not _playing(hass, group[0]) and source:
        group = _members(hass, source) or [source]
        add = [entity_id, *(x for x in add if x not in group)]
    for target in add:
        other = _members(hass, target)
        if other:
            await _leave(hass, mass, other, target)
        await _reset_stream(mass, _resolve(hass, target)[1])
    await _join(hass, group[0], add)
    return {"group": _members(hass, group[0]) or group}


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/next", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_queue_next(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_CONTROL)
        mass, player_id = _resolve(hass, msg["entity_id"])
        queue_id = _queue_id(hass, _playing_entity(hass, msg["entity_id"]), player_id)
        queue = _plain(await mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        count = int(queue.get("items") or 0)
        idx = queue.get("current_index")
        at_end = idx is not None and count > 1 and idx >= count - 1
        if (
            queue.get("shuffle_enabled")
            and not queue.get("is_dynamic")
            and _val(queue.get("repeat_mode")) != "one"
            and at_end
        ):
            target = random.choice([i for i in range(count) if i != idx])
            await mass.send_command("player_queues/play_index", queue_id=queue_id, index=target)
            return {"index": target, "random": True}
        return {"random": False}

    await _run(connection, msg, _do())

def _image(item: dict | None) -> str | None:
    for img in ((item or {}).get("metadata") or {}).get("images") or []:
        if img.get("type") in ("thumb", "front", None) and img.get("path", "").startswith("http"):
            return img["path"]
    return None


async def _try(coro):
    try:
        return _plain(await coro)
    except Exception:
        return None


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/media/info", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_media_info(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, _player_id = _resolve(hass, msg["entity_id"])
        uri = _playing_uri(hass, msg["entity_id"])
        if not uri or "://" not in uri:
            return {"uri": uri}
        track = await _try(mass.send_command("music/item_by_uri", uri=uri)) or {}
        meta = track.get("metadata") or {}
        info: dict[str, Any] = {
            "uri": uri,
            "media_type": track.get("media_type"),
            "title": track.get("name"),
            "image": _image(track),
            "track_description": meta.get("description"),
            "genres": list(meta.get("genres") or []),
            "links": [l for l in (meta.get("links") or []) if isinstance(l, dict) and l.get("url")],
        }
        artists = track.get("artists") or []
        album_ref = track.get("album")
        artist_uri = artists[0].get("uri") if artists and isinstance(artists[0], dict) else None
        album_uri = album_ref.get("uri") if isinstance(album_ref, dict) else None

        async def _none():
            return None

        lyrics, artist, album = await asyncio.gather(
            _try(mass.send_command("metadata/get_track_lyrics", track=track)) if track.get("media_type") == "track" else _none(),
            _try(mass.send_command("music/item_by_uri", uri=artist_uri)) if artist_uri else _none(),
            _try(mass.send_command("music/item_by_uri", uri=album_uri)) if album_uri else _none(),
        )
        if track.get("media_type") == "track":
            if isinstance(lyrics, (list, tuple)):
                info["lyrics"], info["lrc_lyrics"] = (list(lyrics) + [None, None])[:2]
            elif isinstance(lyrics, str):
                info["lyrics"] = lyrics
            info["lyrics"] = info.get("lyrics") or meta.get("lyrics")
            info["lrc_lyrics"] = info.get("lrc_lyrics") or meta.get("lrc_lyrics")
        if artist_uri:
            artist = artist or {}
            am = artist.get("metadata") or {}
            info["artist"] = artist.get("name") or artists[0].get("name")
            info["artist_description"] = am.get("description")
            info["artist_image"] = _image(artist)
            if not info["genres"]:
                info["genres"] = list(am.get("genres") or [])
            info["links"] = info["links"] or [l for l in (am.get("links") or []) if isinstance(l, dict) and l.get("url")]
        if album_uri:
            album = album or {}
            alm = album.get("metadata") or {}
            info["album"] = album.get("name") or album_ref.get("name")
            info["year"] = album.get("year")
            info["album_description"] = alm.get("description")
            info["album_review"] = alm.get("review")
            info["label"] = alm.get("label")
            info["image"] = info["image"] or _image(album)
        info["genres"] = info["genres"][:8]
        info["links"] = info["links"][:6]
        return info

    await _run(connection, msg, _do())


_HIDDEN_PROVIDERS = {"builtin"}
_BROWSE_LIMIT = 500
_FOLDER_DEPTH = 6
_SYNC_TYPES = {"track", "album", "artist", "playlist"}
_SYNC_COOLDOWN = 120
_last_sync: dict[str, float] = {}


def _val(value: Any) -> Any:
    return getattr(value, "value", value)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/providers",
        vol.Required("entity_id"): cv.entity_id,
        vol.Optional("feature", default="browse"): vol.In(["browse", "search"]),
    }
)
@websocket_api.async_response
async def ws_providers(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, _player_id = _resolve(hass, msg["entity_id"])
        out = []
        for prov in mass.providers:
            features = {str(_val(f)) for f in (getattr(prov, "supported_features", None) or [])}
            if (
                _val(getattr(prov, "type", None)) != "music"
                or prov.domain in _HIDDEN_PROVIDERS
                or not getattr(prov, "available", True)
                or msg["feature"] not in features
            ):
                continue
            out.append({"instance_id": prov.instance_id, "domain": prov.domain, "name": prov.name or prov.domain})
        return sorted(out, key=lambda p: p["name"].lower())

    await _run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/browse",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("path"): str,
    }
)
@websocket_api.async_response
async def ws_browse(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, _player_id = _resolve(hass, msg["entity_id"])
        from music_assistant_models.media_items import media_from_dict

        raw = await mass.send_command("music/browse", path=msg["path"])
        out = [_item_out(mass, obj, media_from_dict) for obj in list(raw or [])[:_BROWSE_LIMIT]]
        _sync_if_unimported(hass, mass, msg["path"], out)
        return out

    await _run(connection, msg, _do())


def _item_out(mass: Any, obj: Any, media_from_dict: Any) -> dict[str, Any]:
    obj = _plain(obj)
    try:
        image = mass.get_media_item_image_url(media_from_dict(obj))
    except Exception:
        image = None
    album = obj.get("album")
    return {
        "name": obj.get("name"),
        "uri": obj.get("uri"),
        "media_type": _val(obj.get("media_type")),
        "path": obj.get("path"),
        "is_playable": obj.get("is_playable", True),
        "image": image,
        "artists": [{"name": a["name"]} for a in (obj.get("artists") or []) if isinstance(a, dict) and a.get("name")],
        "album": {"name": album["name"]} if isinstance(album, dict) and album.get("name") else None,
        "owner": obj.get("owner"),
    }


def _sync_if_unimported(hass: HomeAssistant, mass: Any, path: str, items: list[dict]) -> None:
    instance = path.split("://", 1)[0]
    if not instance or not any(
        it.get("media_type") in _SYNC_TYPES and str(it.get("uri") or "").startswith(f"{instance}://") for it in items
    ):
        return
    now = time.monotonic()
    if now - _last_sync.get(instance, 0) < _SYNC_COOLDOWN:
        return
    _last_sync[instance] = now

    async def _sync() -> None:
        try:
            await mass.send_command("music/sync", providers=[instance])
        except Exception:
            _last_sync.pop(instance, None)

    hass.async_create_background_task(_sync(), f"maestro_player_sync_{instance}")



def _playing_uri(hass: HomeAssistant, entity_id: str) -> str | None:
    state = hass.states.get(entity_id)
    if state is None:
        return None
    group = state.attributes.get("group_members") or []
    if len(group) > 1 and group[0] != entity_id and (lead := hass.states.get(group[0])):
        state = lead
    return state.attributes.get("media_content_id")


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/favorite",
        vol.Required("entity_id"): cv.entity_id,
        vol.Optional("favorite"): bool,
        vol.Optional("uri"): str,
    }
)
@websocket_api.async_response
async def ws_favorite(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        want = msg.get("favorite")
        _check(connection, msg["entity_id"], POLICY_READ if want is None else POLICY_CONTROL)
        mass, _player_id = _resolve(hass, msg["entity_id"])
        uri = msg.get("uri") or _playing_uri(hass, msg["entity_id"])
        if not uri or "://" not in uri:
            return {"uri": uri, "favorite": None}
        item = _plain(await mass.send_command("music/item_by_uri", uri=uri)) or {}
        if want is None:
            return {"uri": uri, "favorite": bool(item.get("favorite"))}
        media_type = _val(item.get("media_type"))
        if want:
            await mass.send_command("music/favorites/add_item", item=uri)
        else:
            lib = item if item.get("provider") == "library" else _plain(await mass.send_command(
                "music/get_library_item", media_type=media_type,
                item_id=item.get("item_id"), provider_instance_id_or_domain=item.get("provider"),
            )) or {}
            if lib.get("item_id") is not None:
                await mass.send_command("music/favorites/remove_item", media_type=media_type, library_item_id=lib["item_id"])
        return {"uri": uri, "favorite": want}

    await _run(connection, msg, _do())



def _playing_entity(hass: HomeAssistant, entity_id: str) -> str:
    state = hass.states.get(entity_id)
    group = (state.attributes.get("group_members") if state else None) or []
    return group[0] if len(group) > 1 and group[0] != entity_id and hass.states.get(group[0]) else entity_id


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/waveform", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_waveform(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, player_id = _resolve(hass, msg["entity_id"])
        source = _playing_entity(hass, msg["entity_id"])
        queue_id = _queue_id(hass, source, player_id)
        queue = _plain(await mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        item = queue.get("current_item") or {}
        details = item.get("streamdetails") or {}
        media = item.get("media_item") or {}
        result = {"queue_item_id": item.get("queue_item_id"), "uri": media.get("uri"), "duration": item.get("duration"), "bins": None}
        if _val(media.get("media_type")) != "track" or not details.get("item_id"):
            return result
        bins = await _try(mass.send_command(
            "audio_analysis/wave_form",
            item_id=details["item_id"], provider_instance_id_or_domain=details.get("provider"),
        ))
        if bins:
            result["bins"] = [round(float(v), 3) for v in bins]
        return result

    await _run(connection, msg, _do())



@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/history",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("kind"): vol.In(["recent", "frequent"]),
        vol.Optional("limit", default=50): vol.All(int, vol.Range(min=1, max=500)),
    }
)
@websocket_api.async_response
async def ws_history(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, _player_id = _resolve(hass, msg["entity_id"])
        from music_assistant_models.media_items import media_from_dict

        limit = msg["limit"]
        if msg["kind"] == "frequent":
            items = await mass.send_command(
                "music/tracks/library_items", order_by="play_count_desc", played_only=True, limit=limit
            )
            return [_item_out(mass, it, media_from_dict) for it in items or []]
        recent = await mass.send_command("music/recently_played_items", limit=limit, media_types=["track"])
        refs = [_plain(r) for r in recent or []]
        full = await asyncio.gather(*(_try(mass.send_command("music/item_by_uri", uri=r.get("uri"))) for r in refs))
        return [_item_out(mass, f or r, media_from_dict) for r, f in zip(refs, full)]

    await _run(connection, msg, _do())



def _item_source(mass: Any, obj: dict[str, Any]) -> dict[str, str] | None:
    instance = obj.get("provider")
    if instance in (None, "library"):
        maps = [m for m in obj.get("provider_mappings") or [] if isinstance(m, dict)]
        instance = next((m.get("provider_instance") for m in maps if m.get("available", True) and m.get("provider_instance")), None)
    if not instance or instance == "library":
        return None
    for prov in getattr(mass, "providers", None) or []:
        if instance in (prov.instance_id, prov.domain):
            return {"instance_id": prov.instance_id, "domain": prov.domain, "name": prov.name or prov.domain}
    return {"instance_id": instance, "domain": instance.split("--")[0], "name": instance.split("--")[0].replace("_", " ").title()}


async def _artist_tracks(mass: Any, artist: dict[str, Any]) -> list[dict[str, Any]]:
    refs = [(artist.get("item_id"), artist.get("provider"))] + [
        (m.get("item_id"), m.get("provider_instance"))
        for m in artist.get("provider_mappings") or [] if isinstance(m, dict) and m.get("available", True)
    ]
    for item_id, prov in refs:
        if item_id is None or not prov:
            continue
        found = await _try(mass.send_command(
            "music/artists/artist_tracks", item_id=item_id, provider_instance_id_or_domain=prov
        ))
        if found:
            return [_plain(t) for t in found]
    return []


_SEARCH_GROUPS = {
    "tracks": "track", "artists": "artist", "albums": "album", "playlists": "playlist",
    "radio": "radio", "podcasts": "podcast", "audiobooks": "audiobook",
}
_SEARCH_OTHERS = 8


def _in_sources(obj: Any, only: list[str]) -> bool:
    prov = obj.get("provider") if isinstance(obj, dict) else None
    return bool(prov) and (prov in only or prov.split("--")[0] in only)


def _words(text: Any) -> list[str]:
    return re.findall(r"\w+", str(text or "").lower())


def _search_fields(obj: dict[str, Any]) -> tuple[str, list[str], list[str]]:
    name = str(obj.get("name") or "").lower()
    artists = [str(a.get("name") or "").lower() for a in obj.get("artists") or [] if isinstance(a, dict)]
    album = obj.get("album") if isinstance(obj.get("album"), dict) else {}
    other = [str(album.get("name") or "").lower(), str(obj.get("owner") or "").lower()]
    return name, artists, other


def _search_rank(obj: dict[str, Any], query: str) -> int | None:
    q = query.strip().lower()
    words = _words(q)
    name, artists, other = _search_fields(obj)
    fields = [name, *artists, *other]
    if q in (name, *artists):
        return 0
    if any(f.startswith(q) for f in (name, *artists)):
        return 1
    have = {w for f in fields for w in _words(f)}
    if words and all(any(h.startswith(w) for h in have) for w in words):
        return 2
    joined = " ".join(fields)
    if words and all(w in joined for w in words):
        return 3
    return None


def _twin_key(obj: dict[str, Any]) -> tuple[str, str, str] | None:
    name, artists, _other = _search_fields(obj)
    return (str(_val(obj.get("media_type")) or ""), name, artists[0]) if artists and artists[0] else None


def _matching_artists(artists: Any, query: str, count: int = 2) -> list[dict[str, Any]]:
    q = query.strip().lower()
    hits = [a for a in (_plain(x) for x in artists or []) if isinstance(a, dict) and q in str(a.get("name", "")).lower()]
    hits.sort(key=lambda a: str(a.get("name", "")).lower() != q)
    return hits[:count]


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/search",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("query"): str,
        vol.Optional("limit", default=25): vol.All(int, vol.Range(min=1, max=100)),
        vol.Optional("providers"): [str],
    }
)
@websocket_api.async_response
async def ws_search(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, _player_id = _resolve(hass, msg["entity_id"])
        from music_assistant_models.media_items import media_from_dict

        limit = msg["limit"]
        only = msg.get("providers") or None
        args = {"search_query": msg["query"], "media_types": list(_SEARCH_GROUPS.values()), "limit": limit}
        if only:
            args["providers"] = only
        res = _plain(await mass.send_command("music/search", **args)) or {}
        groups = {key: [_plain(x) for x in res.get(key) or []] for key in _SEARCH_GROUPS}
        for artist in _matching_artists(groups["artists"], msg["query"]):
            more = await _artist_tracks(mass, artist)
            groups["tracks"] += [t for t in more if not only or _in_sources(t, only)]
        out = []
        for key in _SEARCH_GROUPS:
            seen: set[Any] = set()
            ranked = []
            for pos, obj in enumerate(groups[key]):
                if not isinstance(obj, dict) or not obj.get("uri") or obj["uri"] in seen:
                    continue
                rank = _search_rank(obj, msg["query"])
                if rank is None:
                    continue
                twin = _twin_key(obj)
                if twin is not None and twin in seen:
                    continue
                seen.add(obj["uri"])
                if twin is not None:
                    seen.add(twin)
                ranked.append((rank, pos, obj))
            ranked.sort(key=lambda r: (r[0], r[1]))
            for _rank, _pos, obj in ranked[: limit if key == "tracks" else _SEARCH_OTHERS]:
                item = _item_out(mass, obj, media_from_dict)
                item["duration"] = obj.get("duration")
                item["source"] = _item_source(mass, obj)
                out.append(item)
        return out

    await _run(connection, msg, _do())


_LIBRARY_LISTS = {"track": "tracks", "radio": "radios", "album": "albums", "artist": "artists",
                  "playlist": "playlists", "podcast": "podcasts", "audiobook": "audiobooks"}


async def _favorite_uris(mass: Any, media_types: set[Any]) -> tuple[set[str], set[str]]:
    uris: set[str] = set()
    loaded: set[str] = set()
    for media_type in media_types:
        name = _LIBRARY_LISTS.get(str(media_type))
        if not name:
            continue
        found = await _try(mass.send_command(f"music/{name}/library_items", favorite=True, limit=1000))
        if found is None:
            continue
        loaded.add(str(media_type))
        for item in found:
            item = _plain(item) or {}
            if item.get("uri"):
                uris.add(item["uri"])
            for m in item.get("provider_mappings") or []:
                if isinstance(m, dict) and m.get("provider_instance") and m.get("item_id") is not None:
                    uris.add(f"{m['provider_instance']}://{media_type}/{m['item_id']}")
    return uris, loaded


_STREAM_TTL = 2700
_STREAM_PROVIDERS = ("pandora",)


def _expires(media: dict[str, Any]) -> bool:
    uri = str(media.get("uri") or "")
    prov = str(media.get("provider") or "").split("--")[0]
    return prov in _STREAM_PROVIDERS or any(uri.startswith(f"{p}://") for p in _STREAM_PROVIDERS)


def _queue_image(mass: Any, qi: dict[str, Any]) -> str | None:
    try:
        from music_assistant_models.media_items import MediaItemImage
        from music_assistant_models.queue_item import QueueItem

        url = mass.get_media_item_image_url(QueueItem.from_dict(qi))
        if url:
            return url
        album = (qi.get("media_item") or {}).get("album") or {}
        img = album.get("image") or next(iter((album.get("metadata") or {}).get("images") or []), None)
        return mass.get_image_url(MediaItemImage.from_dict(img)) if isinstance(img, dict) else None
    except Exception:
        return None


def _mark_seen(hass: HomeAssistant, queue_id: str, raw: list[dict[str, Any]]) -> dict[str, float]:
    store = hass.data.setdefault(f"{DOMAIN}_seen", {})
    seen = store.setdefault(queue_id, {})
    now = time.time()
    for qi in raw:
        if key := qi.get("queue_item_id"):
            seen.setdefault(key, now)
    if len(seen) > 2000:
        for key in sorted(seen, key=seen.get)[: len(seen) - 2000]:
            del seen[key]
    return seen


def _watch_queues(hass: HomeAssistant, mass: Any) -> None:
    subs = hass.data.setdefault(f"{DOMAIN}_seen_subs", set())
    if id(mass) in subs:
        return
    try:
        from music_assistant_models.enums import EventType
    except ImportError:
        return
    subs.add(id(mass))

    async def _on_items(event: Any) -> None:
        queue_id = getattr(event, "object_id", None)
        if not queue_id:
            return
        queue = await _try(mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        if not queue.get("is_dynamic"):
            return
        offset = max(0, int(queue.get("current_index") or 0) - 1)
        raw = await _try(mass.send_command("player_queues/items", queue_id=queue_id, limit=_QUEUE_LIMIT, offset=offset))
        _mark_seen(hass, queue_id, [_plain(qi) or {} for qi in raw or []])

    def _on_queue(event: Any) -> None:
        queue_id = getattr(event, "object_id", None)
        data = _plain(getattr(event, "data", None)) or {}
        if not queue_id or not isinstance(data, dict):
            return
        cur = (_plain(data.get("current_item")) or {}).get("queue_item_id")
        playing = hass.data.setdefault(f"{DOMAIN}_cur", {})
        prev = playing.get(queue_id)
        if cur == prev:
            return
        playing[queue_id] = cur
        if prev:
            ended = hass.data.setdefault(f"{DOMAIN}_ended", {}).setdefault(queue_id, {})
            ended[prev] = time.time()
            if len(ended) > 2000:
                for key in sorted(ended, key=ended.get)[: len(ended) - 2000]:
                    del ended[key]

    try:
        mass.subscribe(_on_items, EventType.QUEUE_ITEMS_UPDATED)
        mass.subscribe(_on_queue, EventType.QUEUE_UPDATED)
    except (AttributeError, TypeError) as err:
        _LOGGER.debug("Queue events unavailable: %r", err)


_QUEUE_BEFORE = 50
_QUEUE_LIMIT = 300


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/items", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_queue_items(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_READ)
        mass, player_id = _resolve(hass, msg["entity_id"])
        from music_assistant_models.media_items import media_from_dict

        queue_id = _queue_id(hass, _playing_entity(hass, msg["entity_id"]), player_id)
        queue = _plain(await mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        current = queue.get("current_index")
        buffered = queue.get("index_in_buffer")
        known = [i for i in (current, buffered) if isinstance(i, int)]
        boundary = max(known) if buffered is not None and known else None
        lowest = boundary + 1 if boundary is not None else (current or 0)
        offset = max(0, (current or 0) - _QUEUE_BEFORE)
        raw = [_plain(qi) or {} for qi in await mass.send_command(
            "player_queues/items", queue_id=queue_id, limit=_QUEUE_LIMIT, offset=offset
        ) or []]
        _watch_queues(hass, mass)
        dynamic = bool(queue.get("is_dynamic"))
        seen = _mark_seen(hass, queue_id, raw) if dynamic else {}
        ended = hass.data.get(f"{DOMAIN}_ended", {}).get(queue_id, {})
        favorites, loaded = await _favorite_uris(mass, {_val((qi.get("media_item") or {}).get("media_type")) for qi in raw})
        items = []
        for pos, qi in enumerate(raw):
            media = qi.get("media_item") or {}
            row = _item_out(mass, media, media_from_dict) if media else {"name": qi.get("name")}
            row.update({
                "queue_item_id": qi.get("queue_item_id"),
                "index": offset + pos,
                "name": row.get("name") or qi.get("name"),
                "duration": qi.get("duration") or media.get("duration"),
                "favorite": media.get("uri") in favorites
                if str(_val(media.get("media_type"))) in loaded
                else bool(media.get("favorite")),
                "available": qi.get("available", True),
                "source": _item_source(mass, media) if media else None,
            })
            if not row.get("image"):
                row["image"] = _queue_image(mass, qi)
            if (ended_at := ended.get(qi.get("queue_item_id"))) is not None:
                row["ended_at"] = ended_at
            if dynamic and media and _expires(media) and qi.get("queue_item_id") in seen:
                row["expires_at"] = seen[qi["queue_item_id"]] + _STREAM_TTL
            items.append(row)
        stream = None
        details = (queue.get("current_item") or {}).get("streamdetails") or {}
        meta = details.get("stream_metadata") or {}
        if meta.get("title") or details.get("stream_title"):
            stream = {
                "title": meta.get("title") or details.get("stream_title"),
                "artist": meta.get("artist"),
                "image": meta.get("image_url"),
            }
        return {
            "queue_id": queue.get("queue_id", queue_id),
            "total": int(queue.get("items") or 0),
            "offset": offset,
            "current_index": current,
            "boundary": boundary,
            "lowest": lowest,
            "stream": stream,
            "dynamic": dynamic,
            "now": time.time(),
            "items": items,
        }

    await _run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/queue/action",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("action"): vol.In(["play", "move", "delete"]),
        vol.Required("queue_item_id"): str,
        vol.Optional("pos_shift", default=0): int,
    }
)
@websocket_api.async_response
async def ws_queue_action(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_CONTROL)
        mass, player_id = _resolve(hass, msg["entity_id"])
        queue_id = _queue_id(hass, _playing_entity(hass, msg["entity_id"]), player_id)
        item = msg["queue_item_id"]
        if msg["action"] == "play":
            await mass.send_command("player_queues/play_index", queue_id=queue_id, index=item)
            return {"ok": True}
        shift = msg["pos_shift"]
        if msg["action"] == "move" and not shift:
            return {"ok": True}
        queue = _plain(await mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        items = [_plain(qi) or {} for qi in await mass.send_command(
            "player_queues/items", queue_id=queue_id, limit=int(queue.get("items") or 0) + 10, offset=0
        ) or []]
        ids = [qi.get("queue_item_id") for qi in items]
        if item not in ids:
            raise HomeAssistantError("Item is no longer in the queue")
        at = ids.index(item)
        current, buffered = queue.get("current_index"), queue.get("index_in_buffer")
        known = [i for i in (current, buffered) if isinstance(i, int)]
        boundary = max(known) if buffered is not None and known else None
        lowest = boundary + 1 if boundary is not None else (current or 0)
        if msg["action"] == "delete":
            if boundary is None or at > boundary:
                await mass.send_command("player_queues/delete_item", queue_id=queue_id, item_id_or_index=item)
                return {"ok": True}
            new = items[:at] + items[at + 1:]
        else:
            target = max(0, min(len(items) - 1, at + shift))
            if (boundary is None or at > boundary) and target >= lowest:
                await mass.send_command("player_queues/move_item", queue_id=queue_id, queue_item_id=item, pos_shift=shift)
                return {"ok": True}
            new = items[:at] + items[at + 1:]
            new.insert(target, items[at])
        await _rebuild_queue(mass, queue_id, queue, items, new)
        return {"ok": True, "rebuilt": True}

    await _run(connection, msg, _do())


async def _play_media(mass: Any, context: Any, queue_id: str, media: Any, option: str | None) -> None:
    try:
        from homeassistant.components.music_assistant.helpers import user_from_context
        from music_assistant_models.enums import QueueOption

        user = user_from_context(context)
        if user is not None:
            await mass.player_queues.play_media(
                queue_id, media=media, option=QueueOption(option) if option else None, user=user
            )
            return
    except (ImportError, AttributeError, TypeError):
        pass
    extra = {"option": option} if option else {}
    await mass.send_command("player_queues/play_media", queue_id=queue_id, media=media, **extra)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/play",
        vol.Required("entity_id"): cv.entity_id,
        vol.Exclusive("media", "source"): vol.Any(str, [str]),
        vol.Exclusive("folder", "source"): str,
        vol.Optional("option"): vol.In(["play", "replace", "next", "replace_next", "add"]),
    }
)
@websocket_api.async_response
async def ws_play(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        _check(connection, msg["entity_id"], POLICY_CONTROL)
        mass, player_id = _resolve(hass, msg["entity_id"])
        queue_id = _queue_id(hass, _playing_entity(hass, msg["entity_id"]), player_id)
        option = msg.get("option")
        media = await _folder_tracks(mass, msg["folder"]) if "folder" in msg else msg.get("media")
        if not media:
            raise HomeAssistantError("Nothing to play")
        snapshot = await _snapshot(mass, queue_id) if option in (None, "play", "replace") else None
        try:
            await _play_media(mass, connection.context(msg), queue_id, media, option)
        except Exception as err:
            if snapshot:
                await _restore(mass, queue_id, *snapshot)
            if isinstance(err, HomeAssistantError):
                raise
            if "invalid" in str(err).lower():
                raise HomeAssistantError(_UNPLAYABLE) from err
            raise
        return {"ok": True}

    await _run(connection, msg, _do())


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
            obj = _plain(obj) or {}
            kind = _val(obj.get("media_type"))
            if kind == "folder":
                sub = obj.get("path")
                if depth < _FOLDER_DEPTH and sub and obj.get("name") != ".." and sub != current and sub.startswith(path):
                    folders.append((sub, depth + 1))
            elif kind == "track" and obj.get("uri"):
                uris.append(obj["uri"])
        pending[:0] = folders
    return uris[:_BROWSE_LIMIT]


def _item_uri(qi: dict[str, Any]) -> str | None:
    return (qi.get("media_item") or {}).get("uri") or qi.get("uri")


async def _snapshot(mass: Any, queue_id: str) -> tuple[dict, list[dict]] | None:
    try:
        queue = _plain(await mass.send_command("player_queues/get", queue_id=queue_id)) or {}
        count = int(queue.get("items") or 0)
        if not count:
            return None
        items = [_plain(qi) or {} for qi in await mass.send_command(
            "player_queues/items", queue_id=queue_id, limit=count + 10, offset=0
        ) or []]
        return queue, items
    except Exception as err:
        _LOGGER.debug("Could not snapshot queue %s: %s", queue_id, err)
        return None


async def _restore(mass: Any, queue_id: str, queue: dict, items: list[dict]) -> None:
    uris = [_item_uri(qi) for qi in items if _item_uri(qi)]
    current = queue.get("current_index")
    index = current if isinstance(current, int) and current < len(uris) else 0
    item = _plain(queue.get("current_item")) or {}
    live = not item.get("duration") or _val((_plain(item.get("media_item")) or {}).get("media_type")) == "radio"
    try:
        await mass.send_command("player_queues/clear", queue_id=queue_id)
        if not uris:
            return
        if _val(queue.get("state")) == "playing":
            await mass.send_command("player_queues/play_media", queue_id=queue_id, media=uris, option="add")
            seek = 0 if live else int(queue.get("elapsed_time") or 0)
            await mass.send_command("player_queues/play_index", queue_id=queue_id, index=index, seek_position=seek)
        else:
            await mass.send_command("player_queues/play_media", queue_id=queue_id, media=uris[index:], option="add")
    except Exception as err:
        _LOGGER.warning("Could not restore queue %s after a failed start: %s", queue_id, err)


async def _rebuild_queue(mass: Any, queue_id: str, queue: dict, old: list[dict], new: list[dict]) -> None:
    state = _val(queue.get("state"))
    current = queue.get("current_index")
    cur_id = old[current].get("queue_item_id") if isinstance(current, int) and current < len(old) else None
    new = [qi for qi in new if _item_uri(qi)]
    new_ids = [qi.get("queue_item_id") for qi in new]
    uris = [_item_uri(qi) for qi in new]
    if not uris:
        await mass.send_command("player_queues/clear", queue_id=queue_id)
        return
    if state not in ("playing", "paused"):
        await mass.send_command("player_queues/clear", queue_id=queue_id)
        await mass.send_command("player_queues/play_media", queue_id=queue_id, media=uris, option="add")
        return
    if cur_id in new_ids:
        start, seek = new_ids.index(cur_id), int(queue.get("elapsed_time") or 0)
    else:
        start, seek = min(current or 0, len(uris) - 1), 0
    await mass.send_command("player_queues/play_media", queue_id=queue_id, media=uris, option="replace", shuffle=False)
    await mass.send_command("player_queues/play_index", queue_id=queue_id, index=start, seek_position=seek)
    if state == "paused":
        await mass.send_command("player_queues/pause", queue_id=queue_id)
