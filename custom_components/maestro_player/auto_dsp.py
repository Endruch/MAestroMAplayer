from __future__ import annotations

import asyncio
import logging
import math
import re
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.const import EVENT_STATE_CHANGED
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .player import _check, _members, _plain, _playing_uri, _resolve, _run, _try

_LOGGER = logging.getLogger(__name__)
_DATA = f"{DOMAIN}_auto_dsp"
_DELAY = 1.5
_DEFAULT = "Flat"
_END = "(?![a-z])"

FREQS = (60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000)

PRESETS: dict[str, tuple[float, ...]] = {
    "Flat": (0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    "Classical": (0, 0, 0, 0, 0, 0, -7.2, -7.2, -7.2, -9.6),
    "Club": (0, 0, 8, 5.6, 5.6, 5.6, 3.2, 0, 0, 0),
    "Dance": (9.6, 7.2, 2.4, 0, 0, -5.6, -7.2, -7.2, 0, 0),
    "Full Bass": (9.6, 9.6, 9.6, 5.6, 1.6, -4, -8, -10.4, -11.2, -11.2),
    "Full Bass & Treble": (7.2, 5.6, 0, -7.2, -4.8, 1.6, 8, 11.2, 12, 12),
    "Full Treble": (-9.6, -9.6, -9.6, -4, 2.4, 11.2, 12, 12, 12, 12),
    "Laptop / Headphones": (4.8, 11.2, 5.6, -3.2, -2.4, 1.6, 4.8, 9.6, 12, 12),
    "Large Hall": (10.4, 10.4, 5.6, 5.6, 0, -4.8, -4.8, -4.8, 0, 0),
    "Live": (-4.8, 0, 4, 5.6, 5.6, 5.6, 4, 2.4, 2.4, 2.4),
    "Party": (7.2, 7.2, 0, 0, 0, 0, 0, 0, 7.2, 7.2),
    "Pop": (-1.6, 4.8, 7.2, 8, 5.6, 0, -2.4, -2.4, -1.6, -1.6),
    "Reggae": (0, 0, 0, -5.6, 0, 6.4, 6.4, 0, 0, 0),
    "Rock": (8, 4.8, -5.6, -8, -3.2, 4, 8.8, 11.2, 11.2, 11.2),
    "Ska": (-2.4, -4.8, -4, 0, 4, 5.6, 8.8, 9.6, 11.2, 9.6),
    "Soft": (4.8, 1.6, 0, -2.4, 0, 4, 8, 9.6, 11.2, 12),
    "Soft Rock": (4, 4, 2.4, 0, -4, -5.6, -3.2, 0, 2.4, 8.8),
    "Techno": (8, 5.6, 0, -5.6, -4.8, 0, 8, 9.6, 9.6, 8.8),
}

GENRES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("soft rock", "yacht rock", "adult contemporary"), "Soft Rock"),
    (("classical", "orchestra", "symphon", "opera", "baroque", "chamber", "soundtrack", "score"), "Classical"),
    (("hip hop", "hip-hop", "rap", "trap", "r&b", "rnb", "grime", "drill"), "Full Bass"),
    (("reggaeton", "dancehall", "reggae", "dub"), "Reggae"),
    (("ska",), "Ska"),
    (("techno", "trance", "electro", "drum and bass", "drum & bass", "dubstep", "industrial", "edm"), "Techno"),
    (("dance", "house", "disco", "eurodance"), "Dance"),
    (("club",), "Club"),
    (("party",), "Party"),
    (("live",), "Live"),
    (("metal", "punk", "grunge", "hard rock", "rock", "alternative", "indie"), "Rock"),
    (("pop", "k-pop", "j-pop", "synth"), "Pop"),
    (("jazz", "blues", "soul", "funk", "acoustic", "folk", "country", "singer", "ambient", "chill", "lounge", "new age", "easy listening"), "Soft"),
)


def _q(index: int) -> float:
    f = FREQS[index]
    lo = FREQS[index - 1] if index else f / 2
    hi = FREQS[index + 1] if index + 1 < len(FREQS) else min(f * 2, 20000)
    n = max(0.25, math.log2(hi / lo) / 2)
    return round(math.sqrt(2**n) / (2**n - 1), 3)


_QS = tuple(_q(i) for i in range(len(FREQS)))


def preset_for(genres: list[str]) -> str:
    for genre in genres:
        text = str(genre or "").lower()
        best: tuple[int, str] | None = None
        for keys, preset in GENRES:
            for key in keys:
                match = re.search(rf"(?<![a-z]){re.escape(key)}{_END if len(key) <= 4 else ''}", text)
                if match and (best is None or match.start() < best[0]):
                    best = (match.start(), preset)
        if best:
            return best[1]
    return _DEFAULT


def with_preset(config: dict[str, Any] | None, gains: tuple[float, ...]) -> dict[str, Any]:
    base = dict(config or {})
    filters = list(base.get("filters") or [])
    old = next((f for f in filters if f.get("type") == "parametric_eq"), None)
    peq = {
        **(old or {}),
        "type": "parametric_eq",
        "enabled": True,
        "preamp": (old or {}).get("preamp", 0),
        "bands": [
            {"frequency": f, "q": _QS[i], "gain": gains[i], "type": "peak", "enabled": True, "channel": "ALL"}
            for i, f in enumerate(FREQS)
        ],
    }
    filters = [peq if f is old else f for f in filters] if old else [*filters, peq]
    return {"output_gain": 0, **base, "enabled": True, "filters": filters}


