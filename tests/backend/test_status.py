import asyncio
import unittest
from types import SimpleNamespace

from fakes import Connection, Hass, Mass, until
from stubs import EventType, load

status = load("status")
queue = load("queue")
info = load("info")
dsp = load("dsp")

LIVING, KITCHEN = "media_player.living", "media_player.kitchen"
TRACK = "library://track/1"


class StatusTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        status._DEBOUNCE = 0
        status._INFO_DELAY = 0
        status._WAVE_RETRY = 0
        info._items.clear()
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue="q_living", media_content_id=TRACK, media_title="One", media_duration=200)
        self.hass.add_player(KITCHEN)
        self.mass.responses["player_queues/get"] = {
            "items": 3, "is_dynamic": False, "elapsed_time": 12, "elapsed_time_last_updated": 100,
            "current_item": {"media_item": {"media_type": "track"}, "streamdetails": {"item_id": "7", "provider": "filesystem"}},
        }
        self.mass.responses["music/tracks/library_items"] = lambda **kw: [{"uri": TRACK}] if kw["offset"] == 0 else []
        self.mass.responses["music/item_by_uri"] = {"name": "One", "media_type": "track", "metadata": {"description": "About"}}
        self.mass.responses["audio_analysis/wave_form"] = [0.5, 0.25]
        self.conn = Connection()

    async def asyncTearDown(self):
        for close in self.conn.subscriptions.values():
            close()
        queue.async_unload_queues(self.hass)

    def open(self, entity_id=LIVING):
        status.ws_status(self.hass, self.conn, {"id": 9, "entity_id": entity_id})

    def merged(self):
        out = {}
        for m in self.conn.messages:
            out.update(m["event"])
        return out

    async def test_first_message_carries_the_full_status(self):
        self.open()
        await until(lambda: self.merged().get("wave") and self.merged().get("info"))
        s = self.merged()
        self.assertEqual(self.conn.results, [(9, None)])
        self.assertEqual(s["queue"]["items"], 3)
        self.assertFalse(s["queue"]["dynamic"])
        self.assertEqual(s["queue"]["elapsed"], 12)
        self.assertEqual(s["favorite"], {"uri": TRACK, "on": True})
        self.assertEqual(s["info"]["track_description"], "About")
        self.assertEqual(s["wave"]["bins"], [0.5, 0.25])

    async def test_only_changes_are_sent(self):
        self.open()
        await until(lambda: self.merged().get("wave") and self.merged().get("info"))
        count = len(self.conn.messages)
        self.hass.update(LIVING, volume_level=0.3)
        await asyncio.sleep(0.05)
        self.assertEqual(len(self.conn.messages), count)
        self.mass.responses["player_queues/get"] = {**self.mass.responses["player_queues/get"], "is_dynamic": True,
                                                   "sources": [{"uri": "radio://x", "media_type": "radio"}]}
        for handler in self.mass.handlers(EventType.QUEUE_UPDATED):
            handler(SimpleNamespace(object_id="q_living", data={"is_dynamic": True}))
        await until(lambda: len(self.conn.messages) > count)
        last = self.conn.messages[-1]["event"]
        self.assertEqual(set(last), {"queue", "favorite"})
        self.assertEqual(last["favorite"]["uri"], "radio://x")

    async def test_waveform_is_retried_until_ready(self):
        replies = iter([None, None, [0.1]])
        self.mass.responses["audio_analysis/wave_form"] = lambda **_kw: next(replies)
        self.open()
        await until(lambda: self.merged().get("wave"))
        self.assertEqual(self.merged()["wave"]["bins"], [0.1])
        self.assertEqual(len(self.mass.sent("audio_analysis/wave_form")), 3)

    async def test_member_follows_the_group_leader(self):
        self.hass.update(KITCHEN, group_members=[LIVING, KITCHEN])
        self.open(KITCHEN)
        await until(lambda: "queue" in self.merged())
        self.assertEqual(self.merged()["queue"]["items"], 3)
        self.assertEqual({kw["queue_id"] for kw in self.mass.sent("player_queues/get")}, {"q_living"})

    async def test_nothing_playing_clears_the_status(self):
        self.hass.update(LIVING, "off", media_content_id=None)
        self.open()
        await until(lambda: "queue" in self.merged())
        s = self.merged()
        self.assertIsNone(s["queue"])
        self.assertIsNone(s["favorite"])
        self.assertIsNone(s["wave"])

    async def test_closing_stops_updates(self):
        self.open()
        await until(lambda: self.merged().get("wave") and self.merged().get("info"))
        self.conn.subscriptions.pop(9)()
        count = len(self.conn.messages)
        self.hass.update(LIVING, media_content_id="library://track/2")
        await asyncio.sleep(0.05)
        self.assertEqual(len(self.conn.messages), count)
        self.assertEqual(self.hass.trackers, [])

    async def test_auto_equalizer_changes_are_pushed(self):
        await dsp.async_setup_auto_dsp(self.hass)
        self.addCleanup(dsp.async_unload_auto_dsp, self.hass)
        self.open()
        await until(lambda: "eq" in self.merged())
        self.assertEqual(self.merged()["eq"], {"auto": False, "preset": None})
        self.hass.data[dsp._DATA].set([LIVING], True)
        await until(lambda: self.merged()["eq"]["auto"])

    async def test_open_status_survives_integration_reload(self):
        await dsp.async_setup_auto_dsp(self.hass)
        self.addCleanup(dsp.async_unload_auto_dsp, self.hass)
        self.open()
        await until(lambda: "eq" in self.merged())
        dsp.async_unload_auto_dsp(self.hass)
        queue.async_unload_queues(self.hass)
        self.assertEqual(self.mass.subscribed, [])
        await dsp.async_setup_auto_dsp(self.hass)
        queue.async_setup_queues(self.hass)
        self.assertEqual(len(self.mass.subscribed), 3)
        self.hass.data[dsp._DATA].set([LIVING], True)
        await until(lambda: self.merged()["eq"]["auto"])
        self.mass.responses["player_queues/get"] = {**self.mass.responses["player_queues/get"], "items": 8}
        for handler in self.mass.handlers(EventType.QUEUE_UPDATED):
            handler(SimpleNamespace(object_id="q_living", data={}))
        await until(lambda: self.merged()["queue"]["items"] == 8)

    async def test_changed_sources_are_pushed(self):
        def source(name):
            return SimpleNamespace(instance_id=name, domain=name, name=name, type="music", available=True, supported_features=[])
        self.mass.providers = [source("spotify")]
        self.open()
        await until(lambda: self.merged().get("sources") == ["spotify"])
        self.mass.providers = [source("spotify"), source("tidal")]
        for handler in self.mass.handlers(EventType.PROVIDERS_UPDATED):
            handler(SimpleNamespace(event=EventType.PROVIDERS_UPDATED, object_id=None, data=[]))
        await until(lambda: self.merged()["sources"] == ["spotify", "tidal"])

    async def test_rooms_list_music_assistant_players_main_first(self):
        self.hass.add_player("media_player.attic")
        self.hass.add_player("media_player.tv", platform="cast")
        self.hass.add_player("media_player.hidden")
        self.hass.registry.entries["media_player.hidden"].hidden_by = "user"
        self.open(KITCHEN)
        await until(lambda: "rooms" in self.merged())
        self.assertEqual(self.merged()["rooms"], [KITCHEN, "media_player.attic", LIVING])

    async def test_unloaded_music_assistant_is_reported(self):
        self.hass.config_entries.entries["ma"].runtime_data = None
        self.open()
        self.assertEqual(self.conn.error, ("music_assistant_error", "Music Assistant is not loaded"))
        self.assertEqual(self.conn.subscriptions, {})



class LyricsTest(unittest.TestCase):
    def test_synced_lyrics_are_timed_rows(self):
        lrc = "[ar:Band]\n[00:12.50]Second\n[00:01.00][01:00]First\n\nplain"
        self.assertEqual(info.synced_lyrics(lrc), [[1.0, "First"], [12.5, "Second"], [60.0, "First"]])
        self.assertEqual(info.synced_lyrics(None), [])


if __name__ == "__main__":
    unittest.main()
