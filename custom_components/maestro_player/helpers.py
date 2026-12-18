from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from homeassistant.auth.permissions.const import POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers import entity_registry as er

_LOGGER = logging.getLogger(__name__)

UNPLAYABLE = "Music Assistant could not start this stream: it may be offline or unavailable in your region"
UNSUPPORTED = "This Music Assistant version is not supported by MAestro Player: update MAestro Player"
OFF_STATES = ("off", "standby", "unavailable", "unknown")
PLAY_TYPES = ("track", "album", "artist", "playlist", "radio", "podcast", "audiobook")
_SWITCHABLE = ("media_player", "switch", "light", "input_boolean", "fan")


def check(connection: websocket_api.ActiveConnection, entity_id: str, policy: str) -> None:
    if not connection.user.permissions.check_entity(entity_id, policy):
        raise Unauthorized(entity_id=entity_id)


def _client(entry: Any) -> Any:
    return getattr(getattr(entry, "runtime_data", None), "mass", None)


def resolve(hass: HomeAssistant, entity_id: str) -> tuple[Any, str]:
    ent = er.async_get(hass).async_get(entity_id)
    if ent is None or ent.platform != "music_assistant" or not ent.config_entry_id:
        raise HomeAssistantError(f"{entity_id} is not a Music Assistant player")
    mass = _client(hass.config_entries.async_get_entry(ent.config_entry_id))
    if mass is None:
        raise HomeAssistantError("Music Assistant is not loaded")
    return mass, ent.unique_id


def masses(hass: HomeAssistant) -> list[Any]:
    found = (_client(entry) for entry in hass.config_entries.async_entries("music_assistant"))
    return [mass for mass in found if mass is not None]


def playing_entity(hass: HomeAssistant, entity_id: str) -> str:
    state = hass.states.get(entity_id)
    group = (state.attributes.get("group_members") if state else None) or []
    return group[0] if len(group) > 1 and group[0] != entity_id and hass.states.get(group[0]) else entity_id


def playing_uri(hass: HomeAssistant, entity_id: str) -> str | None:
    state = hass.states.get(playing_entity(hass, entity_id))
    return state.attributes.get("media_content_id") if state else None


def queue_id(hass: HomeAssistant, entity_id: str, player_id: str) -> str:
    state = hass.states.get(playing_entity(hass, entity_id))
    return (state.attributes.get("active_queue") if state else None) or player_id


def target(hass: HomeAssistant, connection: Any, entity_id: str, policy: str) -> tuple[Any, str, str]:
    check(connection, entity_id, policy)
    mass, player_id = resolve(hass, entity_id)
    return mass, player_id, queue_id(hass, entity_id, player_id)


def members(hass: HomeAssistant, entity_id: str) -> list[str]:
    state = hass.states.get(entity_id)
    group = list((state.attributes.get("group_members") if state else None) or [])
    return group if len(group) > 1 else []


def group_targets(hass: HomeAssistant, entity_id: str) -> list[str]:
    return [entity_id, *(m for m in members(hass, entity_id) if m != entity_id)]


def is_playing(hass: HomeAssistant, entity_id: str) -> bool:
    state = hass.states.get(entity_id)
    return bool(state and state.state in ("playing", "buffering"))


def name(hass: HomeAssistant, entity_id: str) -> str:
    state = hass.states.get(entity_id)
    return (state.attributes.get("friendly_name") if state else None) or entity_id


async def service(hass: HomeAssistant, svc: str, entity_id: str, domain: str = "media_player", **data: Any) -> None:
    await hass.services.async_call(domain, svc, {"entity_id": entity_id, **data}, blocking=True)


async def settle(test, timeout: float = 8.0) -> bool:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if test():
            return True
        await asyncio.sleep(0.25)
    return test()


def is_on(hass: HomeAssistant, entity_id: str) -> bool:
    state = hass.states.get(entity_id)
    return bool(state) and state.state not in OFF_STATES


async def switch(hass: HomeAssistant, entity_id: str, on: bool) -> None:
    domain = entity_id.split(".", 1)[0]
    await service(hass, "turn_on" if on else "turn_off", entity_id, domain if domain in _SWITCHABLE else "homeassistant")


async def wake(hass: HomeAssistant, entity_id: str, timeout: float = 15.0) -> None:
    if is_on(hass, entity_id):
        return
    await switch(hass, entity_id, True)
    if not await settle(lambda: is_on(hass, entity_id), timeout):
        raise HomeAssistantError(f"{name(hass, entity_id)} did not switch on")


def plain(value: Any) -> Any:
    if hasattr(value, "to_dict"):
        return value.to_dict()
    return value


def val(value: Any) -> Any:
    return getattr(value, "value", value)


async def attempt(coro):
    try:
        return plain(await coro)
    except Exception:
        return None


async def get_queue(mass: Any, qid: str) -> dict[str, Any]:
    return plain(await mass.send_command("player_queues/get", queue_id=qid)) or {}


async def queue_items(mass: Any, qid: str, limit: int, offset: int = 0) -> list[dict[str, Any]]:
    raw = await mass.send_command("player_queues/items", queue_id=qid, limit=limit, offset=offset)
    return [plain(qi) or {} for qi in raw or []]


