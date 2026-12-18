from __future__ import annotations

import asyncio
import logging
import math
import re
from collections.abc import Iterable
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .helpers import check, group_targets, plain, playing_uri, resolve, run
from .info import genres

_LOGGER = logging.getLogger(__name__)
_DATA = f"{DOMAIN}_auto_dsp"
_DELAY = 1.5
_SAVE_DELAY = 1.0
_DEFAULT = "Flat"
_END = "(?![a-z])"
_KEYS = ("media_content_id",)

FREQS = (60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000)
EQ_MAX = 12.0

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


def preset_for(found: list[str]) -> str:
    for genre in found:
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


def _band(index: int, gain: float) -> dict[str, Any]:
    return {"frequency": FREQS[index], "q": _QS[index], "gain": gain, "type": "peak", "enabled": True, "channel": "ALL"}


def normalize(config: dict[str, Any]) -> dict[str, Any]:
    filters = []
    for f in config.get("filters") or []:
        if isinstance(f, dict) and f.get("type") == "parametric_eq":
            bands = []
            for b in f.get("bands") or []:
                freq = b.get("frequency") if isinstance(b, dict) else None
                bands.append({**b, "q": _QS[FREQS.index(freq)]} if freq in FREQS else b)
            f = {**f, "bands": bands}
        filters.append(f)
    return {**config, "filters": filters}


def _peq(config: dict[str, Any] | None) -> dict[str, Any] | None:
    return next((f for f in (config or {}).get("filters") or [] if isinstance(f, dict) and f.get("type") == "parametric_eq"), None)


def _clamp(value: Any) -> float:
    return max(-EQ_MAX, min(EQ_MAX, round(float(value or 0), 1)))


def eq_state(config: dict[str, Any] | None) -> dict[str, Any]:
    config = config or {}
    peq = _peq(config) or {}
    bands = [b for b in peq.get("bands") or [] if isinstance(b, dict) and b.get("frequency")]
    gains = []
    for f in FREQS:
        band = next((b for b in bands if abs(float(b["frequency"]) - f) / f < 0.12), None)
        gains.append(_clamp(band.get("gain")) if band else 0.0)
    return {
        "enabled": bool(config.get("enabled")) and peq.get("enabled", True) is not False,
        "preamp": _clamp(peq.get("preamp")),
        "gains": gains,
    }


def _with_peq(config: dict[str, Any] | None, enabled: bool, preamp: float, gains: Iterable[float]) -> dict[str, Any]:
    base = dict(config or {})
    filters = list(base.get("filters") or [])
    old = _peq(base)
    peq = {
        **(old or {}),
        "type": "parametric_eq",
        "enabled": enabled,
        "preamp": preamp,
        "bands": [_band(i, g) for i, g in enumerate(gains)],
    }
    others = any(f is not old and isinstance(f, dict) and f.get("enabled") for f in filters)
    filters = [peq if f is old else f for f in filters] if old else [*filters, peq]
    return {"output_gain": 0, **base, "enabled": enabled or others, "filters": filters}


def with_eq(config: dict[str, Any] | None, enabled: bool, preamp: float, gains: list[float]) -> dict[str, Any]:
    return _with_peq(config, enabled, _clamp(preamp), [_clamp(g) for g in gains])


def with_preset(config: dict[str, Any] | None, gains: tuple[float, ...]) -> dict[str, Any]:
    return _with_peq(config, True, (_peq(config) or {}).get("preamp", 0), gains)


def matching_preset(gains: Iterable[float]) -> str | None:
    gains = tuple(gains)
    return next((n for n, p in PRESETS.items() if all(abs(a - b) < 0.05 for a, b in zip(p, gains))), None)


def next_preset(current: str | None, step: int) -> str:
    names = list(PRESETS)
    if current not in PRESETS:
        return names[0 if step > 0 else -1]
    return names[(names.index(current) + step) % len(names)]


def overridden(config: dict[str, Any] | None, preset: str | None) -> bool:
    gains = PRESETS.get(preset or "")
    peq = _peq(config)
    if gains is None or peq is None:
        return False
    if not config.get("enabled", True) or not peq.get("enabled", True):
        return True
    found = {b.get("frequency"): b.get("gain") or 0 for b in peq.get("bands") or [] if isinstance(b, dict)}
    return any(abs(found.get(f, 0) - g) > 0.05 for f, g in zip(FREQS, gains))


