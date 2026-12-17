from __future__ import annotations

import asyncio
import logging
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_track_state_change_event

from .dsp import auto_state, listen_auto
from .helpers import attempt, check, get_queue, name, playing_entity, resolve, source_name, station, uri_type
from .info import media_info, waveform
from .queue import QueueWatcher, watcher

_LOGGER = logging.getLogger(__name__)
_DEBOUNCE = 0.3
_INFO_DELAY = 0.9
_WAVE_TRIES = 8
_WAVE_RETRY = 15.0
_ACTIVE = ("playing", "paused", "buffering", "idle", "on")


def _is_stream(uri: str) -> bool:
    return "://radio/" in uri


def rooms(hass: HomeAssistant, main: str) -> list[str]:
    found = [
        e.entity_id for e in er.async_get(hass).entities.values()
        if e.platform == "music_assistant" and e.entity_id.startswith("media_player.")
        and e.entity_id != main and not e.hidden_by and not e.disabled_by
    ]
    return [main, *sorted(found, key=lambda x: name(hass, x).lower())]


class StatusFeed:

    def __init__(self, hass: HomeAssistant, connection: Any, msg_id: int, entity_id: str) -> None:
        self.hass = hass
        self.connection = connection
        self.msg_id = msg_id
        self.entity_id = entity_id
        self.sent: dict[str, Any] = {}
        self.tracked: tuple[str, ...] = ()
        self.unsub_state = None
        self.handle: asyncio.TimerHandle | None = None
        self.task: asyncio.Task | None = None
        self.qid: str | None = None
        self.info_key: str | None = None
        self.info: dict[str, Any] | None = None
        self.info_job: asyncio.Task | None = None
        self.wave_key: str | None = None
        self.wave: dict[str, Any] | None = None
        self.wave_job: asyncio.Task | None = None
        self.closed = False
        self.unsub_watch = watcher(hass).listen(self._on_queue)
        self.unsub_auto = listen_auto(hass, self._on_auto)
        self._track()
        self._schedule(0)

    def _track(self) -> None:
        ids = tuple(dict.fromkeys((self.entity_id, playing_entity(self.hass, self.entity_id))))
        if ids == self.tracked:
            return
        if self.unsub_state:
            self.unsub_state()
        self.tracked = ids
        self.unsub_state = async_track_state_change_event(self.hass, list(ids), self._on_state)

    @callback
    def _on_state(self, _event: Any) -> None:
        self._track()
        self._schedule()

    @callback
    def _on_queue(self, kind: str, qid: str, _data: Any) -> None:
        if kind == "media" or (qid and qid == self.qid):
            self._schedule()

    @callback
    def _on_auto(self, entity_id: str) -> None:
        if entity_id in self.tracked:
            self._schedule(0)

    def _schedule(self, delay: float = _DEBOUNCE) -> None:
        if self.closed or self.handle:
            return
        self.handle = self.hass.loop.call_later(delay, self._fire)

    @callback
    def _fire(self) -> None:
        self.handle = None
        if self.closed:
            return
        if self.task and not self.task.done():
            self._schedule()
            return
        self.task = self.hass.async_create_task(self.refresh())

    async def refresh(self) -> None:
        try:
            snapshot = await self._snapshot()
        except Exception as err:
            _LOGGER.debug("Status of %s failed: %r", self.entity_id, err)
            return
        if self.closed:
            return
        changed = {k: v for k, v in snapshot.items() if k not in self.sent or self.sent[k] != v}
        if changed:
            self.sent.update(changed)
            self.connection.send_message(websocket_api.event_message(self.msg_id, changed))

    async def _snapshot(self) -> dict[str, Any]:
        lead = playing_entity(self.hass, self.entity_id)
        state = self.hass.states.get(lead)
        attrs = dict(state.attributes) if state else {}
        uri = attrs.get("media_content_id") if state and state.state in _ACTIVE else None
        try:
            mass, player_id = resolve(self.hass, self.entity_id)
        except HomeAssistantError:
            mass = None
        self.qid = attrs.get("active_queue") or (player_id if mass else None)
        queue = None
        fav_uri = uri
        if mass and uri and attrs.get("active_queue"):
            raw = QueueWatcher._cached_queue(mass, self.qid) or await attempt(get_queue(mass, self.qid)) or {}
            fav_uri = station(raw) or uri
            queue = {
                "uri": uri,
                "dynamic": bool(raw.get("is_dynamic")),
                "source": source_name(mass, raw.get("current_item")),
                "items": int(raw.get("items") or 0),
                "elapsed": raw.get("elapsed_time"),
                "updated": raw.get("elapsed_time_last_updated"),
            }
        self._follow_info(mass, uri)
        self._follow_wave(mass, uri, attrs)
        return {
            "queue": queue,
            "favorite": await self._favorite(mass, fav_uri),
            "info": self.info,
            "wave": self.wave,
            "library": watcher(self.hass).library,
            "eq": auto_state(self.hass, self.entity_id),
            "rooms": rooms(self.hass, self.entity_id),
        }

    async def _favorite(self, mass: Any, uri: str | None) -> dict[str, Any] | None:
        if not mass or not uri or "://" not in uri:
            return None
        kind = uri_type(uri)
        uris, loaded = await watcher(self.hass).favorite_uris(mass, {kind} if kind else set())
        if kind in loaded:
            return {"uri": uri, "on": uri in uris}
        item = await attempt(mass.send_command("music/item_by_uri", uri=uri)) or {}
        return {"uri": uri, "on": bool(item.get("favorite"))}

    def _follow_info(self, mass: Any, uri: str | None) -> None:
        if uri == self.info_key:
            return
        self.info_key = uri
        self.info = None
        if self.info_job:
            self.info_job.cancel()
            self.info_job = None
        if mass and uri and "://" in uri:
            self.info_job = self.hass.async_create_task(self._load_info(mass, uri))

    async def _load_info(self, mass: Any, uri: str) -> None:
        await asyncio.sleep(_INFO_DELAY)
        info = await media_info(mass, uri)
        if self.info_key == uri and not self.closed:
            self.info = info
            self._schedule(0)

    def _follow_wave(self, mass: Any, uri: str | None, attrs: dict[str, Any]) -> None:
        key = f"{uri}|{attrs.get('media_title')}|{attrs.get('media_duration')}" if uri and not _is_stream(uri) else None
        if key == self.wave_key:
            return
        self.wave_key = key
        self.wave = None
        if self.wave_job:
            self.wave_job.cancel()
            self.wave_job = None
        if mass and key and self.qid:
            self.wave_job = self.hass.async_create_task(self._load_wave(mass, key, self.qid))

    async def _load_wave(self, mass: Any, key: str, qid: str) -> None:
        for attempt_no in range(_WAVE_TRIES):
            if attempt_no:
                await asyncio.sleep(_WAVE_RETRY)
            bins = await attempt(waveform(mass, qid))
            if self.wave_key != key or self.closed:
                return
            if bins:
                self.wave = {"key": key, "bins": bins}
                self._schedule(0)
                return

    @callback
    def close(self) -> None:
        self.closed = True
        if self.handle:
            self.handle.cancel()
        for job in (self.task, self.info_job, self.wave_job):
            if job and not job.done():
                job.cancel()
        if self.unsub_state:
            self.unsub_state()
        self.unsub_watch()
        if self.unsub_auto:
            self.unsub_auto()


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/status", vol.Required("entity_id"): cv.entity_id}
)
@callback
def ws_status(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    entity_id = msg["entity_id"]
    try:
        check(connection, entity_id, POLICY_READ)
        mass, _player_id = resolve(hass, entity_id)
    except Unauthorized:
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Not allowed for this player")
        return
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "music_assistant_error", str(err))
        return
    watcher(hass).ensure(mass)
    feed = StatusFeed(hass, connection, msg["id"], entity_id)
    connection.subscriptions[msg["id"]] = feed.close
    connection.send_result(msg["id"])


COMMANDS = (ws_status,)
