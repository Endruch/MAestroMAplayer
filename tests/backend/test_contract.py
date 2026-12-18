import json
import re
import subprocess
import unittest
from pathlib import Path
from unittest import mock

from fakes import Connection, Hass, Mass, until
from stubs import ROOT, Exclusive, Marker, Optional, Required, load

player = load("player")
status = load("status")
queue = load("queue")
info = load("info")
dsp = load("dsp")
helpers = load("helpers")

WWW = ROOT / "maestro_player" / "www" / "player"
BRIDGE = Path(__file__).with_name("card_bridge.mjs")
PREFIX = "maestro_player/player/"
LIVING = "media_player.living"
TRACK = "library://track/1"
CALL = re.compile(
    r"(?<!\w)(?:_ws|_command|ws)\(\s*'(?P<a>[\w/]+)'"
    r"|\bplayerWS\([^,()]+,\s*[^,()]+,\s*'(?P<b>[\w/]+)'"
    r"|\bthis\._saveDsp\((?P<c>)"
    r"|type:\s*'maestro_player/player/(?P<d>[\w/]+)'"
)


def registered():
    commands = []
    with mock.patch.object(player.websocket_api, "async_register_command", lambda _h, fn: commands.append(fn), create=True):
        player.async_register_player(Hass())
    out = {}
    for fn in commands:
        schema = {key.args[0]: (key, value) for key, value in fn.schema.items()}
        out[schema.pop("type")[1].removeprefix(PREFIX)] = (fn, schema)
    return out


BACKEND = registered()


def balanced(text, start):
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack = []
    for i in range(start, len(text)):
        ch = text[i]
        if ch in pairs:
            stack.append(pairs[ch])
        elif stack and ch == stack[-1]:
            stack.pop()
            if not stack:
                return text[start:i + 1]
    return text[start:]


def split_top(body):
    parts, depth, cur = [], 0, ""
    for ch in body:
        depth += ch in "([{"
        depth -= ch in ")]}"
        if ch == "," and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    return [p.strip() for p in parts + [cur] if p.strip()]


def objects(text):
    out, i = [], 0
    while (i := text.find("{", i)) >= 0:
        obj = balanced(text, i)
        out.append(obj)
        i += len(obj)
    return out


def literal_keys(obj):
    sent, maybe = {}, set()
    for part in split_top(obj[1:-1]):
        if part.startswith("..."):
            for inner in objects(part):
                s, m = literal_keys(inner)
                maybe |= set(s) | m
            continue
        key, _, value = part.partition(":")
        sent[key.strip().strip("'")] = value.strip() or None
    return sent, maybe


def argument(text, pos, direct):
    rest = text[pos:].lstrip()
    if not direct:
        if not rest.startswith(","):
            return None
        rest = rest[1:].lstrip()
    out, depth = "", 0
    for ch in rest:
        if depth == 0 and ch in ",)":
            break
        depth += ch in "([{"
        depth -= ch in ")]}"
        out += ch
    return out.strip() or None


def card_calls():
    calls = []
    for path in sorted(WWW.glob("*.js")):
        text = path.read_text()
        for m in CALL.finditer(text):
            where = f"{path.name}:{text.count(chr(10), 0, m.start()) + 1}"
            if m.group("d") is not None:
                obj = balanced(text, text.rfind("{", 0, m.start()))
                sent, maybe = literal_keys(obj)
                sent.pop("type")
                calls.append((where, m.group("d"), sent, maybe, True))
                continue
            name = m.group("a") or m.group("b") or "dsp/save"
            arg = argument(text, m.end(), m.group("c") is not None)
            if arg is None:
                calls.append((where, name, {"entity_id": None}, set(), True))
            elif arg.startswith("{"):
                sent, maybe = literal_keys(arg)
                calls.append((where, name, {"entity_id": None, **sent}, maybe, True))
            else:
                maybe = set().union(*(set(literal_keys(o)[0]) | literal_keys(o)[1] for o in objects(arg))) if objects(arg) else set()
                calls.append((where, name, {"entity_id": None}, maybe, False))
    return calls


def node(mode, payload=None):
    done = subprocess.run(
        ["node", str(BRIDGE), mode], input=json.dumps(payload or {}), capture_output=True, text=True, timeout=30, check=True
    )
    return json.loads(done.stdout)


def with_defaults(schema, msg):
    out = dict(msg)
    for name, (key, _value) in schema.items():
        if isinstance(key, Optional) and "default" in key.kwargs and name not in out:
            out[name] = key.kwargs["default"]
    return out


