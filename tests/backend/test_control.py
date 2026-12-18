import asyncio
import unittest
from types import SimpleNamespace

from fakes import Clock, Connection, Hass, Mass, Speakers, State
from stubs import load

control = load("control")
power = load("power")
group = load("group")
helpers = load("helpers")

LIVING, KITCHEN, BEDROOM = (f"media_player.{n}" for n in ("living", "kitchen", "bedroom"))
AMP = "switch.amp"


class Base(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.clock = Clock()
        saved = (group.asyncio, helpers.asyncio, helpers.time, control.time)
        self.addCleanup(lambda: (setattr(group, "asyncio", saved[0]), setattr(helpers, "asyncio", saved[1]), setattr(helpers, "time", saved[2]), setattr(control, "time", saved[3])))
        group.asyncio = helpers.asyncio = SimpleNamespace(sleep=self.clock.sleep, Lock=asyncio.Lock)
        helpers.time = control.time = self.clock
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        for eid in (LIVING, KITCHEN, BEDROOM):
            self.hass.add_player(eid, media_content_id=None, volume_level=0.5, is_volume_muted=False)
        self.speakers = Speakers(self.hass)

    async def call(self, handler, entity_id=LIVING, conn=None, **msg):
        conn = conn or Connection()
        await handler(self.hass, conn, {"id": 1, "entity_id": entity_id, **msg})
        return conn

    def set_attrs(self, entity_id, state=None, **attrs):
        old = self.hass.states.data[entity_id]
        self.hass.states.data[entity_id] = State(entity_id, state or old.state, **{**old.attributes, **attrs})

    def queue(self, **data):
        self.mass.responses["player_queues/get"] = {"queue_id": "uid_living", **data}

    def calls(self, service):
        return self.hass.services.named(service)


class TransportTest(Base):
    async def test_next_on_last_shuffled_track_picks_a_random_one(self):
        self.queue(items=5, current_index=4, shuffle_enabled=True, repeat_mode="all")
        conn = await self.call(control.ws_next)
        self.assertTrue(conn.result["random"])
        self.assertNotEqual(self.mass.sent("player_queues/play_index")[0]["index"], 4)
        self.assertEqual(self.calls("media_next_track"), [])

    async def test_next_skips_on_the_room_that_plays(self):
        self.queue(items=5, current_index=1)
        self.speakers.group(LIVING, KITCHEN, state="playing")
        conn = await self.call(control.ws_next, KITCHEN)
        self.assertEqual(conn.result, {"random": False})
        self.assertEqual(self.calls("media_next_track"), [{"entity_id": LIVING}])

    async def test_previous_and_seek_go_to_the_room_that_plays(self):
        self.speakers.group(LIVING, KITCHEN, state="playing")
        await self.call(control.ws_previous, KITCHEN)
        await self.call(control.ws_seek, KITCHEN, position=61.6)
        self.assertEqual(self.calls("media_previous_track"), [{"entity_id": LIVING}])
        self.assertEqual(self.calls("media_seek"), [{"entity_id": LIVING, "seek_position": 62}])

    async def test_mode_is_refused_in_radio_mode(self):
        self.queue(is_dynamic=True)
        conn = await self.call(control.ws_mode, mode="shuffle")
        self.assertEqual(conn.error, ("music_assistant_error", control.DYNAMIC))
        self.assertEqual(self.hass.services.calls, [])

    async def test_shuffle_toggles_and_repeat_cycles(self):
        self.queue(is_dynamic=False)
        self.set_attrs(LIVING, shuffle=True, repeat="one")
        shuffle = await self.call(control.ws_mode, mode="shuffle")
        repeat = await self.call(control.ws_mode, mode="repeat")
        self.assertEqual(shuffle.result, {"shuffle": False})
        self.assertEqual(repeat.result, {"repeat": "off"})
        self.assertEqual(self.calls("repeat_set"), [{"entity_id": LIVING, "repeat": "off"}])


class VolumeTest(Base):
    async def test_group_volume_moves_members_by_the_same_step(self):
        self.speakers.group(LIVING, KITCHEN, BEDROOM)
        self.set_attrs(KITCHEN, volume_level=0.95)
        self.set_attrs(BEDROOM, volume_level=0.2)
        await self.call(control.ws_volume, volume_level=0.7, sync_group=True)
        levels = {c["entity_id"]: c["volume_level"] for c in self.calls("volume_set")}
        self.assertEqual(levels, {LIVING: 0.7, KITCHEN: 1.0, BEDROOM: 0.4})

    async def test_fast_group_drag_keeps_the_distance_between_rooms(self):
        self.speakers.group(LIVING, KITCHEN, BEDROOM)
        self.set_attrs(LIVING, volume_level=0.3)
        self.set_attrs(BEDROOM, volume_level=0.9)
        for level in (0.35, 0.4, 0.5, 0.45):
            await self.call(control.ws_volume, volume_level=level, sync_group=True)
        last = {c["entity_id"]: c["volume_level"] for c in self.calls("volume_set")}
        self.assertEqual(last, {LIVING: 0.45, KITCHEN: 0.65, BEDROOM: 1.0})

    async def test_group_volume_uses_reported_levels_after_a_pause(self):
        self.speakers.group(LIVING, KITCHEN)
        await self.call(control.ws_volume, volume_level=0.6, sync_group=True)
        self.set_attrs(LIVING, volume_level=0.6)
        self.set_attrs(KITCHEN, volume_level=0.2)
        self.clock.now += control._LEVEL_TTL + 1
        await self.call(control.ws_volume, volume_level=0.7, sync_group=True)
        self.assertEqual(self.calls("volume_set")[-1], {"entity_id": KITCHEN, "volume_level": 0.3})

    async def test_refused_member_stops_the_whole_group(self):
        self.speakers.group(LIVING, KITCHEN)
        conn = await self.call(control.ws_volume, conn=Connection({LIVING}), volume_level=0.7, sync_group=True)
        self.assertEqual(conn.error[0], "unauthorized")
        self.assertEqual(self.calls("volume_set"), [])

    async def test_volume_without_sync_touches_one_room(self):
        self.speakers.group(LIVING, KITCHEN)
        await self.call(control.ws_volume, volume_level=0.333, sync_group=False)
        self.assertEqual(self.calls("volume_set"), [{"entity_id": LIVING, "volume_level": 0.33}])

    async def test_mute_toggles_the_whole_group(self):
        self.speakers.group(LIVING, KITCHEN)
        self.set_attrs(LIVING, is_volume_muted=True)
        conn = await self.call(control.ws_mute, group=True)
        self.assertEqual(conn.result, {"mute": True})
        self.assertEqual(sorted(c["entity_id"] for c in self.calls("volume_mute")), [KITCHEN, LIVING])

    async def test_room_mute_stays_in_the_room(self):
        self.speakers.group(LIVING, KITCHEN)
        await self.call(control.ws_mute, KITCHEN, group=False)
        self.assertEqual(self.calls("volume_mute"), [{"entity_id": KITCHEN, "is_volume_muted": True}])


class PowerTest(Base):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.hass.states.data[AMP] = State(AMP, "off", friendly_name="Amp")
        self.amp_works = True
        speakers = self.speakers.handle

        def handle(domain, service, data):
            if data["entity_id"] == AMP:
                if service == "turn_off" or self.amp_works:
                    self.hass.states.data[AMP] = State(AMP, "on" if service == "turn_on" else "off", friendly_name="Amp")
                return
            speakers(domain, service, data)

        self.hass.services.handler = handle

    async def test_power_on_waits_for_the_amp(self):
        conn = await self.call(power.ws_power, power_entity=AMP, on=True)
        self.assertEqual(conn.result, {"on": True})
        self.assertEqual(self.hass.services.calls[0][:2], ("switch", "turn_on"))

    async def test_amp_that_stays_off_is_reported(self):
        self.amp_works = False
        conn = await self.call(power.ws_power, power_entity=AMP, on=True)
        self.assertEqual(conn.error, ("music_assistant_error", "Amp did not switch on"))

    async def test_power_off_pauses_then_switches_off(self):
        self.set_attrs(LIVING, state="playing")
        self.hass.states.data[AMP] = State(AMP, "on")
        await self.call(power.ws_power, power_entity=AMP, on=False)
        self.assertEqual([c[1] for c in self.hass.services.calls], ["media_pause", "turn_off"])

    async def test_grouped_room_leaves_the_group_before_power_off(self):
        self.hass.states.data[LIVING].attributes["media_content_id"] = "library://track/1"
        self.speakers.group(LIVING, KITCHEN, state="playing")
        self.hass.states.data[AMP] = State(AMP, "on")
        await self.call(power.ws_power, KITCHEN, power_entity=AMP, on=False)
        self.assertEqual(helpers.members(self.hass, LIVING), [])
        self.assertEqual(self.hass.services.calls[-1][1:], ("turn_off", {"entity_id": AMP}))

    async def test_room_power_is_woken_before_grouping(self):
        conn = await self.call(group.ws_group, room=KITCHEN, power={KITCHEN: AMP})
        self.assertIsNone(conn.error)
        self.assertEqual(self.hass.services.calls[0][1], "turn_on")
        self.assertEqual(helpers.members(self.hass, LIVING), [LIVING, KITCHEN])


if __name__ == "__main__":
    unittest.main()