async def _stored(mass: Any, player_id: str) -> dict[str, Any]:
    return plain(await mass.send_command("config/players/dsp/get", player_id=player_id)) or {}


def _listeners(hass: HomeAssistant) -> set[Any]:
    return hass.data.setdefault(f"{_DATA}_listeners", set())


class AutoDsp:

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store: Store[dict[str, Any]] = Store(hass, 1, _DATA)
        self.players: dict[str, str] = {}
        self.pending: dict[str, asyncio.TimerHandle] = {}
        self.tasks: dict[str, asyncio.Task] = {}
        self.unsub: Any = None
        self.listeners = _listeners(hass)
        self.eq: dict[str, dict[str, Any]] = {}
        self.edits: dict[str, dict[str, Any]] = {}
        self.lock = asyncio.Lock()

    def _notify(self, entity_id: str) -> None:
        for listener in list(self.listeners):
            listener(entity_id)

    def _remember(self, entity_id: str, eq: dict[str, Any]) -> None:
        if self.eq.get(entity_id) != eq:
            self.eq[entity_id] = eq
            self._notify(entity_id)

    async def read(self, entity_id: str) -> None:
        async with self.lock:
            mass, player_id = resolve(self.hass, entity_id)
            config = await _stored(mass, player_id)
            if entity_id not in self.edits:
                self._remember(entity_id, eq_state(config))

    async def edit(self, entity_ids: list[str], eq: dict[str, Any]) -> None:
        for entity_id in entity_ids:
            self.edits[entity_id] = self.eq[entity_id] = eq
        self.set(entity_ids, False)
        await asyncio.sleep(_SAVE_DELAY)
        async with self.lock:
            targets = [e for e in entity_ids if self.edits.get(e) is eq]
            if not targets:
                return
            try:
                await self._write(targets, eq)
            except Exception:
                for entity_id in targets:
                    if self.edits.get(entity_id) is eq:
                        self.eq.pop(entity_id, None)
                raise
            finally:
                for entity_id in targets:
                    if self.edits.get(entity_id) is eq:
                        del self.edits[entity_id]

    async def _write(self, entity_ids: list[str], eq: dict[str, Any]) -> None:
        results = await asyncio.gather(*(self._write_player(e, eq) for e in entity_ids), return_exceptions=True)
        if isinstance(results[0], Exception):
            raise results[0]
        for entity_id, result in zip(entity_ids[1:], results[1:]):
            if isinstance(result, Exception):
                _LOGGER.warning("Could not apply DSP to %s: %s", entity_id, result)
                if self.edits.get(entity_id) is eq:
                    self.eq.pop(entity_id, None)

    async def _write_player(self, entity_id: str, eq: dict[str, Any]) -> None:
        mass, player_id = resolve(self.hass, entity_id)
        current = await _stored(mass, player_id)
        config = normalize(with_eq(current, **eq))
        if config != current:
            await mass.send_command("config/players/dsp/save", player_id=player_id, config=config)

    async def load(self) -> None:
        data = await self.store.async_load() or {}
        self.players = {k: str(v or "") for k, v in (data.get("players") or {}).items()}
        self._track()
        for entity_id in self.players:
            self.schedule(entity_id)

    def _track(self) -> None:
        if self.unsub:
            self.unsub()
            self.unsub = None
        if self.players:
            self.unsub = async_track_state_change_event(self.hass, list(self.players), self._changed)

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
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if entity_id not in self.players or new is None:
            return
        if old is not None and all(old.attributes.get(k) == new.attributes.get(k) for k in _KEYS):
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
        uri = playing_uri(self.hass, entity_id)
        if not uri:
            return
        try:
            mass, player_id = resolve(self.hass, entity_id)
        except HomeAssistantError:
            return
        preset = preset_for(await genres(mass, uri))
        if entity_id not in self.players or playing_uri(self.hass, entity_id) != uri:
            return
        try:
            async with self.lock:
                current = await _stored(mass, player_id)
                if entity_id not in self.players:
                    return
                if overridden(current, self.players[entity_id]):
                    self.tasks.pop(entity_id, None)
                    self.eq[entity_id] = eq_state(current)
                    self.set([entity_id], False)
                    return
                config = with_preset(current, PRESETS[preset])
                if config != current:
                    self.eq.pop(entity_id, None)
                    await mass.send_command("config/players/dsp/save", player_id=player_id, config=config)
                self.eq[entity_id] = eq_state(config)
        except Exception as err:
            _LOGGER.warning("Could not apply the %s preset to %s: %s", preset, entity_id, err)
            return
        if entity_id in self.players and self.players[entity_id] != preset:
            self.players[entity_id] = preset
            self.save()
        self._notify(entity_id)

    def set(self, entity_ids: list[str], enabled: bool) -> None:
        for entity_id in entity_ids:
            if enabled:
                self.players.setdefault(entity_id, "")
                self.schedule(entity_id)
            else:
                self.players.pop(entity_id, None)
                self.cancel(entity_id)
            self._notify(entity_id)
        self._track()
        self.save()