class CommandContractTest(unittest.TestCase):
    calls = card_calls()

    def problems(self, name, sent, maybe, literal):
        if name not in BACKEND:
            return [f"unknown command {name}"]
        schema = BACKEND[name][1]
        out = [f"{name}: backend does not accept {k}" for k in sorted({*sent, *maybe} - set(schema))]
        if literal:
            need = {k for k, (key, _v) in schema.items() if isinstance(key, Required)}
            out += [f"{name}: card does not send required {k}" for k in sorted(need - set(sent))]
        groups = {}
        for k in sent:
            key = schema.get(k, (None,))[0]
            if isinstance(key, Exclusive):
                groups.setdefault(key.args[1], []).append(k)
        out += [f"{name}: sends exclusive {ks} together" for ks in groups.values() if len(ks) > 1]
        for k, value in sent.items():
            validator = schema.get(k, (None, None))[1]
            if value and value[0] == "'" and isinstance(validator, Marker) and isinstance(validator.args[0], list):
                if value.strip("'") not in validator.args[0]:
                    out.append(f"{name}: {k}={value} is not one of {validator.args[0]}")
        return out

    def test_card_calls_were_found(self):
        self.assertGreater(len(self.calls), 25)

    def test_every_card_message_matches_a_backend_command(self):
        errors = [f"{where} {p}" for where, name, sent, maybe, literal in self.calls for p in self.problems(name, sent, maybe, literal)]
        self.assertEqual(errors, [])

    def test_every_backend_command_is_used_by_the_card(self):
        self.assertEqual(set(BACKEND) - {name for _w, name, *_ in self.calls}, set())

    def test_every_backend_command_targets_one_player(self):
        for name, (_fn, schema) in BACKEND.items():
            with self.subTest(name):
                self.assertIsInstance(schema["entity_id"][0], Required)

    def test_messages_built_by_the_card_at_runtime_are_valid(self):
        sent = node("commands")
        self.assertEqual(len(sent), 8)
        for msg in sent:
            with self.subTest(msg):
                name = msg["type"].removeprefix(PREFIX)
                body = {k: v for k, v in msg.items() if k != "type"}
                quoted = {k: f"'{v}'" if isinstance(v, str) else json.dumps(v) for k, v in body.items()}
                self.assertEqual(self.problems(name, quoted, set(), True), [])


class SharedConstantsTest(unittest.TestCase):
    def test_card_display_constants_match_the_backend(self):
        card = node("constants")
        self.assertEqual(card["EQ_FREQS"], list(dsp.FREQS))
        self.assertEqual(card["EQ_MAX"], dsp.EQ_MAX)
        self.assertEqual(card["OFF"], list(helpers.OFF_STATES))
        self.assertEqual(card["ACTIVE"], list(status._ACTIVE))


class CommandRoundTripTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "paused", active_queue="q_living")
        self.mass.responses["player_queues/get"] = {"items": 2, "current_index": 0, "state": "paused"}

    async def dispatch(self, msg):
        fn, schema = BACKEND[msg["type"].removeprefix(PREFIX)]
        conn = Connection()
        await fn(self.hass, conn, with_defaults(schema, {"id": 1, **msg}))
        return conn

    async def test_card_play_reaches_music_assistant(self):
        msg = node("commands")[0]
        conn = await self.dispatch(msg)
        self.assertIsNone(conn.error)
        played = self.mass.sent("player_queues/play_media")
        self.assertEqual(played[0]["media"], ["library://track/2", "library://track/1"])

    async def test_card_play_button_reaches_music_assistant(self):
        self.mass.responses["player_queues/get"] = {"items": 2, "current_index": 0, "state": "playing"}
        conn = await self.dispatch(node("commands")[6])
        self.assertEqual(conn.result, {"action": "pause"})
        self.assertIn(("player_queues/pause", {"queue_id": "q_living"}), self.mass.calls)


class StatusContractTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        status._DEBOUNCE = 0
        status._INFO_DELAY = 0
        status._WAVE_RETRY = 0
        info._items.clear()
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue="q_living", media_content_id=TRACK, media_title="One", media_duration=200)
        self.mass.responses["player_queues/get"] = {
            "items": 3, "is_dynamic": True, "elapsed_time": 12, "elapsed_time_last_updated": 100,
            "current_item": {"media_item": {"media_type": "track"}, "streamdetails": {"item_id": "7", "provider": "filesystem"}},
        }
        self.mass.responses["music/tracks/library_items"] = lambda **kw: [{"uri": TRACK}] if kw["offset"] == 0 else []
        self.mass.responses["music/item_by_uri"] = {"name": "One", "media_type": "track", "metadata": {"description": "About"}}
        self.mass.responses["audio_analysis/wave_form"] = [0.5, 0.25]
        self.conn = Connection()
        status.ws_status(self.hass, self.conn, {"id": 9, "entity_id": LIVING})
        await until(lambda: self.snapshot().get("wave") and self.snapshot().get("info"))

    async def asyncTearDown(self):
        for close in self.conn.subscriptions.values():
            close()
        queue.async_unload_queues(self.hass)

    def snapshot(self):
        out = {}
        for m in self.conn.messages:
            out.update(m["event"])
        return out

    def test_card_reads_every_status_key_and_nothing_else(self):
        text = "".join(p.read_text() for p in WWW.glob("*.js"))
        handled = set(re.findall(r"'(\w+)' in diff", text)) | set(re.findall(r"_status\??\.(\w+)", text))
        self.assertEqual(handled, set(self.snapshot()))

    def test_card_reads_every_queue_field_and_nothing_else(self):
        text = (WWW / "status.js").read_text()
        self.assertEqual(set(re.findall(r"\bq\??\.(\w+)", text)), set(self.snapshot()["queue"]))

    def test_status_is_plain_json(self):
        snapshot = self.snapshot()
        self.assertEqual(json.loads(json.dumps(snapshot)), snapshot)

    def test_card_applies_the_real_backend_status(self):
        snapshot = self.snapshot()
        card = node("status", snapshot)
        self.assertEqual(card["queueLen"], 3)
        self.assertEqual(card["qPos"], {"uri": TRACK, "elapsed": 12, "at": 100000})
        self.assertEqual(card["source"], snapshot["queue"]["source"])
        self.assertTrue(card["dynamic"])
        self.assertEqual(card["eq"], snapshot["eq"])
        self.assertEqual(sorted(card["calls"]), sorted(["favorite", "info", "wave", "eq", "rooms", "sources", "library"]))


if __name__ == "__main__":
    unittest.main()
