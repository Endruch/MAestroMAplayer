import unittest

from fakes import Connection, Hass, Mass
from stubs import load

queue = load("queue")

LIVING = "media_player.living"
QID = "q_living"
CHANGES = ("player_queues/play_media", "player_queues/clear", "player_queues/play_index",
           "player_queues/move_item", "player_queues/delete_item", "player_queues/pause")


def items(count=6):
    return [{"queue_item_id": f"id{i}", "media_item": {"uri": f"library://track/{i}"}} for i in range(count)]


class QueueActionTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue=QID)
        self.set_queue()
        self.mass.responses["player_queues/items"] = items()

    def set_queue(self, **extra):
        self.mass.responses["player_queues/get"] = {
            "items": 6, "current_index": 2, "index_in_buffer": 3, "state": "playing", "elapsed_time": 30, **extra,
        }

    async def act(self, action, item, shift=0, conn=None):
        conn = conn or Connection()
        await queue.ws_queue_action(self.hass, conn, {
            "id": 1, "entity_id": LIVING, "action": action, "queue_item_id": item, "pos_shift": shift,
        })
        return conn

    def changes(self):
        return [(c, kw) for c, kw in self.mass.calls if c in CHANGES]

    def refilled(self, *ids):
        self.assertEqual(self.changes(), [
            ("player_queues/clear", {"queue_id": QID}),
            ("player_queues/play_media", {"queue_id": QID, "media": [f"library://track/{i}" for i in ids], "option": "add"}),
        ])

    async def test_play_jumps_to_item(self):
        conn = await self.act("play", "id4")
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.mass.calls, [("player_queues/play_index", {"queue_id": QID, "index": "id4"})])

    async def test_move_without_shift_sends_nothing(self):
        conn = await self.act("move", "id4", 0)
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.mass.calls, [])

    async def test_upcoming_item_moves_natively(self):
        conn = await self.act("move", "id5", -1)
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.changes(), [("player_queues/move_item", {"queue_id": QID, "queue_item_id": "id5", "pos_shift": -1})])

    async def test_drop_above_playing_makes_it_the_next_track(self):
        conn = await self.act("move", "id5", -4)
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.changes(), [("player_queues/move_item", {"queue_id": QID, "queue_item_id": "id5", "pos_shift": 0})])

    async def test_upcoming_item_is_deleted_natively(self):
        conn = await self.act("delete", "id5")
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.changes(), [("player_queues/delete_item", {"queue_id": QID, "item_id_or_index": "id5"})])

    async def test_played_and_playing_tracks_are_kept_while_playing(self):
        for action, item, shift in (("move", "id2", 2), ("move", "id0", 3), ("delete", "id1", 0), ("delete", "id3", 0)):
            with self.subTest(action=action, item=item):
                conn = await self.act(action, item, shift)
                self.assertEqual(conn.error, ("music_assistant_error", queue.LOCKED))
        self.assertEqual(self.changes(), [])

    async def test_paused_queue_is_never_restarted(self):
        self.set_queue(state="paused")
        conn = await self.act("delete", "id0")
        self.assertEqual(conn.error, ("music_assistant_error", queue.LOCKED))
        self.assertEqual(self.changes(), [])

    async def test_stopped_queue_is_rebuilt_without_playing(self):
        self.set_queue(state="idle")
        conn = await self.act("delete", "id0")
        self.assertEqual(conn.result, {"ok": True, "rebuilt": True})
        self.refilled(1, 2, 3, 4, 5)

    async def test_stopped_queue_move_is_clamped_to_the_end(self):
        self.set_queue(state="idle")
        await self.act("move", "id1", 10)
        self.refilled(0, 2, 3, 4, 5, 1)

    async def test_rebuild_skips_items_without_uri(self):
        self.set_queue(state="idle")
        self.mass.responses["player_queues/items"][3] = {"queue_item_id": "id3", "name": "Live stream"}
        await self.act("delete", "id2")
        self.refilled(0, 1, 4, 5)

    async def test_deleting_the_only_item_clears_queue(self):
        self.mass.responses["player_queues/items"] = items(1)
        self.set_queue(state="idle", items=1, current_index=0, index_in_buffer=0)
        await self.act("delete", "id0")
        self.assertEqual(self.changes(), [("player_queues/clear", {"queue_id": QID})])

    async def test_without_buffer_info_every_item_is_free(self):
        self.set_queue(current_index=0, index_in_buffer=None)
        await self.act("move", "id0", 2)
        await self.act("delete", "id0")
        self.assertEqual(self.changes(), [
            ("player_queues/move_item", {"queue_id": QID, "queue_item_id": "id0", "pos_shift": 2}),
            ("player_queues/delete_item", {"queue_id": QID, "item_id_or_index": "id0"}),
        ])

    async def test_reads_whole_queue_with_margin(self):
        await self.act("delete", "id5")
        self.assertEqual(self.mass.sent("player_queues/items")[0]["limit"], 16)

    async def test_missing_item_is_reported_without_changes(self):
        conn = await self.act("delete", "gone")
        self.assertEqual(conn.error, ("music_assistant_error", "Item is no longer in the playlist"))
        self.assertEqual(self.changes(), [])

    async def test_user_without_access_is_refused(self):
        conn = await self.act("delete", "id5", conn=Connection(allowed=[]))
        self.assertEqual(conn.error[0], "unauthorized")
        self.assertEqual(self.mass.calls, [])


if __name__ == "__main__":
    unittest.main()
