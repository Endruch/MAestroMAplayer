import unittest

from fakes import Connection, Hass, Mass
from stubs import load

queue = load("queue")

LIVING = "media_player.living"


def item(n, duration=100, **extra):
    return {"queue_item_id": f"q{n}", "duration": duration, "media_item": {"uri": f"library://track/{n}", "media_type": "track", "name": f"T{n}"}, **extra}


class QueueRowsTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue="q_living")
        self.now = queue.time.time()

    async def tearDown(self):
        queue.async_unload_queues(self.hass)

    async def rows(self, items, **data):
        self.mass.responses["player_queues/get"] = {"items": len(items), "state": "playing", **data}
        self.mass.responses["player_queues/items"] = items
        conn = Connection()
        await queue.ws_queue_items(self.hass, conn, {"id": 1, "entity_id": LIVING})
        return conn.result["items"]

    async def test_played_playing_and_buffered_rows_are_locked(self):
        rows = await self.rows([item(i) for i in range(5)], current_index=2, index_in_buffer=3,
                               elapsed_time=10, elapsed_time_last_updated=self.now)
        self.assertEqual([r["locked"] for r in rows], [True, True, True, True, False])
        self.assertEqual([r["past"] for r in rows], [True, True, False, False, False])
        self.assertEqual([r["current"] for r in rows], [False, False, True, False, False])

    async def test_tracks_played_long_ago_are_dropped(self):
        rows = await self.rows([item(0), item(1, 400), item(2)], current_index=2,
                               elapsed_time=50, elapsed_time_last_updated=self.now)
        self.assertEqual([r["queue_item_id"] for r in rows], ["q1", "q2"])
        self.assertAlmostEqual(rows[0]["hide_at"], self.now - 50 + queue._PLAYED_KEEP, delta=1)
        self.assertIsNone(rows[1]["hide_at"])

    async def test_unavailable_rows_are_dropped_in_radio_mode(self):
        rows = await self.rows([item(0), item(1, available=False), item(2)], current_index=0, is_dynamic=True)
        self.assertEqual([r["queue_item_id"] for r in rows], ["q0", "q2"])


if __name__ == "__main__":
    unittest.main()
