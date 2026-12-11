import time
import unittest

from fakes import Connection, Hass, Mass
from stubs import HomeAssistantError, load

playback = load("playback")
helpers = load("helpers")

LIVING = "media_player.living"
QID = "q_living"
URIS = ["library://track/1", "library://track/2", "library://track/3"]
TRACK = {"duration": 200, "media_item": {"media_type": "track"}}


def queue(state="playing", index=1, elapsed=42, current=TRACK, count=None, **extra):
    return {"items": len(URIS) if count is None else count, "current_index": index, "state": state,
            "elapsed_time": elapsed, "current_item": current, **extra}


def items(uris=URIS):
    return [{"queue_item_id": f"id{i}", "media_item": {"uri": u}} for i, u in enumerate(uris)]


def start_fails(err):
    return lambda kw: err if kw.get("option") != "add" else None


class QueueRestoreTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue=QID)
        self.mass.responses["player_queues/get"] = queue()
        self.mass.responses["player_queues/items"] = items()

    async def play(self, **msg):
        conn = Connection()
        await playback.ws_play(self.hass, conn, {"id": 1, "entity_id": LIVING, "media": "library://album/9", **msg})
        return conn

    def after_failure(self):
        names = self.mass.names()
        return self.mass.calls[names.index("player_queues/play_media") + 1:]

    async def test_playing_queue_returns_to_same_track_and_position(self):
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        conn = await self.play(option="replace")
        self.assertEqual(conn.error, ("music_assistant_error", helpers.UNPLAYABLE))
        self.assertEqual(self.after_failure(), [
            ("player_queues/clear", {"queue_id": QID}),
            ("player_queues/play_media", {"queue_id": QID, "media": URIS, "option": "add"}),
            ("player_queues/play_index", {"queue_id": QID, "index": 1, "seek_position": 42}),
        ])

    async def test_paused_queue_is_restored_without_playback(self):
        self.mass.responses["player_queues/get"] = queue(state="paused")
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        await self.play()
        self.assertEqual(self.after_failure(), [
            ("player_queues/clear", {"queue_id": QID}),
            ("player_queues/play_media", {"queue_id": QID, "media": URIS[1:], "option": "add"}),
        ])

    async def test_live_stream_is_restored_from_start(self):
        self.mass.responses["player_queues/get"] = queue(current={"duration": None, "media_item": {"media_type": "radio"}})
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        await self.play(option="play")
        self.assertEqual(self.mass.sent("player_queues/play_index")[-1]["seek_position"], 0)

    async def test_items_without_uri_are_skipped(self):
        raw = items() + [{"queue_item_id": "x", "media_item": {}}, {"queue_item_id": "y", "uri": "radio://4"}]
        self.mass.responses["player_queues/get"] = queue(count=5, index=0)
        self.mass.responses["player_queues/items"] = raw
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        await self.play()
        added = [kw for kw in self.mass.sent("player_queues/play_media") if kw.get("option") == "add"]
        self.assertEqual(added[0]["media"], [*URIS, "radio://4"])

    async def test_index_past_restored_items_falls_back_to_first(self):
        self.mass.responses["player_queues/get"] = queue(index=7, count=8)
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        await self.play()
        self.assertEqual(self.mass.sent("player_queues/play_index")[-1]["index"], 0)

    async def test_nothing_to_play_gets_clear_message(self):
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("There is nothing to play here."))
        conn = await self.play()
        self.assertEqual(conn.error, ("music_assistant_error", helpers.UNPLAYABLE))
        self.assertIn("player_queues/clear", self.mass.names())

    async def test_ha_error_with_hint_gets_clear_message(self):
        self.mass.fail["player_queues/play_media"] = start_fails(playback.HomeAssistantError("Invalid media type"))
        conn = await self.play()
        self.assertEqual(conn.error, ("music_assistant_error", helpers.UNPLAYABLE))

    async def test_ha_error_keeps_its_message(self):
        self.mass.fail["player_queues/play_media"] = start_fails(HomeAssistantError("Not available in your region"))
        conn = await self.play()
        self.assertEqual(conn.error, ("music_assistant_error", "Not available in your region"))
        self.assertIn("player_queues/clear", self.mass.names())

    async def test_other_errors_pass_through(self):
        self.mass.fail["player_queues/play_media"] = start_fails(RuntimeError("Player is offline"))
        conn = await self.play()
        self.assertEqual(conn.error, ("music_assistant_error", "Player is offline"))

    async def test_failed_restore_does_not_hide_start_error(self):
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        self.mass.fail["player_queues/clear"] = Exception("Connection lost")
        with self.assertLogs(playback._LOGGER, "WARNING"):
            conn = await self.play()
        self.assertEqual(conn.error, ("music_assistant_error", helpers.UNPLAYABLE))

    async def test_add_options_do_not_touch_the_queue(self):
        self.mass.fail["player_queues/play_media"] = Exception("Invalid media")
        for option in ("add", "next", "replace_next"):
            self.mass.calls.clear()
            await self.play(option=option)
            self.assertEqual(self.mass.names(), ["player_queues/play_media"])

    async def test_large_queue_is_not_snapshotted(self):
        self.mass.responses["player_queues/get"] = queue(count=playback._SNAPSHOT_MAX + 1)
        self.mass.fail["player_queues/play_media"] = Exception("Invalid media")
        await self.play()
        self.assertNotIn("player_queues/items", self.mass.names())
        self.assertNotIn("player_queues/clear", self.mass.names())

    async def test_empty_queue_has_nothing_to_restore(self):
        self.mass.responses["player_queues/get"] = queue(count=0, index=None)
        self.mass.fail["player_queues/play_media"] = Exception("Invalid media")
        await self.play()
        self.assertNotIn("player_queues/clear", self.mass.names())

    async def test_snapshot_failure_still_starts_playback(self):
        self.mass.fail["player_queues/get"] = Exception("Connection lost")
        conn = await self.play()
        self.assertEqual(conn.result, {"ok": True})
        self.assertIn("player_queues/play_media", self.mass.names())

    async def test_successful_start_keeps_new_queue(self):
        conn = await self.play()
        self.assertEqual(conn.result, {"ok": True})
        self.assertNotIn("player_queues/clear", self.mass.names())

    async def test_group_member_restores_leader_queue(self):
        self.hass.add_player("media_player.kitchen", "playing", active_queue="q_kitchen",
                             group_members=[LIVING, "media_player.kitchen"])
        self.hass.states.data[LIVING].attributes["group_members"] = [LIVING, "media_player.kitchen"]
        self.mass.fail["player_queues/play_media"] = start_fails(Exception("Invalid media"))
        conn = Connection()
        await playback.ws_play(self.hass, conn, {"id": 1, "entity_id": "media_player.kitchen", "media": "x://1"})
        self.assertEqual({kw["queue_id"] for _c, kw in self.mass.calls}, {QID})


class ResumeRecoveryTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "paused", active_queue=QID)

    async def resume(self, q):
        self.mass.responses["player_queues/get"] = q
        conn = Connection()
        await playback.ws_resume(self.hass, conn, {"id": 1, "entity_id": LIVING})
        return conn

    async def test_recent_pause_resumes(self):
        conn = await self.resume(queue(state="paused", elapsed_time_last_updated=time.time() - 60))
        self.assertEqual(conn.result, {"action": "resume"})

    async def test_stale_track_restarts_at_saved_position(self):
        conn = await self.resume(queue(state="paused", elapsed_time_last_updated=time.time() - 7200))
        self.assertEqual(conn.result, {"action": "restart"})
        self.assertEqual(self.mass.sent("player_queues/play_index"), [{"queue_id": QID, "index": 1, "seek_position": 42}])

    async def test_failed_resume_restarts_stream(self):
        self.mass.fail["player_queues/resume"] = Exception("Stream expired")
        conn = await self.resume(queue(state="paused", elapsed_time_last_updated=time.time() - 60))
        self.assertEqual(conn.result, {"action": "restart"})

    async def test_unplayable_item_skips_to_next(self):
        self.mass.fail["player_queues/play_index"] = lambda kw: Exception("Unavailable") if kw["index"] == 1 else None
        conn = await self.resume(queue(state="paused", elapsed_time_last_updated=time.time() - 7200))
        self.assertEqual(conn.result, {"action": "skip", "index": 2})

    async def test_failed_station_restart_reloads_station(self):
        radio = {"duration": None, "media_item": {"media_type": "radio"}}
        q = queue(state="paused", current=radio, is_dynamic=True, elapsed_time_last_updated=time.time() - 30,
                  sources=[{"uri": "radiobrowser://radio/5", "media_type": "radio"}])
        self.mass.fail["player_queues/play_index"] = Exception("Unavailable")
        conn = await self.resume(q)
        self.assertEqual(conn.result, {"action": "station"})
        self.assertEqual(self.mass.sent("player_queues/play_media")[-1]["media"], "radiobrowser://radio/5")

    async def test_long_idle_station_reloads_directly(self):
        q = queue(state="paused", is_dynamic=True, elapsed_time_last_updated=time.time() - 3600,
                  sources=[{"uri": "radiobrowser://radio/5", "media_type": "radio"}])
        conn = await self.resume(q)
        self.assertEqual(conn.result, {"action": "station"})
        self.assertNotIn("player_queues/play_index", self.mass.names())

    async def test_nothing_playable_reports_unplayable(self):
        self.mass.fail["player_queues/play_index"] = Exception("Unavailable")
        conn = await self.resume(queue(state="paused", elapsed_time_last_updated=time.time() - 7200))
        self.assertEqual(conn.error, ("music_assistant_error", helpers.UNPLAYABLE))

    async def test_empty_queue_without_station(self):
        conn = await self.resume(queue(state="idle", count=0, index=None))
        self.assertEqual(conn.error, ("music_assistant_error", "Nothing to play"))

    async def test_playing_group_pauses_members_on_other_queues(self):
        self.hass.add_player("media_player.kitchen", "playing", active_queue="q_other")
        self.hass.states.data[LIVING].attributes["group_members"] = [LIVING, "media_player.kitchen"]
        conn = await self.resume(queue(state="playing"))
        self.assertEqual(conn.result, {"action": "pause"})
        self.assertEqual(self.hass.services.named("media_pause"), [{"entity_id": "media_player.kitchen"}])


if __name__ == "__main__":
    unittest.main()
