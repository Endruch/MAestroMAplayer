from __future__ import annotations

import logging
import random
import time
from collections.abc import Callable
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.config_entries import SIGNAL_CONFIG_ENTRY_CHANGED
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from .const import DOMAIN
from .helpers import (
    attempt,
    bounds,
    check,
    get_queue,
    item_out,
    item_source,
    item_uri,
    masses,
    plain,
    queue_id,
    queue_items,
    resolve,
    run,
    source_name,
    station,
    target,
    val,
)

_LOGGER = logging.getLogger(__name__)
_DATA = f"{DOMAIN}_queues"
_QUEUE_BEFORE = 50
_QUEUE_LIMIT = 300
_KEEP = 2000
_STREAM_TTL = 2700
_STREAM_PROVIDERS = ("pandora",)
_FAV_PAGE = 500
_FAV_MAX = 20000
_LIBRARY_LISTS = {"track": "tracks", "radio": "radios", "album": "albums", "artist": "artists",
                  "playlist": "playlists", "podcast": "podcasts", "audiobook": "audiobooks"}
LOCKED = "Played and playing tracks can't be changed while music plays"
_MEDIA_EVENTS = ("MEDIA_ITEM_ADDED", "MEDIA_ITEM_UPDATED", "MEDIA_ITEM_DELETED", "FAVORITE_UPDATED")

Listener = Callable[[str, str, dict[str, Any] | None], None]


def _trim(store: dict[str, float]) -> None:
    if len(store) > _KEEP:
        for key in sorted(store, key=store.get)[: len(store) - _KEEP]:
            del store[key]


def queue_sig(data: dict[str, Any]) -> tuple:
    cur = (plain(data.get("current_item")) or {}).get("queue_item_id")
    return cur, data.get("current_index"), data.get("items"), data.get("shuffle_enabled"), val(data.get("repeat_mode"))


