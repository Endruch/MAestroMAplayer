import asyncio
import unittest
from types import SimpleNamespace

from fakes import Clock, Connection, Hass, Mass, Speakers
from stubs import load

group = load("group")
helpers = load("helpers")

LIVING, KITCHEN, BEDROOM, OFFICE = (f"media_player.{n}" for n in ("living", "kitchen", "bedroom", "office"))


class LeaderSwitchTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.clock = Clock()
        saved = (group.asyncio, helpers.asyncio, helpers.time)
        self.addCleanup(lambda: (setattr(group, "asyncio", saved[0]), setattr(helpers, "asyncio", saved[1]), setattr(helpers, "time", saved[2])))
        group.asyncio = helpers.asyncio = SimpleNamespace(sleep=self.clock.sleep, Lock=asyncio.Lock)
        helpers.time = self.clock
        self.hass = Hass()
        self.mass = Mass()
        self.hass.add_entry(self.mass)
        for eid in (LIVING, KITCHEN, BEDROOM, OFFICE):
            self.hass.add_player(eid, media_content_id=None)
        self.speakers = Speakers(self.hass)

    async def regroup(self, entity_id, room=None, power=None):
        conn = Connection()
        msg = {"id": 1, "entity_id": entity_id, "power": power or {}, **({"room": room} if room else {})}
        await group.ws_group(self.hass, conn, msg)
        return conn

    def members(self, entity_id):
        return helpers.members(self.hass, entity_id)

    def cleared(self):
        return [kw["queue_id"] for kw in self.mass.sent("player_queues/clear")]

    def play(self, leader, *joined, uri="library://track/1", state="playing"):
        self.hass.states.data[leader].attributes["media_content_id"] = uri
        self.speakers.group(leader, *joined, state=state)

    async def test_playing_leader_leaves_and_next_room_takes_over_the_queue(self):
        self.play(LIVING, KITCHEN, BEDROOM)
        conn = await self.regroup(LIVING, room=LIVING)
        self.assertIsNone(conn.error)
        transfer = self.hass.services.named("transfer_queue")
        self.assertEqual(transfer, [{"entity_id": KITCHEN, "source_player": LIVING, "auto_play": True}])
        self.assertEqual(self.hass.services.named("join"), [{"entity_id": KITCHEN, "group_members": [BEDROOM]}])
        self.assertEqual(self.members(KITCHEN), [KITCHEN, BEDROOM])
        self.assertEqual(self.members(LIVING), [])
        self.assertEqual(self.hass.states.get(KITCHEN).state, "playing")
        self.assertEqual(self.hass.states.get(KITCHEN).attributes["media_content_id"], "library://track/1")
        self.assertEqual(conn.result, {"group": [KITCHEN, BEDROOM]})

    async def test_paused_leader_leaves_without_starting_playback(self):
        self.play(LIVING, KITCHEN, state="paused")
        await self.regroup(LIVING, room=LIVING)
        self.assertEqual(self.hass.services.named("transfer_queue")[0]["auto_play"], False)
        self.assertEqual(self.hass.states.get(KITCHEN).state, "paused")

    async def test_two_room_group_leader_leaves_without_regroup(self):
        self.play(LIVING, KITCHEN)
        await self.regroup(LIVING, room=LIVING)
        self.assertEqual(self.hass.services.named("join"), [])
        self.assertEqual(self.hass.services.named("transfer_queue")[0]["entity_id"], KITCHEN)
        self.assertEqual(self.members(KITCHEN), [])

    async def test_leader_detaches_members_before_transfer(self):
        self.play(LIVING, KITCHEN, BEDROOM)
        await self.regroup(LIVING, room=LIVING)
        order = [(c[1], c[2]["entity_id"]) for c in self.hass.services.calls]
        self.assertEqual(order[:3], [("unjoin", KITCHEN), ("unjoin", BEDROOM), ("transfer_queue", KITCHEN)])

    async def test_member_leaves_and_leader_keeps_playing(self):
        self.play(LIVING, KITCHEN, BEDROOM)
        await self.regroup(LIVING, room=KITCHEN)
        self.assertEqual(self.hass.services.named("transfer_queue"), [])
        self.assertEqual(self.hass.services.named("unjoin"), [{"entity_id": KITCHEN}])
        self.assertEqual(self.members(LIVING), [LIVING, BEDROOM])
        self.assertEqual(self.cleared(), ["uid_kitchen"])
        self.assertEqual(self.hass.states.get(LIVING).state, "playing")

    async def test_idle_room_joins_the_playing_room_as_member(self):
        self.play(KITCHEN)
        self.speakers.groups.clear()
        self.speakers._sync()
        self.hass.states.data[KITCHEN].state = "playing"
        conn = await self.regroup(LIVING, room=KITCHEN)
        self.assertEqual(self.hass.services.named("join"), [{"entity_id": KITCHEN, "group_members": [LIVING]}])
        self.assertEqual(self.members(KITCHEN), [KITCHEN, LIVING])
        self.assertEqual(self.cleared(), ["uid_living"])
        self.assertEqual(conn.result, {"group": [KITCHEN, LIVING]})

    async def test_idle_group_joins_the_playing_room(self):
        self.speakers.group(LIVING, KITCHEN)
        self.play(BEDROOM)
        self.hass.states.data[BEDROOM].state = "playing"
        conn = await self.regroup(LIVING, room=BEDROOM)
        self.assertIsNone(conn.error)
        self.assertEqual(self.members(BEDROOM), [BEDROOM, LIVING, KITCHEN])
        self.assertEqual(self.hass.states.get(BEDROOM).state, "playing")
        self.assertEqual(self.hass.services.named("transfer_queue"), [])
        self.assertNotIn("uid_bedroom", self.cleared())

    async def test_idle_group_member_brings_its_group_to_the_playing_group(self):
        self.speakers.group(LIVING, KITCHEN)
        self.play(BEDROOM, OFFICE)
        conn = await self.regroup(KITCHEN, room=OFFICE)
        self.assertIsNone(conn.error)
        self.assertEqual(self.members(BEDROOM), [BEDROOM, OFFICE, LIVING, KITCHEN])
        self.assertEqual(self.cleared(), ["uid_living", "uid_kitchen"])

    async def test_playing_group_keeps_its_leader_when_adding_a_playing_room(self):
        self.play(LIVING, KITCHEN)
        self.hass.states.data[BEDROOM].state = "playing"
        await self.regroup(LIVING, room=BEDROOM)
        self.assertEqual(self.members(LIVING), [LIVING, KITCHEN, BEDROOM])
        self.assertEqual(self.cleared(), ["uid_bedroom"])

    async def test_playing_room_stays_leader_when_adding_idle_room(self):
        self.hass.states.data[LIVING].state = "playing"
        await self.regroup(LIVING, room=KITCHEN)
        self.assertEqual(self.members(LIVING), [LIVING, KITCHEN])
        self.assertEqual(self.cleared(), ["uid_kitchen"])

    async def test_member_of_another_group_moves_over(self):
        self.play(LIVING, KITCHEN)
        self.speakers.group(OFFICE, BEDROOM)
        await self.regroup(LIVING, room=BEDROOM)
        self.assertEqual(self.members(LIVING), [LIVING, KITCHEN, BEDROOM])
        self.assertEqual(self.members(OFFICE), [])
        self.assertEqual(self.hass.services.named("transfer_queue"), [])

    async def test_leader_of_another_group_hands_its_queue_to_its_member(self):
        self.play(LIVING, KITCHEN)
        self.play(OFFICE, BEDROOM, uri="library://track/2")
        await self.regroup(LIVING, room=OFFICE)
        self.assertEqual(
            self.hass.services.named("transfer_queue"),
            [{"entity_id": BEDROOM, "source_player": OFFICE, "auto_play": True}],
        )
        self.assertEqual(self.hass.states.get(BEDROOM).state, "playing")
        self.assertEqual(self.hass.states.get(BEDROOM).attributes["media_content_id"], "library://track/2")
        self.assertEqual(self.members(LIVING), [LIVING, KITCHEN, OFFICE])

    async def test_refused_join_names_the_room(self):
        self.speakers.refuse = {KITCHEN}
        self.hass.states.data[LIVING].state = "playing"
        conn = await self.regroup(LIVING, room=KITCHEN)
        self.assertEqual(conn.error, (
            "music_assistant_error",
            "Music Assistant refused to group Kitchen with Living: it only syncs players of the same type, e.g. AirPlay with AirPlay",
        ))
        self.assertEqual(len(self.hass.services.named("join")), 3)

    async def test_join_retry_sends_only_missing_rooms(self):
        self.speakers.refuse_once = {KITCHEN}
        self.hass.states.data[LIVING].state = "playing"
        await group.regroup(self.hass, LIVING, [KITCHEN, BEDROOM], [])
        self.assertEqual(
            [c["group_members"] for c in self.hass.services.named("join")],
            [[KITCHEN, BEDROOM], [KITCHEN]],
        )
        self.assertEqual(self.members(LIVING), [LIVING, BEDROOM, KITCHEN])

    async def test_concurrent_requests_run_one_at_a_time(self):
        original = group._regroup
        active = peak = 0

        async def tracked(*args):
            nonlocal active, peak
            active += 1
            peak = max(peak, active)
            try:
                await asyncio.sleep(0.01)
                return await original(*args)
            finally:
                active -= 1

        group._regroup = tracked
        try:
            self.hass.states.data[LIVING].state = "playing"
            first, second = await asyncio.gather(self.regroup(LIVING, room=KITCHEN), self.regroup(LIVING, room=BEDROOM))
        finally:
            group._regroup = original
        self.assertEqual(peak, 1)
        self.assertIsNone(first.error)
        self.assertIsNone(second.error)
        self.assertEqual(sorted(self.members(LIVING)), sorted([LIVING, KITCHEN, BEDROOM]))

    async def test_paused_room_with_a_queue_joins_the_playing_room(self):
        self.play(LIVING, uri="library://track/2", state="paused")
        self.play(BEDROOM)
        self.speakers.groups.clear()
        self.speakers._sync()
        self.hass.states.data[LIVING].state = "paused"
        self.hass.states.data[BEDROOM].state = "playing"
        await self.regroup(LIVING, room=BEDROOM)
        self.assertEqual(self.members(BEDROOM), [BEDROOM, LIVING])
        self.assertEqual(self.hass.states.get(BEDROOM).state, "playing")
        self.assertEqual(self.cleared(), ["uid_living"])

    async def test_joining_switches_on_the_selected_and_the_added_room(self):
        woken = []

        async def wake(hass, entity_id):
            woken.append(entity_id)

        saved = group.wake
        self.addCleanup(setattr, group, "wake", saved)
        group.wake = wake
        power = {LIVING: "switch.living", KITCHEN: "switch.kitchen", OFFICE: "switch.office"}
        await self.regroup(LIVING, room=KITCHEN, power=power)
        self.assertEqual(woken, ["switch.living", "switch.kitchen"])
        await self.regroup(LIVING, room=KITCHEN, power=power)
        self.assertEqual(len(woken), 2)

    async def test_room_button_toggles_membership(self):
        self.play(LIVING)
        await self.regroup(LIVING, room=KITCHEN)
        self.assertEqual(self.members(LIVING), [LIVING, KITCHEN])
        await self.regroup(LIVING, room=KITCHEN)
        self.assertEqual(self.members(LIVING), [])

    async def test_unlink_dissolves_the_group_of_its_leader(self):
        self.play(LIVING, KITCHEN, BEDROOM)
        conn = await self.regroup(LIVING)
        self.assertEqual(conn.result, {"group": [LIVING]})
        self.assertEqual(self.members(KITCHEN), [])
        self.assertEqual(self.hass.services.named("transfer_queue"), [])

    async def test_unlink_takes_a_member_out(self):
        self.play(LIVING, KITCHEN, BEDROOM)
        await self.regroup(KITCHEN)
        self.assertEqual(self.members(LIVING), [LIVING, BEDROOM])

    async def test_unauthorized_room_is_rejected_before_any_change(self):
        self.play(LIVING, KITCHEN)
        conn = Connection(allowed={LIVING})
        await group.ws_group(self.hass, conn, {"id": 1, "entity_id": LIVING, "room": LIVING, "power": {}})
        self.assertEqual(conn.error[0], "unauthorized")
        self.assertEqual(self.hass.services.calls, [])


if __name__ == "__main__":
    unittest.main()
