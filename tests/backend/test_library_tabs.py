import asyncio
import unittest

from fakes import Connection, Hass, Mass
from stubs import load

library = load("library")
playback = load("playback")
queue = load("queue")

LIVING = "media_player.living"


class LibraryTabTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.hass.async_create_background_task = lambda coro, _name: self.hass.async_create_task(coro)
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue="q_living")
        library._last_sync.clear()

    async def asyncTearDown(self):
        queue.async_unload_queues(self.hass)

    async def call(self, handler, **msg):
        conn = Connection()
        await handler(self.hass, conn, {"id": 1, "entity_id": LIVING, **msg})
        return conn

    async def test_favorites_tab_reads_each_type_and_skips_failures(self):
        self.mass.responses["music/albums/library_items"] = [{"name": "A", "uri": "library://album/1", "media_type": "album"}]
        self.mass.responses["music/tracks/library_items"] = [{"name": "T", "uri": "library://track/1", "media_type": "track"}]
        self.mass.fail["music/radios/library_items"] = Exception("Radio provider offline")
        conn = await self.call(library.ws_library, tab="favorites", limit=50)
        self.assertEqual([r["name"] for r in conn.result], ["A", "T"])
        self.assertTrue(all(r["playable"] for r in conn.result))
        self.assertEqual(self.mass.sent("music/albums/library_items"), [{"limit": 25, "favorite": True}])

    async def test_library_rows_show_type_instead_of_owner(self):
        self.mass.responses["music/playlists/library_items"] = [
            {"name": "Mix", "uri": "library://playlist/1", "media_type": "playlist", "owner": "Music Assistant"},
        ]
        conn = await self.call(library.ws_library, tab="playlist", limit=10)
        self.assertIsNone(conn.result[0]["owner"])

    async def test_single_type_tab_reports_its_error(self):
        self.mass.fail["music/albums/library_items"] = Exception("Connection lost")
        conn = await self.call(library.ws_library, tab="album", limit=10)
        self.assertEqual(conn.error, ("music_assistant_error", "Connection lost"))

    async def test_browse_trims_extensions_hides_parent_and_puts_folders_first(self):
        self.mass.responses["music/browse"] = [
            {"name": "song.flac", "uri": "filesystem://track/song.flac", "media_type": "track", "path": "x/song.flac"},
            {"name": "..", "media_type": "folder", "path": "x"},
            {"name": "Disc 1", "uri": "filesystem://folder/d1", "media_type": "folder", "path": "x/d1"},
        ]
        conn = await self.call(library.ws_browse, path="filesystem://x")
        self.assertEqual([r["name"] for r in conn.result["items"]], ["Disc 1", "song"])
        self.assertTrue(conn.result["syncing"])
        await asyncio.sleep(0)
        self.assertEqual(self.mass.sent("music/sync"), [{"providers": ["filesystem"]}])

    async def test_imported_folder_is_not_syncing(self):
        self.mass.responses["music/browse"] = [{"name": "Song", "uri": "library://track/1", "media_type": "track"}]
        conn = await self.call(library.ws_browse, path="filesystem://x")
        self.assertFalse(conn.result["syncing"])


class PlayDefaultsTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", active_queue="q_living")
        self.mass.responses["player_queues/get"] = {"items": 0}

    async def play(self, **msg):
        conn = Connection()
        await playback.ws_play(self.hass, conn, {"id": 1, "entity_id": LIVING, **msg})
        return self.mass.sent("player_queues/play_media")[-1]

    async def test_track_replaces_and_radio_keeps_the_queue(self):
        self.assertEqual((await self.play(media="library://track/1"))["option"], "replace")
        self.assertNotIn("option", await self.play(media="tunein://radio/1"))
        self.assertNotIn("option", await self.play(media="spotify://playlist/1"))

    async def test_track_list_starts_at_the_tapped_track(self):
        sent = await self.play(media=["a://track/1", "a://track/2", "a://track/3"], start=1)
        self.assertEqual(sent["media"], ["a://track/2", "a://track/3", "a://track/1"])
        self.assertEqual(sent["option"], "replace")


if __name__ == "__main__":
    unittest.main()
