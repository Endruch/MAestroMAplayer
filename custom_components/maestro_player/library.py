from __future__ import annotations

import asyncio
import re
import time
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv

from .helpers import attempt, item_out, item_source, playing_uri, plain, run, target, val
from .queue import LIBRARY_LISTS, watcher

_HIDDEN_PROVIDERS = {"builtin"}
_BROWSE_LIMIT = 500
_SYNC_TYPES = {"track", "album", "artist", "playlist"}
_SYNC_COOLDOWN = 120
_LOOKUPS = 8
_SEARCH_OTHERS = 8
_SEARCH_GROUPS = {
    "tracks": "track", "artists": "artist", "albums": "album", "playlists": "playlist",
    "radio": "radio", "podcasts": "podcast", "audiobooks": "audiobook",
}
_FILE_EXT = re.compile(r"\.(mp3|flac|m4a|mp4|aac|ogg|oga|opus|wav|wma|aiff?|alac|ape|dsf)$", re.IGNORECASE)
_TABS: dict[str, dict[str, Any]] = {
    "favorites": {"types": ("playlist", "album", "track", "artist", "radio"), "favorite": True, "each": 25},
    "recent": {"history": "recent"},
    "frequent": {"history": "frequent"},
    **{kind: {"types": (kind,)} for kind in ("playlist", "artist", "album", "track", "radio", "podcast", "audiobook")},
}
_last_sync: dict[str, float] = {}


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
        mass, _pid, _qid = target(hass, connection, msg["entity_id"], POLICY_READ)
        out = []
        for prov in mass.providers:
            features = {str(val(f)) for f in (getattr(prov, "supported_features", None) or [])}
            if (
                val(getattr(prov, "type", None)) != "music"
                or prov.domain in _HIDDEN_PROVIDERS
                or not getattr(prov, "available", True)
                or msg["feature"] not in features
            ):
                continue
            out.append({"instance_id": prov.instance_id, "domain": prov.domain, "name": prov.name or prov.domain})
        return sorted(out, key=lambda p: p["name"].lower())

    await run(connection, msg, _do())


def _sync_if_unimported(hass: HomeAssistant, mass: Any, path: str, items: list[dict]) -> bool:
    instance = path.split("://", 1)[0]
    if not instance or not any(
        it.get("media_type") in _SYNC_TYPES and str(it.get("uri") or "").startswith(f"{instance}://") for it in items
    ):
        return False
    now = time.monotonic()
    last = _last_sync.get(instance)
    if last is not None and now - last < _SYNC_COOLDOWN:
        return True
    _last_sync[instance] = now

    async def _sync() -> None:
        try:
            await mass.send_command("music/sync", providers=[instance])
        except Exception:
            _last_sync.pop(instance, None)

    hass.async_create_background_task(_sync(), f"maestro_player_sync_{instance}")
    return True