class QueueWatcher:

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.subs: dict[int, tuple[Any, list[Callable[[], None]]]] = {}
        self.listeners: set[Listener] = set()
        self.favorites: dict[int, dict[str, set[str]]] = {}
        self.dynamic: dict[str, bool] = {}
        self.current: dict[str, Any] = {}
        self.seen: dict[str, dict[str, float]] = {}
        self.ended: dict[str, dict[str, float]] = {}
        self.unsub_entries = async_dispatcher_connect(hass, SIGNAL_CONFIG_ENTRY_CHANGED, self._entry_changed)

    @callback
    def _entry_changed(self, _change: Any, entry: Any) -> None:
        if getattr(entry, "domain", None) == "music_assistant":
            self.sync()

    def sync(self) -> None:
        live = masses(self.hass)
        keys = {id(m) for m in live}
        for key in [k for k in self.subs if k not in keys]:
            self._drop(key)
        for mass in live:
            self._subscribe(mass)

    def ensure(self, mass: Any) -> None:
        live = {id(m) for m in masses(self.hass)}
        for key in [k for k in self.subs if k not in live and k != id(mass)]:
            self._drop(key)
        self._subscribe(mass)

    def _subscribe(self, mass: Any) -> None:
        if id(mass) in self.subs:
            return
        try:
            from music_assistant_models.enums import EventType
        except ImportError:
            return
        key = id(mass)
        unsubs: list[Callable[[], None]] = []
        try:
            unsubs.append(mass.subscribe(self._items_handler(mass), EventType.QUEUE_ITEMS_UPDATED))
            unsubs.append(mass.subscribe(self._queue_handler(), EventType.QUEUE_UPDATED))
            media = tuple(getattr(EventType, n) for n in _MEDIA_EVENTS if hasattr(EventType, n))
            if media:
                unsubs.append(mass.subscribe(self._media_handler(key), media))
        except (AttributeError, TypeError) as err:
            _LOGGER.debug("Queue events unavailable: %r", err)
        self.subs[key] = (mass, unsubs)

    def _drop(self, key: int) -> None:
        _mass, unsubs = self.subs.pop(key, (None, []))
        for unsub in unsubs:
            try:
                unsub()
            except Exception:
                pass
        self.favorites.pop(key, None)

    @callback
    def unload(self) -> None:
        self.unsub_entries()
        for key in list(self.subs):
            self._drop(key)
        self.listeners.clear()

    def listen(self, listener: Listener) -> Callable[[], None]:
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    def _notify(self, kind: str, qid: str, data: dict[str, Any] | None) -> None:
        for listener in list(self.listeners):
            try:
                listener(kind, qid, data)
            except Exception as err:
                _LOGGER.debug("Queue listener failed: %r", err)

    def _queue_handler(self):
        def handler(event: Any) -> None:
            qid = getattr(event, "object_id", None)
            data = plain(getattr(event, "data", None)) or {}
            if not qid or not isinstance(data, dict):
                return
            self.dynamic[qid] = bool(data.get("is_dynamic"))
            cur = (plain(data.get("current_item")) or {}).get("queue_item_id")
            prev = self.current.get(qid)
            if cur != prev:
                self.current[qid] = cur
                if prev:
                    ended = self.ended.setdefault(qid, {})
                    ended[prev] = time.time()
                    _trim(ended)
            self._notify("queue", qid, data)

        return handler

    def _items_handler(self, mass: Any):
        async def handler(event: Any) -> None:
            qid = getattr(event, "object_id", None)
            if not qid:
                return
            self._notify("items", qid, None)
            dynamic = self.dynamic.get(qid)
            index = None
            cached = self._cached_queue(mass, qid)
            if cached:
                dynamic = bool(cached.get("is_dynamic"))
                index = cached.get("current_index")
            if dynamic is None:
                queue = await attempt(mass.send_command("player_queues/get", queue_id=qid)) or {}
                dynamic = bool(queue.get("is_dynamic"))
                index = queue.get("current_index")
            self.dynamic[qid] = dynamic
            if not dynamic:
                return
            offset = max(0, int(index or 0) - 1)
            raw = await attempt(mass.send_command("player_queues/items", queue_id=qid, limit=_QUEUE_LIMIT, offset=offset))
            self.mark_seen(qid, [plain(qi) or {} for qi in raw or []])

        return handler

    def _media_handler(self, key: int):
        def handler(_event: Any) -> None:
            self.favorites.pop(key, None)

        return handler

    @staticmethod
    def _cached_queue(mass: Any, qid: str) -> dict[str, Any] | None:
        try:
            return plain(mass.player_queues.get(qid))
        except Exception:
            return None

    def mark_seen(self, qid: str, raw: list[dict[str, Any]]) -> dict[str, float]:
        seen = self.seen.setdefault(qid, {})
        now = time.time()
        for qi in raw:
            if item_id := qi.get("queue_item_id"):
                seen.setdefault(item_id, now)
        _trim(seen)
        return seen

    def forget_favorites(self, mass: Any) -> None:
        self.favorites.pop(id(mass), None)

    async def favorite_uris(self, mass: Any, media_types: set[Any]) -> tuple[set[str], set[str]]:
        cache = self.favorites.setdefault(id(mass), {})
        uris: set[str] = set()
        loaded: set[str] = set()
        for media_type in {str(m) for m in media_types}:
            name = _LIBRARY_LISTS.get(media_type)
            if not name:
                continue
            if media_type not in cache:
                found = await self._load_favorites(mass, name, media_type)
                if found is None:
                    continue
                if self.favorites.get(id(mass)) is cache:
                    cache[media_type] = found
            else:
                found = cache[media_type]
            loaded.add(media_type)
            uris |= found
        return uris, loaded

    @staticmethod
    async def _load_favorites(mass: Any, name: str, media_type: str) -> set[str] | None:
        uris: set[str] = set()
        offset = 0
        while offset < _FAV_MAX:
            page = await attempt(mass.send_command(f"music/{name}/library_items", favorite=True, limit=_FAV_PAGE, offset=offset))
            if page is None:
                return None if offset == 0 else uris
            for item in page:
                item = plain(item) or {}
                if item.get("uri"):
                    uris.add(item["uri"])
                for m in item.get("provider_mappings") or []:
                    if isinstance(m, dict) and m.get("provider_instance") and m.get("item_id") is not None:
                        uris.add(f"{m['provider_instance']}://{media_type}/{m['item_id']}")
            if len(page) < _FAV_PAGE:
                break
            offset += _FAV_PAGE
        return uris


def watcher(hass: HomeAssistant) -> QueueWatcher:
    found = hass.data.get(_DATA)
    if found is None:
        found = hass.data[_DATA] = QueueWatcher(hass)
    return found