def bounds(queue: dict[str, Any]) -> tuple[int | None, int]:
    current, buffered = queue.get("current_index"), queue.get("index_in_buffer")
    known = [i for i in (current, buffered) if isinstance(i, int)]
    boundary = max(known) if buffered is not None and known else None
    return boundary, boundary + 1 if boundary is not None else (current or 0)


def station(queue: dict[str, Any]) -> str | None:
    if not queue.get("is_dynamic"):
        return None
    for src in (plain(x) or {} for x in queue.get("sources") or []):
        if src.get("uri") and val(src.get("media_type")) in ("radio", "playlist"):
            return src["uri"]
    return None


def source_name(mass: Any, item: Any) -> str | None:
    item = plain(item) or {}
    media = item.get("media_item") or {}
    found = item_source(mass, media, (item.get("streamdetails") or {}).get("provider"))
    return found["name"] if found else None


def is_live(item: dict[str, Any]) -> bool:
    media = plain(item.get("media_item")) or {}
    return not item.get("duration") or val(media.get("media_type")) == "radio"


def uri_type(uri: Any) -> str | None:
    path = str(uri or "").split("://", 1)
    return path[1].split("/", 1)[0] if len(path) == 2 and "/" in path[1] else None


def item_uri(qi: dict[str, Any]) -> str | None:
    return (qi.get("media_item") or {}).get("uri") or qi.get("uri")


def image(item: dict | None) -> str | None:
    for img in ((item or {}).get("metadata") or {}).get("images") or []:
        if isinstance(img, dict) and img.get("type") in ("thumb", "front", None) and str(img.get("path") or "").startswith("http"):
            return img["path"]
    return None


def links(meta: dict[str, Any]) -> list[dict[str, Any]]:
    return [x for x in (meta.get("links") or []) if isinstance(x, dict) and x.get("url")]


def item_source(mass: Any, obj: dict[str, Any], instance: str | None = None) -> dict[str, str] | None:
    instance = instance or obj.get("provider")
    if instance in (None, "library"):
        maps = [m for m in obj.get("provider_mappings") or [] if isinstance(m, dict)]
        instance = next((m.get("provider_instance") for m in maps if m.get("available", True) and m.get("provider_instance")), None)
    if not instance or instance == "library":
        return None
    for prov in getattr(mass, "providers", None) or []:
        if instance in (prov.instance_id, prov.domain):
            return {"instance_id": prov.instance_id, "domain": prov.domain, "name": prov.name or prov.domain}
    base = instance.split("--")[0]
    return {"instance_id": instance, "domain": base, "name": base.replace("_", " ").title()}


def item_out(mass: Any, obj: Any, owner: bool = True) -> dict[str, Any]:
    from music_assistant_models.media_items import media_from_dict

    obj = plain(obj)
    try:
        img = mass.get_media_item_image_url(media_from_dict(obj))
    except Exception:
        img = None
    album = obj.get("album")
    names = [str(a["name"]) for a in (obj.get("artists") or []) if isinstance(a, dict) and a.get("name")]
    kind = val(obj.get("media_type"))
    return {
        "name": obj.get("name"),
        "uri": obj.get("uri"),
        "media_type": kind,
        "path": obj.get("path"),
        "playable": bool(obj.get("uri")) and obj.get("is_playable", True) is not False and (kind == "folder" or kind in PLAY_TYPES),
        "image": img,
        "by": ", ".join(names) or (obj.get("owner") if owner else None) or (album.get("name") if isinstance(album, dict) else None),
    }


def _api_changed(text: str) -> bool:
    low = text.lower()
    return "command" in low and ("invalid" in low or "unknown" in low or "not found" in low)


def _refuse(connection: Any, msg: dict[str, Any], err: HomeAssistantError) -> None:
    if isinstance(err, Unauthorized):
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed for this player")
    else:
        connection.send_error(msg["id"], "music_assistant_error", str(err))


def subscriber(hass: HomeAssistant, connection: Any, msg: dict[str, Any]) -> tuple[Any, str] | None:
    try:
        check(connection, msg["entity_id"], POLICY_READ)
        return resolve(hass, msg["entity_id"])
    except HomeAssistantError as err:
        _refuse(connection, msg, err)
        return None


async def run(connection, msg, coro) -> None:
    try:
        result = await coro
    except HomeAssistantError as err:
        _refuse(connection, msg, err)
        return
    except ImportError as err:
        _LOGGER.warning("%s failed, Music Assistant API changed: %r", msg.get("type"), err)
        connection.send_error(msg["id"], "music_assistant_unsupported", UNSUPPORTED)
        return
    except (AttributeError, KeyError, TypeError) as err:
        _LOGGER.exception("%s failed", msg.get("type"))
        connection.send_error(msg["id"], "music_assistant_error", f"{type(err).__name__}: {err}")
        return
    except Exception as err:
        text = str(err) or type(err).__name__
        if _api_changed(text):
            _LOGGER.warning("%s failed, Music Assistant API changed: %s", msg.get("type"), text)
            text = UNSUPPORTED
        connection.send_error(msg["id"], "music_assistant_error", text)
        return
    connection.send_result(msg["id"], plain(result))