def _browse_rows(path: str, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    prefix = f"{path.split('://', 1)[0]}://"
    rows = []
    for it in items:
        if it["media_type"] == "folder" and (it.get("name") == ".." or not it.get("path")):
            continue
        if it["media_type"] == "track" and str(it.get("uri") or "").startswith(prefix):
            it = {**it, "name": _FILE_EXT.sub("", str(it.get("name") or ""))}
        rows.append(it)
    rows.sort(key=lambda it: it["media_type"] != "folder")
    return rows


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
        mass, _pid, _qid = target(hass, connection, msg["entity_id"], POLICY_READ)
        raw = await mass.send_command("music/browse", path=msg["path"])
        out = [item_out(mass, obj) for obj in list(raw or [])[:_BROWSE_LIMIT]]
        syncing = _sync_if_unimported(hass, mass, msg["path"], out)
        return {"items": _browse_rows(msg["path"], out), "syncing": syncing}

    await run(connection, msg, _do())


async def _history(mass: Any, kind: str, limit: int) -> list[dict[str, Any]]:
    if kind == "frequent":
        items = await mass.send_command("music/tracks/library_items", order_by="play_count_desc", played_only=True, limit=limit)
        return [item_out(mass, it) for it in items or []]
    recent = await mass.send_command("music/recently_played_items", limit=limit, media_types=["track"])
    refs = [plain(r) or {} for r in recent or []]
    gate = asyncio.Semaphore(_LOOKUPS)

    async def lookup(ref: dict[str, Any]) -> Any:
        if not ref.get("uri"):
            return None
        async with gate:
            return await attempt(mass.send_command("music/item_by_uri", uri=ref["uri"]))

    full = await asyncio.gather(*(lookup(r) for r in refs))
    return [item_out(mass, f or r) for r, f in zip(refs, full)]


async def _library_items(mass: Any, kind: str, favorite: bool, limit: int) -> list[dict[str, Any]]:
    args: dict[str, Any] = {"limit": limit}
    if favorite:
        args["favorite"] = True
    items = await mass.send_command(f"music/{LIBRARY_LISTS[kind]}/library_items", **args)
    return [{**item_out(mass, it), "owner": None} for it in items or []]


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/library",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("tab"): vol.In(list(_TABS)),
        vol.Optional("limit", default=50): vol.All(int, vol.Range(min=1, max=500)),
    }
)
@websocket_api.async_response
async def ws_library(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        mass, _pid, _qid = target(hass, connection, msg["entity_id"], POLICY_READ)
        tab = _TABS[msg["tab"]]
        if "history" in tab:
            return await _history(mass, tab["history"], msg["limit"])
        limit = tab.get("each") or msg["limit"]
        kinds = tab["types"]
        if len(kinds) == 1:
            return await _library_items(mass, kinds[0], bool(tab.get("favorite")), limit)
        parts = await asyncio.gather(
            *(_library_items(mass, kind, bool(tab.get("favorite")), limit) for kind in kinds), return_exceptions=True
        )
        return [row for part in parts if not isinstance(part, BaseException) for row in part]

    await run(connection, msg, _do())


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
        mass, _pid, _qid = target(hass, connection, msg["entity_id"], POLICY_READ if want is None else POLICY_CONTROL)
        uri = msg.get("uri") or playing_uri(hass, msg["entity_id"])
        if not uri or "://" not in uri:
            return {"uri": uri, "favorite": None}
        if want:
            try:
                await mass.send_command("music/favorites/add_item", item=uri)
            finally:
                watcher(hass).forget_favorites(mass)
            return {"uri": uri, "favorite": True}
        item = plain(await mass.send_command("music/item_by_uri", uri=uri)) or {}
        if want is None:
            return {"uri": uri, "favorite": bool(item.get("favorite"))}
        media_type = val(item.get("media_type"))
        try:
            lib = item if item.get("provider") == "library" else plain(await mass.send_command(
                "music/get_library_item", media_type=media_type,
                item_id=item.get("item_id"), provider_instance_id_or_domain=item.get("provider"),
            )) or {}
            if lib.get("item_id") is not None:
                await mass.send_command("music/favorites/remove_item", media_type=media_type, library_item_id=lib["item_id"])
        finally:
            watcher(hass).forget_favorites(mass)
        return {"uri": uri, "favorite": False}

    await run(connection, msg, _do())


def _in_sources(obj: Any, only: list[str]) -> bool:
    prov = obj.get("provider") if isinstance(obj, dict) else None
    return bool(prov) and (prov in only or prov.split("--")[0] in only)


def _words(text: Any) -> list[str]:
    return re.findall(r"\w+", str(text or "").lower())


def _search_fields(obj: dict[str, Any]) -> tuple[str, list[str], list[str]]:
    title = str(obj.get("name") or "").lower()
    artists = [str(a.get("name") or "").lower() for a in obj.get("artists") or [] if isinstance(a, dict)]
    album = obj.get("album") if isinstance(obj.get("album"), dict) else {}
    other = [str(album.get("name") or "").lower(), str(obj.get("owner") or "").lower()]
    return title, artists, other


def _search_rank(obj: dict[str, Any], query: str) -> int | None:
    q = query.strip().lower()
    words = _words(q)
    title, artists, other = _search_fields(obj)
    fields = [title, *artists, *other]
    if q in (title, *artists):
        return 0
    if any(f.startswith(q) for f in (title, *artists)):
        return 1
    have = {w for f in fields for w in _words(f)}
    if words and all(any(h.startswith(w) for h in have) for w in words):
        return 2
    joined = " ".join(fields)
    if words and all(w in joined for w in words):
        return 3
    return None


def _twin_key(obj: dict[str, Any]) -> tuple[str, str, str] | None:
    title, artists, _other = _search_fields(obj)
    return (str(val(obj.get("media_type")) or ""), title, artists[0]) if artists and artists[0] else None


def _matching_artists(artists: Any, query: str, count: int = 2) -> list[dict[str, Any]]:
    q = query.strip().lower()
    hits = [a for a in (plain(x) for x in artists or []) if isinstance(a, dict) and q in str(a.get("name", "")).lower()]
    hits.sort(key=lambda a: str(a.get("name", "")).lower() != q)
    return hits[:count]


async def _artist_tracks(mass: Any, artist: dict[str, Any]) -> list[dict[str, Any]]:
    refs = [(artist.get("item_id"), artist.get("provider"))] + [
        (m.get("item_id"), m.get("provider_instance"))
        for m in artist.get("provider_mappings") or [] if isinstance(m, dict) and m.get("available", True)
    ]
    for item_id, prov in refs:
        if item_id is None or not prov:
            continue
        found = await attempt(mass.send_command(
            "music/artists/artist_tracks", item_id=item_id, provider_instance_id_or_domain=prov
        ))
        if found:
            return [plain(t) for t in found]
    return []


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
        mass, _pid, _qid = target(hass, connection, msg["entity_id"], POLICY_READ)
        limit = msg["limit"]
        only = msg.get("providers") or None
        args = {"search_query": msg["query"], "media_types": list(_SEARCH_GROUPS.values()), "limit": limit}
        if only:
            args["providers"] = only
        res = plain(await mass.send_command("music/search", **args)) or {}
        groups = {key: [plain(x) for x in res.get(key) or []] for key in _SEARCH_GROUPS}
        extra = await asyncio.gather(*(_artist_tracks(mass, a) for a in _matching_artists(groups["artists"], msg["query"])))
        for more in extra:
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
                item = item_out(mass, obj)
                item["duration"] = obj.get("duration")
                item["source"] = item_source(mass, obj)
                out.append(item)
        return out

    await run(connection, msg, _do())


COMMANDS = (ws_providers, ws_browse, ws_library, ws_favorite, ws_search)