async def async_setup_auto_dsp(hass: HomeAssistant) -> None:
    if _DATA in hass.data:
        return
    auto = hass.data[_DATA] = AutoDsp(hass)
    await auto.load()


@callback
def async_unload_auto_dsp(hass: HomeAssistant) -> None:
    if auto := hass.data.pop(_DATA, None):
        auto.unload()


def _auto(hass: HomeAssistant) -> AutoDsp:
    auto: AutoDsp | None = hass.data.get(_DATA)
    if auto is None:
        raise HomeAssistantError("MAestro Player is not loaded")
    return auto


def auto_state(hass: HomeAssistant, entity_id: str) -> dict[str, Any]:
    auto: AutoDsp | None = hass.data.get(_DATA)
    players = auto.players if auto else {}
    eq = auto.eq.get(entity_id) if auto else None
    preset = matching_preset(eq["gains"]) if eq else players.get(entity_id) or None
    return {"auto": entity_id in players, "preset": preset, **(eq or {})}


def listen_auto(hass: HomeAssistant, listener) -> Any:
    listeners = _listeners(hass)
    listeners.add(listener)
    return lambda: listeners.discard(listener)


def edited(eq: dict[str, Any], msg: dict[str, Any]) -> dict[str, Any]:
    preset = next_preset(matching_preset(eq["gains"]), msg["step"]) if "step" in msg else msg.get("preset")
    if preset:
        return {**eq, "enabled": True, "gains": [_clamp(g) for g in PRESETS[preset]]}
    return {
        "enabled": msg.get("enabled", eq["enabled"]),
        "preamp": _clamp(msg.get("preamp", eq["preamp"])),
        "gains": [_clamp(g) for g in msg.get("gains", eq["gains"])],
    }


@websocket_api.websocket_command(
    {vol.Required("type"): "maestro_player/player/dsp/get", vol.Required("entity_id"): cv.entity_id}
)
@websocket_api.async_response
async def ws_dsp_get(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        check(connection, msg["entity_id"], POLICY_READ)
        resolve(hass, msg["entity_id"])
        await _auto(hass).read(msg["entity_id"])
        return {**auto_state(hass, msg["entity_id"]), "presets": list(PRESETS)}

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/dsp/save",
        vol.Required("entity_id"): cv.entity_id,
        vol.Exclusive("preset", "source"): vol.In(list(PRESETS)),
        vol.Exclusive("step", "source"): vol.In([-1, 1]),
        vol.Exclusive("gains", "source"): vol.All([vol.Coerce(float)], vol.Length(min=len(FREQS), max=len(FREQS))),
        vol.Optional("enabled"): bool,
        vol.Optional("preamp"): vol.Coerce(float),
    }
)
@websocket_api.async_response
async def ws_dsp_save(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        targets = group_targets(hass, msg["entity_id"])
        for t in targets:
            check(connection, t, POLICY_CONTROL)
            resolve(hass, t)
        auto = _auto(hass)
        if msg["entity_id"] not in auto.eq:
            await auto.read(msg["entity_id"])
        await auto.edit(targets, edited(auto.eq[msg["entity_id"]], msg))
        return auto_state(hass, msg["entity_id"])

    await run(connection, msg, _do())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "maestro_player/player/dsp/auto",
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("enabled"): bool,
    }
)
@websocket_api.async_response
async def ws_dsp_auto(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    async def _do():
        targets = group_targets(hass, msg["entity_id"])
        for t in targets:
            check(connection, t, POLICY_CONTROL)
        _auto(hass).set(targets, msg["enabled"])
        return auto_state(hass, msg["entity_id"])

    await run(connection, msg, _do())


COMMANDS = (ws_dsp_get, ws_dsp_save, ws_dsp_auto)