@callback
def async_unload_queues(hass: HomeAssistant) -> None:
    if found := hass.data.pop(_DATA, None):
        found.unload()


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


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/get", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_queue_get(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_READ)
        watcher(hass).ensure(mass)
        queue = await get_queue(mass, qid)
        return {
            "source": source_name(mass, queue.get("current_item")),
            "queue_id": queue.get("queue_id", qid),
            "is_dynamic": bool(queue.get("is_dynamic")),
            "station": station(queue),
            "items": int(queue.get("items") or 0),
            "elapsed_time": queue.get("elapsed_time"),
            "elapsed_time_last_updated": queue.get("elapsed_time_last_updated"),
            "state": val(queue.get("state")),
        }

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/subscribe", vol.Required("entity_id"): cv.entity_id}
)
@callback
def ws_queue_subscribe(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    entity_id = msg["entity_id"]
    try:
        check(connection, entity_id, POLICY_READ)
        mass, player_id = resolve(hass, entity_id)
    except Unauthorized:
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed for this player")
        return
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "music_assistant_error", str(err))
        return
    watch = watcher(hass)
    watch.ensure(mass)
    start = queue_id(hass, entity_id, player_id)
    cached = QueueWatcher._cached_queue(mass, start)
    last: dict[str, tuple] = {start: queue_sig(cached)} if cached else {}

    @callback
    def forward(kind: str, qid: str, data: dict[str, Any] | None) -> None:
        if qid != queue_id(hass, entity_id, player_id):
            return
        if kind == "queue":
            sig = queue_sig(data or {})
            if last.get(qid) == sig:
                return
            last[qid] = sig
        connection.send_message(websocket_api.event_message(msg["id"], {"kind": kind, "queue_id": qid}))

    connection.subscriptions[msg["id"]] = watch.listen(forward)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/next", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_queue_next(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_CONTROL)
        queue = await get_queue(mass, qid)
        count = int(queue.get("items") or 0)
        idx = queue.get("current_index")
        at_end = idx is not None and count > 1 and idx >= count - 1
        if queue.get("shuffle_enabled") and not queue.get("is_dynamic") and val(queue.get("repeat_mode")) != "one" and at_end:
            pick = random.choice([i for i in range(count) if i != idx])
            await mass.send_command("player_queues/play_index", queue_id=qid, index=pick)
            return {"index": pick, "random": True}
        return {"random": False}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/queue/items", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_queue_items(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_READ)
        watch = watcher(hass)
        watch.ensure(mass)
        queue = await get_queue(mass, qid)
        current = queue.get("current_index")
        boundary, lowest = bounds(queue)
        offset = max(0, (current or 0) - _QUEUE_BEFORE)
        raw = await queue_items(mass, qid, _QUEUE_LIMIT, offset)
        dynamic = bool(queue.get("is_dynamic"))
        watch.dynamic[qid] = dynamic
        seen = watch.mark_seen(qid, raw) if dynamic else {}
        ended = watch.ended.get(qid, {})
        types = {val((qi.get("media_item") or {}).get("media_type")) for qi in raw}
        favorites, loaded = await watch.favorite_uris(mass, types)
        items = []
        for pos, qi in enumerate(raw):
            media = qi.get("media_item") or {}
            row = item_out(mass, media) if media else {"name": qi.get("name")}
            row.update({
                "queue_item_id": qi.get("queue_item_id"),
                "index": offset + pos,
                "name": row.get("name") or qi.get("name"),
                "duration": qi.get("duration") or media.get("duration"),
                "favorite": media.get("uri") in favorites
                if str(val(media.get("media_type"))) in loaded
                else bool(media.get("favorite")),
                "available": qi.get("available", True),
                "source": item_source(mass, media) if media else None,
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
            "queue_id": queue.get("queue_id", qid),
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

    await run(connection, msg, _do())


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
        mass, _pid, qid = target(hass, connection, msg["entity_id"], POLICY_CONTROL)
        item = msg["queue_item_id"]
        if msg["action"] == "play":
            await mass.send_command("player_queues/play_index", queue_id=qid, index=item)
            return {"ok": True}
        shift = msg["pos_shift"]
        if msg["action"] == "move" and not shift:
            return {"ok": True}
        queue = await get_queue(mass, qid)
        items = await queue_items(mass, qid, int(queue.get("items") or 0) + 10)
        ids = [qi.get("queue_item_id") for qi in items]
        if item not in ids:
            raise HomeAssistantError("Item is no longer in the queue")
        at = ids.index(item)
        boundary, lowest = bounds(queue)
        free = boundary is None or at > boundary
        if msg["action"] == "delete":
            if free:
                await mass.send_command("player_queues/delete_item", queue_id=qid, item_id_or_index=item)
                return {"ok": True}
            new = items[:at] + items[at + 1:]
        else:
            dest = max(0, min(len(items) - 1, at + shift))
            if free:
                await mass.send_command(
                    "player_queues/move_item", queue_id=qid, queue_item_id=item, pos_shift=shift if dest >= lowest else 0
                )
                return {"ok": True}
            new = items[:at] + items[at + 1:]
            new.insert(dest, items[at])
        if val(queue.get("state")) in ("playing", "paused"):
            raise HomeAssistantError(LOCKED)
        await _rebuild_queue(mass, qid, queue, items, new)
        return {"ok": True, "rebuilt": True}

    await run(connection, msg, _do())


async def _rebuild_queue(mass: Any, qid: str, queue: dict, old: list[dict], new: list[dict]) -> None:
    state = val(queue.get("state"))
    current = queue.get("current_index")
    cur_id = old[current].get("queue_item_id") if isinstance(current, int) and current < len(old) else None
    new = [qi for qi in new if item_uri(qi)]
    new_ids = [qi.get("queue_item_id") for qi in new]
    uris = [item_uri(qi) for qi in new]
    if not uris:
        await mass.send_command("player_queues/clear", queue_id=qid)
        return
    if state not in ("playing", "paused"):
        await mass.send_command("player_queues/clear", queue_id=qid)
        await mass.send_command("player_queues/play_media", queue_id=qid, media=uris, option="add")
        return
    if cur_id in new_ids:
        start, seek = new_ids.index(cur_id), int(queue.get("elapsed_time") or 0)
    else:
        start, seek = min(current or 0, len(uris) - 1), 0
    await mass.send_command("player_queues/play_media", queue_id=qid, media=uris, option="replace", shuffle=False)
    await mass.send_command("player_queues/play_index", queue_id=qid, index=start, seek_position=seek)
    if state == "paused":
        await mass.send_command("player_queues/pause", queue_id=qid)


COMMANDS = (ws_queue_get, ws_queue_subscribe, ws_queue_next, ws_queue_items, ws_queue_action)
