from __future__ import annotations

import asyncio
import re
import time
from typing import Any

from .helpers import attempt, get_queue, image, links, val

_TTL = 120
_SIZE = 256
_TIME = re.compile(r"\[(\d+):(\d+(?:\.\d+)?)\]")
_TAG = re.compile(r"\[[^\]]*\]")
_items: dict[tuple[int, str], tuple[float, dict[str, Any]]] = {}
_pending: dict[tuple[int, str], asyncio.Future] = {}


async def lookup(mass: Any, uri: str | None) -> dict[str, Any]:
    if not uri or "://" not in uri:
        return {}
    key = (id(mass), uri)
    hit = _items.get(key)
    if hit and time.monotonic() - hit[0] < _TTL:
        return hit[1]
    if key in _pending:
        waiting = _pending[key]
        try:
            return await asyncio.shield(waiting)
        except asyncio.CancelledError:
            if waiting.cancelled():
                return {}
            raise
    future = asyncio.get_running_loop().create_future()
    _pending[key] = future
    try:
        found = await attempt(mass.send_command("music/item_by_uri", uri=uri))
        result = found if isinstance(found, dict) else {}
        if result:
            _items[key] = (time.monotonic(), result)
            if len(_items) > _SIZE:
                oldest = min(_items, key=lambda k: _items[k][0])
                del _items[oldest]
        future.set_result(result)
        return result
    except BaseException:
        future.cancel()
        raise
    finally:
        _pending.pop(key, None)


def synced_lyrics(lrc: Any) -> list[list[Any]]:
    rows = []
    for line in lrc.splitlines() if isinstance(lrc, str) else ():
        text = _TAG.sub("", line).strip()
        rows += [[int(m) * 60 + float(s), text] for m, s in _TIME.findall(line)]
    return sorted(rows, key=lambda row: row[0])


def _ref_uri(ref: Any) -> str | None:
    return ref.get("uri") if isinstance(ref, dict) else None


async def genres(mass: Any, uri: str | None) -> list[str]:
    track = await lookup(mass, uri)
    found = list((track.get("metadata") or {}).get("genres") or [])
    for ref in (track.get("album"), *(track.get("artists") or [])[:1]):
        if found:
            break
        other = await lookup(mass, _ref_uri(ref))
        found = list((other.get("metadata") or {}).get("genres") or [])
    return found


async def media_info(mass: Any, uri: str | None) -> dict[str, Any]:
    if not uri or "://" not in uri:
        return {"uri": uri}
    track = await lookup(mass, uri)
    meta = track.get("metadata") or {}
    is_track = val(track.get("media_type")) == "track"
    info: dict[str, Any] = {
        "uri": uri,
        "media_type": val(track.get("media_type")),
        "title": track.get("name"),
        "image": image(track),
        "track_description": meta.get("description"),
        "genres": list(meta.get("genres") or []),
        "links": links(meta),
    }
    artists = track.get("artists") or []
    album_ref = track.get("album")
    artist_uri = _ref_uri(artists[0]) if artists else None
    album_uri = _ref_uri(album_ref)

    async def _lyrics():
        return await attempt(mass.send_command("metadata/get_track_lyrics", track=track)) if is_track else None

    lyrics, artist, album = await asyncio.gather(_lyrics(), lookup(mass, artist_uri), lookup(mass, album_uri))
    if is_track:
        text, lrc = (*lyrics, None, None)[:2] if isinstance(lyrics, (list, tuple)) else (lyrics if isinstance(lyrics, str) else None, None)
        info["lyrics"] = text or meta.get("lyrics")
        info["synced"] = synced_lyrics(lrc or meta.get("lrc_lyrics"))
    if artist_uri:
        am = artist.get("metadata") or {}
        info["artist"] = artist.get("name") or artists[0].get("name")
        info["artist_description"] = am.get("description")
        info["artist_image"] = image(artist)
        info["genres"] = info["genres"] or list(am.get("genres") or [])
        info["links"] = info["links"] or links(am)
    if album_uri:
        alm = album.get("metadata") or {}
        info["album"] = album.get("name") or album_ref.get("name")
        info["year"] = album.get("year")
        info["album_description"] = alm.get("description")
        info["album_review"] = alm.get("review")
        info["label"] = alm.get("label")
        info["image"] = info["image"] or image(album)
    info["genres"] = info["genres"][:8]
    info["links"] = info["links"][:6]
    return info


async def waveform(mass: Any, qid: str) -> list[float] | None:
    queue = await get_queue(mass, qid)
    item = queue.get("current_item") or {}
    details = item.get("streamdetails") or {}
    media = item.get("media_item") or {}
    if val(media.get("media_type")) != "track" or not details.get("item_id"):
        return None
    bins = await attempt(mass.send_command(
        "audio_analysis/wave_form",
        item_id=details["item_id"], provider_instance_id_or_domain=details.get("provider"),
    ))
    return [round(float(v), 3) for v in bins] if bins else None