class AutoDsp:

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store: Store[dict[str, Any]] = Store(hass, 1, _DATA)
        self.players: dict[str, str] = {}
        self.pending: dict[str, asyncio.TimerHandle] = {}
        self.tasks: dict[str, asyncio.Task] = {}
        self.unsub: Any = None

    async def load(self) -> None:
        data = await self.store.async_load() or {}
        self.players = {k: str(v or "") for k, v in (data.get("players") or {}).items()}
        self.unsub = self.hass.bus.async_listen(EVENT_STATE_CHANGED, self._changed)
        for entity_id in self.players:
            self.schedule(entity_id)

    @callback
    def unload(self) -> None:
        if self.unsub:
            self.unsub()
            self.unsub = None
        for entity_id in list(self.pending) + list(self.tasks):
            self.cancel(entity_id)

    def save(self) -> None:
        self.store.async_delay_save(lambda: {"players": self.players}, 2)

    @callback
    def _changed(self, event: Event) -> None:
        entity_id = event.data.get("entity_id")
        if entity_id not in self.players:
            return
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if new is None:
            return
        keys = ("media_content_id", "media_title", "media_artist")
        if old is not None and all(old.attributes.get(k) == new.attributes.get(k) for k in keys):
            return
        self.schedule(entity_id)

    @callback
    def cancel(self, entity_id: str) -> None:
        if handle := self.pending.pop(entity_id, None):
            handle.cancel()
        if task := self.tasks.pop(entity_id, None):
            task.cancel()

    @callback
    def schedule(self, entity_id: str) -> None:
        self.cancel(entity_id)
        self.pending[entity_id] = self.hass.loop.call_later(_DELAY, self._start, entity_id)

    @callback
    def _start(self, entity_id: str) -> None:
        self.pending.pop(entity_id, None)
        self.tasks[entity_id] = self.hass.async_create_task(self.apply(entity_id))

    async def apply(self, entity_id: str) -> None:
        try:
            await self._apply(entity_id)
        finally:
            if self.tasks.get(entity_id) is asyncio.current_task():
                self.tasks.pop(entity_id, None)

    async def _apply(self, entity_id: str) -> None:
        if entity_id not in self.players:
            return
        try:
            mass, player_id = _resolve(self.hass, entity_id)
        except HomeAssistantError:
            return
        uri = _playing_uri(self.hass, entity_id)
        preset = preset_for(await _genres(mass, uri))
        if entity_id not in self.players or _playing_uri(self.hass, entity_id) != uri:
            return
        try:
            current = _plain(await mass.send_command("config/players/dsp/get", player_id=player_id)) or {}
            config = with_preset(current, PRESETS[preset])
            if entity_id not in self.players:
                return
            if config != current:
                await mass.send_command("config/players/dsp/save", player_id=player_id, config=config)
        except Exception as err:
            _LOGGER.warning("Could not apply the %s preset to %s: %s", preset, entity_id, err)
            return
        if entity_id in self.players and self.players[entity_id] != preset:
            self.players[entity_id] = preset
            self.save()

    def set(self, entity_ids: list[str], enabled: bool) -> None:
        for entity_id in entity_ids:
            if enabled:
                self.players.setdefault(entity_id, "")
                self.schedule(entity_id)
            else:
                self.players.pop(entity_id, None)
                self.cancel(entity_id)
        self.save()


async def _genres(mass: Any, uri: str | None) -> list[str]:
    if not uri or "://" not in uri:
        return []
    item = await _try(mass.send_command("music/item_by_uri", uri=uri)) or {}
    found = list((item.get("metadata") or {}).get("genres") or [])
    refs = [item.get("album"), *(item.get("artists") or [])[:1]]
    for ref in refs:
        if found:
            break
        ref_uri = ref.get("uri") if isinstance(ref, dict) else None
        if ref_uri:
            other = await _try(mass.send_command("music/item_by_uri", uri=ref_uri)) or {}
            found = list((other.get("metadata") or {}).get("genres") or [])
    return found


async def async_setup_auto_dsp(hass: HomeAssistant) -> None:
    if _DATA in hass.data:
        return
    auto = hass.data[_DATA] = AutoDsp(hass)
    await auto.load()
    if not hass.data.get(f"{_DATA}_ws"):
        hass.data[f"{_DATA}_ws"] = True
        websocket_api.async_register_command(hass, ws_dsp_auto)


@callback
def async_unload_auto_dsp(hass: HomeAssistant) -> None:
    if auto := hass.data.pop(_DATA, None):
        auto.unload()


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/dsp/auto",
        vol.Required("entity_id"): cv.entity_id,
        vol.Optional("enabled"): bool,
    }
)
@websocket_api.async_response
async def ws_dsp_auto(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        entity_id = msg["entity_id"]
        auto: AutoDsp | None = hass.data.get(_DATA)
        if auto is None:
            raise HomeAssistantError("MAestro Player is not loaded")
        _check(connection, entity_id, POLICY_READ)
        if "enabled" in msg:
            targets = [entity_id, *(m for m in _members(hass, entity_id) if m != entity_id)]
            for target in targets:
                _check(connection, target, POLICY_CONTROL)
            auto.set(targets, msg["enabled"])
        return {
            "enabled": entity_id in auto.players,
            "preset": auto.players.get(entity_id) or None,
            "presets": [[name, list(gains)] for name, gains in PRESETS.items()],
        }

    await _run(connection, msg, _do())
