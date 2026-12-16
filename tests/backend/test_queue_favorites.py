import unittest

from fakes import Connection, Hass, Mass
from stubs import load

queue = load("queue")
library = load("library")

LIVING = "media_player.living"
QID = "q_living"


class FavoriteCacheTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue=QID)
        self.queue = [
            {"queue_item_id": "a", "media_item": {"uri": "library://track/1", "media_type": "track"}},
            {"queue_item_id": "b", "media_item": {"uri": "library://track/2", "media_type": "track"}},
            {"queue_item_id": "c", "media_item": {"uri": "spotify--x://track/9", "media_type": "track"}},
            {"queue_item_id": "d", "media_item": {"uri": "library://radio/4", "media_type": "radio"}},
        ]
        self.favorites = {
            "tracks": [{"uri": "library://track/2", "provider_mappings": [{"provider_instance": "spotify--x", "item_id": "9"}]}],
            "radios": [{"uri": "library://radio/4"}],
        }
        self.mass.responses["player_queues/get"] = {"items": len(self.queue), "current_index": 0, "state": "playing"}
        self.mass.responses["player_queues/items"] = lambda queue_id, limit, offset: self.queue[offset:offset + limit]
        for name in self.favorites:
            self.mass.responses[f"music/{name}/library_items"] = self.lister(name)

    async def asyncTearDown(self):
        queue.async_unload_queues(self.hass)

    def lister(self, name):
        return lambda favorite, limit, offset: self.favorites[name][offset:offset + limit]

    async def flags(self):
        conn = Connection()
        await queue.ws_queue_items(self.hass, conn, {"id": 1, "entity_id": LIVING})
        return [row["favorite"] for row in conn.result["items"]]

    def loads(self, name="tracks"):
        return len(self.mass.sent(f"music/{name}/library_items"))

    async def test_queue_marks_library_and_provider_favorites(self):
        self.assertEqual(await self.flags(), [False, True, True, True])
        self.assertEqual(self.mass.sent("music/tracks/library_items"), [{"favorite": True, "limit": 500, "offset": 0}])
        self.assertEqual(self.loads("radios"), 1)

    async def test_favorites_are_loaded_once(self):
        await self.flags()
        await self.flags()
        self.assertEqual((self.loads(), self.loads("radios")), (1, 1))

    async def test_adding_favorite_refreshes_queue_flags(self):
        await self.flags()
        await library.ws_favorite(self.hass, Connection(), {
            "id": 2, "entity_id": LIVING, "favorite": True, "uri": "library://track/1",
        })
        self.favorites["tracks"].append({"uri": "library://track/1"})
        self.assertEqual(await self.flags(), [True, True, True, True])
        self.assertEqual(self.loads(), 2)

    async def test_removing_favorite_refreshes_queue_flags(self):
        await self.flags()
        self.mass.responses["music/item_by_uri"] = {"provider": "library", "item_id": "2", "media_type": "track"}
        await library.ws_favorite(self.hass, Connection(), {
            "id": 2, "entity_id": LIVING, "favorite": False, "uri": "library://track/2",
        })
        self.favorites["tracks"] = []
        self.assertEqual(await self.flags(), [False, False, False, True])

    async def test_music_assistant_event_drops_cache(self):
        await self.flags()
        for handler in self.mass.handlers("favorite_updated"):
            handler(None)
        await self.flags()
        self.assertEqual(self.loads(), 2)

    async def test_reconnect_drops_cache(self):
        await self.flags()
        fresh = Mass()
        fresh.responses = self.mass.responses
        self.hass.add_entry(fresh)
        self.hass.entry_changed()
        self.mass = fresh
        self.assertEqual(await self.flags(), [False, True, True, True])
        self.assertEqual(self.loads(), 1)

    async def test_large_favorite_lists_are_paged(self):
        self.favorites["tracks"] = [{"uri": f"library://track/{i}"} for i in range(1, 503)]
        self.assertEqual(await self.flags(), [True, True, False, True])
        self.assertEqual([kw["offset"] for kw in self.mass.sent("music/tracks/library_items")], [0, 500])

    async def test_failed_load_uses_item_flags_and_retries(self):
        self.mass.fail["music/tracks/library_items"] = Exception("offline")
        self.queue[0]["media_item"]["favorite"] = True
        self.assertEqual(await self.flags(), [True, False, False, True])
        del self.mass.fail["music/tracks/library_items"]
        self.assertEqual(await self.flags(), [False, True, True, True])
        self.assertEqual(self.loads(), 2)


if __name__ == "__main__":
    unittest.main()
