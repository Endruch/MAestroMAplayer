import unittest

from fakes import Connection, Hass, Mass
from stubs import load

library = load("library")
queue = load("queue")

LIVING = "media_player.living"
PLAYING = "library://track/7"


def track(name, artist, uri=None, provider="library", **extra):
    uri = uri or f"{provider}://track/{name.lower().replace(' ', '_')}"
    return {"name": name, "uri": uri, "media_type": "track", "artists": [{"name": artist}], "provider": provider, **extra}


def artist(name, item_id, provider="library", mappings=()):
    return {"name": name, "uri": f"{provider}://artist/{item_id}", "media_type": "artist", "item_id": item_id,
            "provider": provider, "provider_mappings": list(mappings)}


def album(i):
    return {"name": f"Love {i}", "uri": f"library://album/{i}", "media_type": "album"}


class FavoriteTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing", media_content_id=PLAYING)
        self.cache = queue.watcher(self.hass).favorites
        self.cache[id(self.mass)] = {"track": {"library://track/1"}}

    async def asyncTearDown(self):
        queue.async_unload_queues(self.hass)

    async def favorite(self, conn=None, **msg):
        conn = conn or Connection()
        await library.ws_favorite(self.hass, conn, {"id": 1, "entity_id": LIVING, **msg})
        return conn

    async def test_add_sends_a_single_command(self):
        conn = await self.favorite(favorite=True, uri="spotify--x://track/9")
        self.assertEqual(conn.result, {"uri": "spotify--x://track/9", "favorite": True})
        self.assertEqual(self.mass.calls, [("music/favorites/add_item", {"item": "spotify--x://track/9"})])
        self.assertNotIn(id(self.mass), self.cache)

    async def test_add_without_uri_uses_playing_track(self):
        conn = await self.favorite(favorite=True)
        self.assertEqual(conn.result, {"uri": PLAYING, "favorite": True})
        self.assertEqual(self.mass.sent("music/favorites/add_item"), [{"item": PLAYING}])

    async def test_failed_add_reports_error_and_drops_cache(self):
        self.mass.fail["music/favorites/add_item"] = Exception("offline")
        conn = await self.favorite(favorite=True, uri="library://track/1")
        self.assertEqual(conn.error, ("music_assistant_error", "offline"))
        self.assertNotIn(id(self.mass), self.cache)

    async def test_query_reads_state_without_changes(self):
        self.mass.responses["music/item_by_uri"] = {"favorite": True}
        conn = await self.favorite(uri="library://track/1")
        self.assertEqual(conn.result, {"uri": "library://track/1", "favorite": True})
        self.assertEqual(self.mass.names(), ["music/item_by_uri"])
        self.assertIn(id(self.mass), self.cache)

    async def test_remove_library_item(self):
        self.mass.responses["music/item_by_uri"] = {"provider": "library", "item_id": "1", "media_type": "track"}
        conn = await self.favorite(favorite=False, uri="library://track/1")
        self.assertEqual(conn.result, {"uri": "library://track/1", "favorite": False})
        self.assertEqual(self.mass.names(), ["music/item_by_uri", "music/favorites/remove_item"])
        self.assertEqual(self.mass.sent("music/favorites/remove_item"), [{"media_type": "track", "library_item_id": "1"}])
        self.assertNotIn(id(self.mass), self.cache)

    async def test_remove_provider_item_resolves_library_entry(self):
        self.mass.responses["music/item_by_uri"] = {"provider": "spotify--x", "item_id": "9", "media_type": "track"}
        self.mass.responses["music/get_library_item"] = {"item_id": "12"}
        await self.favorite(favorite=False, uri="spotify--x://track/9")
        self.assertEqual(self.mass.sent("music/get_library_item"), [
            {"media_type": "track", "item_id": "9", "provider_instance_id_or_domain": "spotify--x"},
        ])
        self.assertEqual(self.mass.sent("music/favorites/remove_item"), [{"media_type": "track", "library_item_id": "12"}])

    async def test_remove_item_missing_from_library_sends_no_removal(self):
        self.mass.responses["music/item_by_uri"] = {"provider": "spotify--x", "item_id": "9", "media_type": "track"}
        conn = await self.favorite(favorite=False, uri="spotify--x://track/9")
        self.assertEqual(conn.result, {"uri": "spotify--x://track/9", "favorite": False})
        self.assertEqual(self.mass.sent("music/favorites/remove_item"), [])
        self.assertNotIn(id(self.mass), self.cache)

    async def test_stream_without_uri_is_not_favorable(self):
        self.hass.update(LIVING, media_content_id="http-stream")
        conn = await self.favorite(favorite=True)
        self.assertEqual(conn.result, {"uri": "http-stream", "favorite": None})
        self.assertEqual(self.mass.calls, [])

    async def test_user_without_access_is_refused(self):
        conn = await self.favorite(Connection(allowed=[]), favorite=True, uri="library://track/1")
        self.assertEqual(conn.error[0], "unauthorized")
        self.assertEqual(self.mass.calls, [])


class SearchTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.hass.add_player(LIVING, "playing")
        self.results = {}
        self.artist_tracks = {}
        self.mass.responses["music/search"] = lambda **kw: self.results
        self.mass.responses["music/artists/artist_tracks"] = (
            lambda item_id, provider_instance_id_or_domain: self.artist_tracks.get((item_id, provider_instance_id_or_domain))
        )

    async def search(self, query, conn=None, **msg):
        conn = conn or Connection()
        await library.ws_search(self.hass, conn, {"id": 1, "entity_id": LIVING, "query": query, "limit": 25, **msg})
        return conn

    async def names(self, query, media_type="track", **msg):
        conn = await self.search(query, **msg)
        return [row["name"] for row in conn.result if row["media_type"] == media_type]

    async def test_sends_one_search_for_all_groups(self):
        await self.search("love", limit=10)
        self.assertEqual(self.mass.sent("music/search"), [{
            "search_query": "love", "limit": 10,
            "media_types": ["track", "artist", "album", "playlist", "radio", "podcast", "audiobook"],
        }])

    async def test_ranks_exact_then_prefix_then_words_then_contained(self):
        self.results = {"tracks": [
            track("Glove", "Band"), track("Hello", "Band"), track("Somebody to Love", "Band"),
            track("Lovely Day", "Band"), track("Love", "Band"),
        ]}
        self.assertEqual(await self.names("Love"), ["Love", "Lovely Day", "Somebody to Love", "Glove"])

    async def test_matches_artist_and_album_words(self):
        self.results = {"tracks": [
            track("Outro", "Band", album={"name": "Night Drive"}), track("Riders", "Band"),
            track("Intro", "Night Riders"),
        ]}
        self.assertEqual(await self.names("night ri"), ["Intro", "Outro"])

    async def test_drops_duplicate_uris_and_twins(self):
        self.results = {"tracks": [
            track("Love", "Band", uri="spotify--x://track/1", provider="spotify--x"),
            track("Love", "Band", uri="spotify--x://track/1", provider="spotify--x"),
            track("Love", "Band", uri="library://track/1"),
            track("Love", "Other", uri="library://track/2"),
            {"name": "Love", "media_type": "track"},
            "broken",
        ]}
        conn = await self.search("love")
        self.assertEqual([row["uri"] for row in conn.result], ["spotify--x://track/1", "library://track/2"])

    async def test_limits_tracks_and_other_groups(self):
        self.results = {
            "tracks": [track(f"Love {i}", "Band") for i in range(5)],
            "albums": [album(i) for i in range(12)],
        }
        self.assertEqual(len(await self.names("love", limit=2)), 2)
        self.assertEqual(len(await self.names("love", "album", limit=2)), 8)

    async def test_adds_tracks_of_matching_artists(self):
        self.results = {
            "artists": [artist("Queen", "1"), artist("Queens of Noise", "2"), artist("Queen Tribute", "3"), artist("Abba", "4")],
            "tracks": [track("Killer Queen", "Queen")],
        }
        self.artist_tracks[("1", "library")] = [track("Bohemian Rhapsody", "Queen")]
        self.assertEqual(await self.names("queen"), ["Killer Queen", "Bohemian Rhapsody"])
        self.assertEqual([kw["item_id"] for kw in self.mass.sent("music/artists/artist_tracks")], ["1", "2"])

    async def test_artist_tracks_fall_back_to_provider_mapping(self):
        mappings = [
            {"item_id": "s0", "provider_instance": "spotify--x", "available": False},
            {"item_id": "s1", "provider_instance": "spotify--x"},
        ]
        self.results = {"artists": [artist("Queen", "1", mappings=mappings)]}
        self.artist_tracks[("s1", "spotify--x")] = [track("Radio Ga Ga", "Queen", provider="spotify--x")]
        self.assertEqual(await self.names("queen"), ["Radio Ga Ga"])
        self.assertEqual(
            [(kw["item_id"], kw["provider_instance_id_or_domain"]) for kw in self.mass.sent("music/artists/artist_tracks")],
            [("1", "library"), ("s1", "spotify--x")],
        )

    async def test_provider_filter_applies_to_artist_tracks(self):
        self.results = {"artists": [artist("Queen", "1")]}
        self.artist_tracks[("1", "library")] = [
            track("Radio Ga Ga", "Queen", provider="spotify--x"),
            track("Bohemian Rhapsody", "Queen", provider="tidal--y"),
        ]
        self.assertEqual(await self.names("queen", providers=["spotify"]), ["Radio Ga Ga"])
        self.assertEqual(self.mass.sent("music/search")[0]["providers"], ["spotify"])

    async def test_result_rows_carry_source_and_duration(self):
        self.results = {"tracks": [track("Love", "Band", provider="spotify--x", duration=180, album={"name": "Hits"})]}
        conn = await self.search("love")
        row = conn.result[0]
        self.assertEqual((row["duration"], row["artists"], row["album"]), (180, [{"name": "Band"}], {"name": "Hits"}))
        self.assertEqual(row["source"], {"instance_id": "spotify--x", "domain": "spotify", "name": "Spotify"})

    async def test_empty_response_returns_empty_list(self):
        self.results = None
        conn = await self.search("love")
        self.assertEqual(conn.result, [])

    async def test_search_failure_is_reported(self):
        self.mass.fail["music/search"] = Exception("offline")
        conn = await self.search("love")
        self.assertEqual(conn.error, ("music_assistant_error", "offline"))


if __name__ == "__main__":
    unittest.main()
