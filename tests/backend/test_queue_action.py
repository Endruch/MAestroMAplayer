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

    async def act(self, action, item, shift=0):
        conn = Connection()
        await queue.ws_queue_action(self.hass, conn, {
            "id": 1, "entity_id": LIVING, "action": action, "queue_item_id": item, "pos_shift": shift,
        })
        return conn

    def changes(self):
        return [(c, kw) for c, kw in self.mass.calls if c in CHANGES]

    async def test_upcoming_item_moves_natively(self):
        conn = await self.act("move", "id5", -1)
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.changes(), [("player_queues/move_item", {"queue_id": QID, "queue_item_id": "id5", "pos_shift": -1})])

    async def test_drop_above_playing_makes_it_the_next_track(self):
        conn = await self.act("move", "id5", -4)
        self.assertEqual(conn.result, {"ok": True})
        self.assertEqual(self.changes(), [("player_queues/move_item", {"queue_id": QID, "queue_item_id": "id5", "pos_shift": 0})])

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
        self.assertEqual([c for c, _ in self.changes()], ["player_queues/clear", "player_queues/play_media"])
        self.assertEqual(self.mass.sent("player_queues/play_media")[0]["option"], "add")


if __name__ == "__main__":
    unittest.main()
