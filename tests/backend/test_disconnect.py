import asyncio
import unittest
from types import SimpleNamespace

from fakes import Connection, Hass, Mass, until
from stubs import EventType, load

helpers = load("helpers")
queue = load("queue")
playback = load("playback")
group = load("group")
dsp = load("dsp")

LIVING, KITCHEN = "media_player.living", "media_player.kitchen"


def event(qid, **data):
    return SimpleNamespace(object_id=qid, data=data)


class DisconnectTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue="q_living", media_content_id="library://track/1")
        self.hass.add_player(KITCHEN)
        self.mass.responses["player_queues/get"] = {"items": 2, "current_index": 0, "state": "playing"}

    def disconnect(self):
        self.hass.config_entries.entries["ma"].runtime_data = None
        self.hass.entry_changed()

    def reconnect(self):
        mass = Mass()
        mass.responses = dict(self.mass.responses)
        self.hass.add_entry(mass)
        self.hass.entry_changed()
        return mass

    def push(self, mass, qid="q_living", **data):
        for handler in mass.handlers(EventType.QUEUE_UPDATED):
            handler(event(qid, **{"current_index": 1, "items": 2, **data}))

    async def call(self, handler, **msg):
        conn = Connection()
        await handler(self.hass, conn, {"id": 1, "entity_id": LIVING, **msg})
        return conn

    async def test_commands_report_unloaded_music_assistant(self):
        self.disconnect()
        for handler, extra in ((queue.ws_queue_items, {}), (playback.ws_resume, {}), (playback.ws_play, {"media": "x://1"}),
                               (dsp.ws_dsp_get, {}), (group.ws_group, {"add": [KITCHEN], "remove": [], "power": {}})):
            with self.subTest(handler=handler.__name__):
                conn = await self.call(handler, **extra)
                self.assertEqual(conn.error, ("music_assistant_error", "Music Assistant is not loaded"))
                self.assertEqual(conn.results, [])
        self.assertEqual(self.hass.services.calls, [])

    async def test_missing_config_entry_is_reported(self):
        del self.hass.config_entries.entries["ma"]
        conn = await self.call(queue.ws_queue_items)
        self.assertEqual(conn.error, ("music_assistant_error", "Music Assistant is not loaded"))

    async def test_non_music_assistant_player_is_rejected(self):
        self.hass.add_player("media_player.tv", platform="cast")
        conn = Connection()
        await queue.ws_queue_items(self.hass, conn, {"id": 1, "entity_id": "media_player.tv"})
        self.assertEqual(conn.error, ("music_assistant_error", "media_player.tv is not a Music Assistant player"))

    async def test_command_errors_are_reported(self):
        cases = [
            (ConnectionError("Connection lost"), "Connection lost"),
            (asyncio.TimeoutError(), "TimeoutError"),
            (Exception("Invalid command: player_queues/get"), helpers.UNSUPPORTED),
        ]
        for error, text in cases:
            with self.subTest(text=text):
                self.mass.fail["player_queues/get"] = error
                conn = await self.call(queue.ws_queue_items)
                self.assertEqual(conn.error, ("music_assistant_error", text))

    async def test_subscribe_while_unloaded_fails_cleanly(self):
        self.disconnect()
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        self.assertEqual(conn.error, ("music_assistant_error", "Music Assistant is not loaded"))
        self.assertEqual(conn.subscriptions, {})

    async def test_reconnect_moves_subscriptions_to_new_client(self):
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        self.assertEqual(len(self.mass.subscribed), 3)
        self.disconnect()
        fresh = self.reconnect()
        conn2 = Connection()
        queue.ws_queue_subscribe(self.hass, conn2, {"id": 6, "entity_id": LIVING})
        self.assertEqual(self.mass.unsubscribed, 3)
        self.assertEqual(self.mass.subscribed, [])
        self.assertEqual(len(fresh.subscribed), 3)
        watch = queue.watcher(self.hass)
        self.assertEqual(set(watch.subs), {id(fresh)})
        for handler in fresh.handlers(EventType.QUEUE_UPDATED):
            handler(event("q_living", current_index=1, items=2))
        self.assertEqual([m["event"]["kind"] for m in conn2.messages], ["queue"])
        self.assertEqual([m["event"]["kind"] for m in conn.messages], ["queue"])

    async def test_open_subscription_survives_reconnect(self):
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        self.disconnect()
        self.assertEqual(self.mass.subscribed, [])
        self.assertEqual(queue.watcher(self.hass).subs, {})
        fresh = self.reconnect()
        self.assertEqual(len(fresh.subscribed), 3)
        self.push(fresh)
        self.assertEqual([m["event"] for m in conn.messages], [{"kind": "queue", "queue_id": "q_living"}])

    async def test_items_events_reach_open_subscription_after_reconnect(self):
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        self.disconnect()
        fresh = self.reconnect()
        fresh.responses["player_queues/get"] = {"is_dynamic": False}
        for handler in fresh.handlers(EventType.QUEUE_ITEMS_UPDATED):
            await handler(event("q_living"))
        self.assertEqual([m["event"]["kind"] for m in conn.messages], ["items"])

    async def test_other_integrations_do_not_resubscribe(self):
        queue.watcher(self.hass).ensure(self.mass)
        other = SimpleNamespace(entry_id="x", domain="hue")
        for _signal, target in self.hass.dispatchers:
            target("updated", other)
        self.assertEqual(self.mass.unsubscribed, 0)

    async def test_reload_signal_without_change_keeps_subscriptions(self):
        queue.watcher(self.hass).ensure(self.mass)
        self.hass.entry_changed()
        self.assertEqual(self.mass.unsubscribed, 0)
        self.assertEqual(len(self.mass.subscribed), 3)

    async def test_old_client_events_are_not_forwarded_after_reconnect(self):
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        stale = self.mass.handlers(EventType.QUEUE_UPDATED)
        self.disconnect()
        self.reconnect()
        self.assertEqual(self.mass.subscribed, [])
        self.assertEqual(len(stale), 1)

    async def test_reconnect_drops_favorite_cache(self):
        watch = queue.watcher(self.hass)
        watch.ensure(self.mass)
        watch.favorites[id(self.mass)] = {"track": {"x://1"}}
        self.disconnect()
        watch.ensure(self.reconnect())
        self.assertNotIn(id(self.mass), watch.favorites)

    async def test_subscription_ignores_duplicate_queue_updates(self):
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        handler = self.mass.handlers(EventType.QUEUE_UPDATED)[0]
        for _ in range(3):
            handler(event("q_living", current_index=1, items=2))
        handler(event("q_other", current_index=0, items=1))
        self.assertEqual(len(conn.messages), 1)

    async def test_closing_subscription_removes_listener(self):
        conn = Connection()
        queue.ws_queue_subscribe(self.hass, conn, {"id": 5, "entity_id": LIVING})
        conn.subscriptions[5]()
        self.mass.handlers(EventType.QUEUE_UPDATED)[0](event("q_living", current_index=1, items=2))
        self.assertEqual(conn.messages, [])

    async def test_unload_releases_client(self):
        queue.watcher(self.hass).ensure(self.mass)
        queue.async_unload_queues(self.hass)
        self.assertEqual(self.mass.subscribed, [])
        self.assertEqual(self.hass.dispatchers, [])
        self.assertNotIn(queue._DATA, self.hass.data)


class AutoDspOutageTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        dsp._DELAY = 0.01

        async def genres(_mass, _uri):
            return ["Rock"]

        dsp.genres = genres
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", media_content_id="library://track/1")
        self.auto = dsp.AutoDsp(self.hass)
        await self.auto.load()

    async def asyncTearDown(self):
        self.auto.unload()

    async def settle(self):
        await until(lambda: not self.auto.pending and not self.auto.tasks)

    async def test_unloaded_music_assistant_is_skipped(self):
        self.hass.config_entries.entries["ma"].runtime_data = None
        self.auto.set([LIVING], True)
        await self.settle()
        self.assertEqual(self.auto.players[LIVING], "")

    async def test_failed_save_keeps_preset_unset_and_retries_on_next_track(self):
        self.mass.fail["config/players/dsp/save"] = ConnectionError("Connection lost")
        with self.assertLogs(dsp._LOGGER, "WARNING"):
            self.auto.set([LIVING], True)
            await self.settle()
        self.assertEqual(self.auto.players[LIVING], "")
        del self.mass.fail["config/players/dsp/save"]
        self.hass.update(LIVING, media_content_id="library://track/2")
        await self.settle()
        self.assertEqual(self.auto.players[LIVING], "Rock")

    async def test_reconnected_client_is_used(self):
        self.hass.config_entries.entries["ma"].runtime_data = None
        self.auto.set([LIVING], True)
        await self.settle()
        fresh = Mass()
        self.hass.add_entry(fresh)
        self.hass.update(LIVING, media_content_id="library://track/2")
        await self.settle()
        self.assertEqual(len(fresh.sent("config/players/dsp/save")), 1)
        self.assertEqual(self.mass.calls, [])


if __name__ == "__main__":
    unittest.main()
