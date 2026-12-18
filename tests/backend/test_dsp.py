import asyncio
import unittest

from fakes import Connection, Hass, Mass, until
from stubs import load

dsp = load("dsp")

LIVING, KITCHEN = "media_player.living", "media_player.kitchen"


class PresetTest(unittest.TestCase):
    def test_genre_to_preset(self):
        cases = {
            "Hip Hop": "Full Bass",
            "Soft Rock": "Soft Rock",
            "Hard Rock": "Rock",
            "Classical": "Classical",
            "Film Score": "Classical",
            "Deep House": "Dance",
            "Drum and Bass": "Techno",
            "Reggaeton": "Reggae",
            "Jazz": "Soft",
            "K-Pop": "Pop",
            "Pop Rock": "Pop",
            "Rock Pop": "Rock",
            "Polka": "Flat",
            "Rapture": "Flat",
            "Skate Punk": "Rock",
            "Dubai Sound": "Flat",
        }
        for genre, preset in cases.items():
            with self.subTest(genre=genre):
                self.assertEqual(dsp.preset_for([genre]), preset)
        self.assertEqual(dsp.preset_for(["Unknown", "", None, "Jazz", "Metal"]), "Soft")
        self.assertEqual(dsp.preset_for([]), "Flat")

    def test_preset_keeps_other_filters_and_preamp(self):
        tone = {"type": "tone_control", "bass_level": 2}
        current = {"enabled": False, "output_gain": -3, "filters": [tone, {"type": "parametric_eq", "preamp": -4, "bands": []}]}
        config = dsp.with_preset(current, dsp.PRESETS["Rock"])
        self.assertTrue(config["enabled"])
        self.assertEqual(config["output_gain"], -3)
        self.assertEqual(config["filters"][0], tone)
        peq = config["filters"][1]
        self.assertEqual(peq["preamp"], -4)
        self.assertEqual([b["gain"] for b in peq["bands"]], list(dsp.PRESETS["Rock"]))
        self.assertEqual([b["frequency"] for b in peq["bands"]], list(dsp.FREQS))

    def test_preset_on_empty_config_is_stable(self):
        config = dsp.with_preset(None, dsp.PRESETS["Pop"])
        self.assertEqual(config["output_gain"], 0)
        self.assertEqual(len(config["filters"]), 1)
        self.assertEqual(dsp.with_preset(config, dsp.PRESETS["Pop"]), config)

    def test_manual_bands_get_matching_q(self):
        config = {"filters": [{"type": "parametric_eq", "bands": [{"frequency": 1000, "q": 9, "gain": 3}, {"frequency": 777, "q": 2}]}]}
        bands = dsp.normalize(config)["filters"][0]["bands"]
        self.assertEqual(bands[0]["q"], dsp._QS[dsp.FREQS.index(1000)])
        self.assertEqual(bands[0]["gain"], 3)
        self.assertEqual(bands[1]["q"], 2)


class AutoDspTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        dsp._DELAY = 0.01
        self.genre_of = {"library://track/rock": ["Rock"], "library://track/jazz": ["Jazz"], "library://track/rap": ["Rap"]}
        self.lookups = []
        self.gate = None
        self.cancelled = []

        async def genres(_mass, uri):
            self.lookups.append(uri)
            if self.gate is not None:
                try:
                    await self.gate.wait()
                except asyncio.CancelledError:
                    self.cancelled.append(uri)
                    raise
            return self.genre_of.get(uri, [])

        dsp.genres = genres
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        self.configs = {}
        self.mass.responses["config/players/dsp/get"] = lambda player_id: self.configs.get(player_id, {})
        self.mass.responses["config/players/dsp/save"] = lambda player_id, config: self.configs.__setitem__(player_id, config)
        self.hass.add_player(LIVING, "playing", media_content_id="library://track/rock")
        self.hass.add_player(KITCHEN, "idle", media_content_id=None)
        self.auto = dsp.AutoDsp(self.hass)
        await self.auto.load()

    async def asyncTearDown(self):
        self.auto.unload()

    def gains(self, uid="uid_living"):
        peq = next(f for f in self.configs[uid]["filters"] if f["type"] == "parametric_eq")
        return tuple(b["gain"] for b in peq["bands"])

    def saves(self):
        return self.mass.sent("config/players/dsp/save")

    async def settle(self):
        await until(lambda: not self.auto.pending and not self.auto.tasks)

    async def test_group_equalizer_keeps_own_settings_of_each_room(self):
        high_pass = {"type": "high_pass", "enabled": True, "frequency": 80}
        self.configs["uid_kitchen"] = {"enabled": True, "output_gain": -6, "filters": [high_pass]}
        eq = {"enabled": True, "preamp": -2, "gains": [1] + [0] * 9}
        await self.auto._write([LIVING, KITCHEN], eq)
        kitchen = self.configs["uid_kitchen"]
        self.assertEqual(kitchen["output_gain"], -6)
        self.assertIn(high_pass, kitchen["filters"])
        self.assertEqual(self.gains("uid_kitchen"), self.gains())
        self.assertEqual(self.configs["uid_living"]["output_gain"], 0)

    async def test_enable_applies_preset_for_current_track(self):
        self.auto.set([LIVING], True)
        await self.settle()
        self.assertEqual(self.gains(), dsp.PRESETS["Rock"])
        self.assertEqual(self.auto.players[LIVING], "Rock")
        self.assertEqual(self.hass.storage[dsp._DATA], {"players": {LIVING: "Rock"}})

    async def test_track_change_applies_new_preset(self):
        self.auto.set([LIVING], True)
        await self.settle()
        self.hass.update(LIVING, media_content_id="library://track/jazz")
        await self.settle()
        self.assertEqual(self.gains(), dsp.PRESETS["Soft"])
        self.assertEqual(self.auto.players[LIVING], "Soft")

    async def test_quick_skips_look_up_only_last_track(self):
        self.auto.set([LIVING], True)
        await self.settle()
        self.lookups.clear()
        for uri in ("library://track/jazz", "library://track/rap", "library://track/jazz"):
            self.hass.update(LIVING, media_content_id=uri)
        await self.settle()
        self.assertEqual(self.lookups, ["library://track/jazz"])

    async def test_running_lookup_is_cancelled_by_next_track(self):
        self.gate = asyncio.Event()
        self.auto.set([LIVING], True)
        await until(lambda: self.lookups)
        self.hass.update(LIVING, media_content_id="library://track/jazz")
        await until(lambda: self.cancelled)
        self.assertEqual(self.cancelled, ["library://track/rock"])
        self.gate.set()
        await self.settle()
        self.assertEqual(len(self.saves()), 1)
        self.assertEqual(self.auto.players[LIVING], "Soft")

    async def test_result_for_old_track_is_dropped(self):
        self.gate = asyncio.Event()
        self.auto.set([LIVING], True)
        await until(lambda: self.lookups)
        self.hass.states.data[LIVING].attributes["media_content_id"] = "library://track/jazz"
        self.gate.set()
        await until(lambda: not self.auto.tasks)
        self.assertEqual(self.saves(), [])
        self.assertEqual(self.auto.players[LIVING], "")

    async def test_disable_during_lookup_saves_nothing(self):
        self.gate = asyncio.Event()
        self.auto.set([LIVING], True)
        await until(lambda: self.lookups)
        self.auto.set([LIVING], False)
        self.gate.set()
        await asyncio.sleep(0.05)
        self.assertEqual(self.saves(), [])
        self.assertNotIn(LIVING, self.auto.players)
        self.assertEqual(self.hass.trackers, [])

    async def test_other_attribute_changes_are_ignored(self):
        self.auto.set([LIVING], True)
        await self.settle()
        self.lookups.clear()
        self.hass.update(LIVING, volume_level=0.3)
        self.hass.update(LIVING, state="paused")
        await asyncio.sleep(0.05)
        self.assertEqual(self.lookups, [])

    async def test_matching_config_is_not_saved_again(self):
        self.configs["uid_living"] = dsp.with_preset({}, dsp.PRESETS["Rock"])
        self.auto.set([LIVING], True)
        await self.settle()
        self.assertEqual(self.saves(), [])
        self.assertEqual(self.auto.players[LIVING], "Rock")

    async def test_outside_edit_switches_to_manual(self):
        self.auto.set([LIVING], True)
        await self.settle()
        peq = next(f for f in self.configs["uid_living"]["filters"] if f["type"] == "parametric_eq")
        peq["bands"][0]["gain"] = 3
        self.hass.update(LIVING, media_content_id="library://track/jazz")
        await self.settle()
        self.assertNotIn(LIVING, self.auto.players)
        self.assertEqual(len(self.saves()), 1)
        self.assertEqual(self.gains()[0], 3)
        self.assertEqual(self.hass.storage[dsp._DATA], {"players": {}})

    async def test_outside_disable_switches_to_manual(self):
        self.auto.set([LIVING], True)
        await self.settle()
        self.configs["uid_living"]["enabled"] = False
        self.hass.update(LIVING, media_content_id="library://track/jazz")
        await self.settle()
        self.assertNotIn(LIVING, self.auto.players)
        self.assertEqual(len(self.saves()), 1)

    async def test_enabling_auto_over_manual_edit_applies_preset(self):
        self.configs["uid_living"] = dsp.with_preset({}, (3, 0, 0, 0, 0, 0, 0, 0, 0, 0))
        self.auto.set([LIVING], True)
        await self.settle()
        self.assertEqual(self.gains(), dsp.PRESETS["Rock"])
        self.assertEqual(self.auto.players[LIVING], "Rock")

    def test_override_detection(self):
        rock = dsp.with_preset({}, dsp.PRESETS["Rock"])
        self.assertFalse(dsp.overridden(rock, "Rock"))
        self.assertFalse(dsp.overridden(rock, "Unknown"))
        self.assertTrue(dsp.overridden(rock, "Pop"))
        self.assertFalse(dsp.overridden(rock, ""))
        self.assertFalse(dsp.overridden({}, "Rock"))

    async def test_idle_player_is_left_alone(self):
        self.auto.set([KITCHEN], True)
        await asyncio.sleep(0.05)
        self.assertEqual(self.lookups, [])
        self.assertEqual(self.auto.players[KITCHEN], "")

    async def test_group_member_follows_leader_track(self):
        self.hass.states.data[LIVING].attributes["group_members"] = [LIVING, KITCHEN]
        self.hass.states.data[KITCHEN].attributes.update(group_members=[LIVING, KITCHEN], media_content_id="library://track/jazz")
        self.auto.set([KITCHEN], True)
        await self.settle()
        self.assertEqual(self.gains("uid_kitchen"), dsp.PRESETS["Rock"])

    async def test_saved_players_resume_after_restart(self):
        self.auto.unload()
        self.hass.storage[dsp._DATA] = {"players": {LIVING: "Soft"}}
        self.auto = dsp.AutoDsp(self.hass)
        await self.auto.load()
        await self.settle()
        self.assertEqual(self.auto.players[LIVING], "Rock")
        self.assertEqual(len(self.hass.trackers), 1)

    async def test_unload_stops_everything(self):
        self.gate = asyncio.Event()
        self.auto.set([LIVING], True)
        await until(lambda: self.lookups)
        self.auto.unload()
        await until(lambda: self.cancelled)
        self.assertEqual(self.hass.trackers, [])
        self.assertEqual(self.auto.tasks, {})


class DspCommandTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        dsp._DELAY = 0.01
        dsp._SAVE_DELAY = 0.02
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        for eid in (LIVING, KITCHEN):
            self.hass.add_player(eid, group_members=[LIVING, KITCHEN])
        self.hass.add_player("media_player.office")
        await dsp.async_setup_auto_dsp(self.hass)

    async def asyncTearDown(self):
        dsp.async_unload_auto_dsp(self.hass)

    async def call(self, handler, **msg):
        conn = Connection()
        await handler(self.hass, conn, {"id": 1, **msg})
        return conn

    async def test_auto_toggle_covers_the_whole_group(self):
        conn = await self.call(dsp.ws_dsp_auto, entity_id=KITCHEN, enabled=True)
        self.assertTrue(conn.result["auto"])
        self.assertEqual(set(self.hass.data[dsp._DATA].players), {LIVING, KITCHEN})
        await self.call(dsp.ws_dsp_auto, entity_id=LIVING, enabled=False)
        self.assertEqual(self.hass.data[dsp._DATA].players, {})

    async def save(self, entity_id=LIVING, enabled=True, preamp=0, gains=None):
        return await self.call(dsp.ws_dsp_save, entity_id=entity_id, enabled=enabled, preamp=preamp, gains=gains or [0] * 10)

    async def test_preset_steps_from_the_current_bands(self):
        self.mass.responses["config/players/dsp/get"] = dsp.with_preset({}, dsp.PRESETS["Pop"])
        names = list(dsp.PRESETS)
        conn = await self.call(dsp.ws_dsp_save, entity_id="media_player.office", step=1)
        self.assertEqual(conn.result["preset"], names[names.index("Pop") + 1])
        conn = await self.call(dsp.ws_dsp_save, entity_id="media_player.office", step=-1)
        self.assertEqual(conn.result["preset"], "Pop")
        self.assertEqual(conn.result["gains"], list(dsp.PRESETS["Pop"]))

    async def test_custom_bands_step_to_the_first_or_last_preset(self):
        self.mass.responses["config/players/dsp/get"] = dsp.with_preset({}, (5,) + (0,) * 9)
        self.assertIsNone((await self.call(dsp.ws_dsp_get, entity_id="media_player.office")).result["preset"])
        conn = await self.call(dsp.ws_dsp_save, entity_id="media_player.office", step=-1)
        self.assertEqual(conn.result["preset"], list(dsp.PRESETS)[-1])

    async def test_named_preset_switches_the_equalizer_on(self):
        self.mass.responses["config/players/dsp/get"] = dsp.with_eq({}, False, -3, [2] * 10)
        conn = await self.call(dsp.ws_dsp_save, entity_id="media_player.office", preset="Flat")
        self.assertEqual(conn.result, {"auto": False, "preset": "Flat", "enabled": True, "preamp": -3, "gains": [0] * 10})

    async def test_power_toggle_keeps_the_bands(self):
        self.mass.responses["config/players/dsp/get"] = dsp.with_preset({}, dsp.PRESETS["Rock"])
        conn = await self.call(dsp.ws_dsp_save, entity_id="media_player.office", enabled=False)
        self.assertFalse(conn.result["enabled"])
        self.assertEqual(conn.result["preset"], "Rock")

    async def test_manual_save_reaches_every_room(self):
        await self.save()
        self.assertEqual([kw["player_id"] for kw in self.mass.sent("config/players/dsp/save")], ["uid_living", "uid_kitchen"])

    async def test_member_failure_does_not_fail_save(self):
        self.mass.fail["config/players/dsp/save"] = lambda kw: Exception("Offline") if kw["player_id"] == "uid_kitchen" else None
        conn = await self.save()
        self.assertIsNone(conn.error)

    async def test_leader_failure_is_reported(self):
        self.mass.fail["config/players/dsp/save"] = lambda kw: Exception("Offline") if kw["player_id"] == "uid_living" else None
        conn = await self.save()
        self.assertEqual(conn.error, ("music_assistant_error", "Offline"))

    async def test_save_builds_the_equalizer_and_keeps_other_filters(self):
        other = {"type": "tone_control", "enabled": True}
        self.mass.responses["config/players/dsp/get"] = {"enabled": True, "filters": [other]}
        conn = await self.save(enabled=False, preamp=-30, gains=[3, 0, 0, 0, 0, 0, 0, 0, 0, 20])
        config = self.mass.sent("config/players/dsp/save")[0]["config"]
        peq = config["filters"][1]
        self.assertEqual(config["filters"][0], other)
        self.assertTrue(config["enabled"])
        self.assertFalse(peq["enabled"])
        self.assertEqual(peq["preamp"], -12)
        self.assertEqual([b["gain"] for b in peq["bands"]], [3, 0, 0, 0, 0, 0, 0, 0, 0, 12])
        self.assertEqual(conn.result["gains"][9], 12)

    async def test_manual_save_turns_auto_off_for_the_group(self):
        await self.call(dsp.ws_dsp_auto, entity_id=LIVING, enabled=True)
        conn = await self.save()
        self.assertEqual(self.hass.data[dsp._DATA].players, {})
        self.assertFalse(conn.result["auto"])

    async def test_manual_edit_is_reported_before_it_is_written(self):
        await self.call(dsp.ws_dsp_auto, entity_id=LIVING, enabled=True)
        await self.call(dsp.ws_dsp_get, entity_id=LIVING)
        pending = asyncio.create_task(self.save(gains=[-7] + [0] * 9))
        await asyncio.sleep(0)
        state = {"auto": False, "preset": None, "enabled": True, "preamp": 0, "gains": [-7] + [0] * 9}
        for eid in (LIVING, KITCHEN):
            self.assertEqual(dsp.auto_state(self.hass, eid), state)
        self.assertEqual(self.mass.sent("config/players/dsp/save"), [])
        conn = await self.call(dsp.ws_dsp_get, entity_id=LIVING)
        self.assertEqual(conn.result["gains"], state["gains"])
        self.assertEqual((await pending).result, state)

    async def test_quick_edits_are_written_once(self):
        conns = await asyncio.gather(*(self.save("media_player.office", gains=[g] + [0] * 9) for g in (1, 2, 3)))
        sent = self.mass.sent("config/players/dsp/save")
        self.assertEqual([kw["config"]["filters"][0]["bands"][0]["gain"] for kw in sent], [3])
        self.assertEqual([c.result["gains"][0] for c in conns], [3, 3, 3])

    async def test_manual_edit_right_after_auto_is_not_replaced_by_a_preset(self):
        async def genres(_mass, _uri):
            return ["Rock"]

        dsp.genres = genres
        configs = {}
        self.mass.responses["config/players/dsp/get"] = lambda player_id: configs.get(player_id, {})
        self.mass.responses["config/players/dsp/save"] = lambda player_id, config: configs.__setitem__(player_id, config)
        self.hass.update("media_player.office", "playing", media_content_id="library://track/rock")
        await self.call(dsp.ws_dsp_auto, entity_id="media_player.office", enabled=True)
        conn = await self.save("media_player.office", gains=[-7] + [0] * 9)
        await asyncio.sleep(0.05)
        self.assertFalse(conn.result["auto"])
        self.assertEqual(dsp.eq_state(configs["uid_office"])["gains"], [-7] + [0] * 9)
        await self.call(dsp.ws_dsp_auto, entity_id="media_player.office", enabled=True)
        await until(lambda: dsp.auto_state(self.hass, "media_player.office")["preset"] == "Rock")
        self.assertEqual(tuple(dsp.auto_state(self.hass, "media_player.office")["gains"]), dsp.PRESETS["Rock"])

    async def test_unchanged_edit_leaves_auto_without_a_write(self):
        stored = dsp.normalize(dsp.with_eq({}, True, 0, [0] * 10))
        self.mass.responses["config/players/dsp/get"] = stored
        await self.call(dsp.ws_dsp_auto, entity_id="media_player.office", enabled=True)
        conn = await self.save("media_player.office")
        self.assertFalse(conn.result["auto"])
        self.assertEqual(self.mass.sent("config/players/dsp/save"), [])

    async def test_get_reads_bands_into_gains(self):
        bands = [{"frequency": f, "gain": 2.04} for f in dsp.FREQS]
        self.mass.responses["config/players/dsp/get"] = {"enabled": True, "filters": [{"type": "parametric_eq", "preamp": 1, "bands": bands}]}
        conn = await self.call(dsp.ws_dsp_get, entity_id=LIVING)
        self.assertEqual(conn.result["gains"], [2.0] * 10)
        self.assertEqual(conn.result["preamp"], 1)
        self.assertTrue(conn.result["enabled"])
        self.assertFalse(conn.result["auto"])
        self.assertEqual(conn.result["presets"], list(dsp.PRESETS))
        self.assertIsNone(conn.result["preset"])

    async def test_auto_without_integration_loaded(self):
        dsp.async_unload_auto_dsp(self.hass)
        conn = await self.call(dsp.ws_dsp_auto, entity_id=LIVING, enabled=True)
        self.assertEqual(conn.error, ("music_assistant_error", "MAestro Player is not loaded"))


if __name__ == "__main__":
    unittest.main()
