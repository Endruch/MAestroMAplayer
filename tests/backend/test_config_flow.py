import json
import unittest
from types import SimpleNamespace

from fakes import Connection, Hass, Resources
from stubs import ROOT, load

integration = load("__init__")
config_flow = load("config_flow")

PKG = ROOT / "maestro_player"
OLD = "data:text/javascript;charset=utf-8,window.__maestroPlayerLoader%3D1%3Bold"
OTHER = {"id": "1", "res_type": "module", "url": "/local/other-card.js"}
ENTRY = SimpleNamespace(entry_id="maestro", domain="maestro_player", data={})


class ConfigFlowTest(unittest.IsolatedAsyncioTestCase):
    async def test_first_step_shows_confirmation(self):
        flow = config_flow.MAestroPlayerConfigFlow()
        self.assertEqual(await flow.async_step_user(), {"type": "form", "step_id": "user"})

    async def test_confirmation_creates_entry_without_settings(self):
        flow = config_flow.MAestroPlayerConfigFlow()
        self.assertEqual(await flow.async_step_user({}), {"type": "create_entry", "title": "MAestro Player", "data": {}})

    def test_flow_is_single_instance_of_the_domain(self):
        manifest = json.loads((PKG / "manifest.json").read_text())
        self.assertEqual(config_flow.MAestroPlayerConfigFlow.domain, manifest["domain"])
        self.assertEqual(config_flow.MAestroPlayerConfigFlow.VERSION, 1)
        self.assertTrue(manifest["config_flow"])
        self.assertTrue(manifest["single_config_entry"])

    def test_translations_match_strings(self):
        strings = json.loads((PKG / "strings.json").read_text())
        self.assertIn("user", strings["config"]["step"])
        self.assertEqual(json.loads((PKG / "translations" / "en.json").read_text()), strings)


class SetupTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.hass = Hass()
        self.use([OTHER])

    async def asyncTearDown(self):
        await integration.async_unload_entry(self.hass, ENTRY)

    def use(self, items, fail=None):
        self.resources = Resources(items, fail)
        self.hass.data["lovelace"] = SimpleNamespace(resources=self.resources)

    def loaders(self):
        return [item for item in self.resources.items if integration.LOADER_MARK in item["url"]]

    async def setup(self):
        self.assertTrue(await integration.async_setup_entry(self.hass, ENTRY))

    async def test_fresh_install_registers_card_and_loader(self):
        await self.setup()
        self.assertEqual(self.resources.urls(), [OTHER["url"], integration.LOADER_URL])
        self.assertEqual(self.loaders()[0]["res_type"], "module")
        base = self.hass.http.paths[0].url_path
        self.assertRegex(base, r"^/maestro_player/[0-9a-f]{10}$")
        self.assertEqual(self.hass.http.paths[0].path, str(integration.WWW_DIR))
        self.assertEqual(self.hass.extra_js, [f"{base}/player/maestro-player.js", f"{base}/kiosk/maestro-kiosk.js"])
        self.assertTrue(self.hass.data["maestro_player_player"])

    async def test_card_files_exist(self):
        for name in integration.CARDS:
            self.assertTrue((integration.WWW_DIR / name).is_file(), name)

    async def test_settings_command_lists_card_modules(self):
        await self.setup()
        conn = Connection()
        integration.ws_settings(self.hass, conn, {"id": 1})
        self.assertEqual(conn.result, {"modules": self.hass.extra_js})

    async def test_settings_before_setup_lists_nothing(self):
        conn = Connection()
        integration.ws_settings(self.hass, conn, {"id": 1})
        self.assertEqual(conn.result, {"modules": []})

    async def test_upgrade_replaces_old_loader(self):
        self.use([OTHER, {"id": "7", "res_type": "module", "url": OLD}])
        await self.setup()
        self.assertEqual(self.resources.urls(), [OTHER["url"], integration.LOADER_URL])

    async def test_upgrade_collapses_duplicate_loaders(self):
        self.use([{"id": "5", "url": integration.LOADER_URL}, {"id": "6", "url": integration.LOADER_URL}, OTHER])
        await self.setup()
        self.assertEqual(len(self.loaders()), 1)
        self.assertEqual(self.resources.urls(), [OTHER["url"], integration.LOADER_URL])

    async def test_current_loader_is_left_untouched(self):
        self.use([OTHER, {"id": "5", "res_type": "module", "url": integration.LOADER_URL}])
        await self.setup()
        self.assertEqual([item["id"] for item in self.resources.items], ["1", "5"])

    async def test_older_lovelace_layout_is_supported(self):
        self.hass.data["lovelace"] = {"resources": self.resources}
        await self.setup()
        self.assertEqual(self.resources.urls(), [OTHER["url"], integration.LOADER_URL])

    async def test_yaml_dashboards_still_get_the_card(self):
        self.hass.data["lovelace"] = SimpleNamespace(resources=SimpleNamespace(async_items=lambda: []))
        await self.setup()
        self.assertEqual(len(self.hass.extra_js), len(integration.CARDS))

    async def test_resource_error_does_not_block_setup(self):
        self.use([OTHER], fail=RuntimeError("storage"))
        await self.setup()
        self.assertEqual(len(self.hass.extra_js), len(integration.CARDS))

    async def test_yaml_setup_then_entry_registers_once(self):
        self.assertTrue(await integration.async_setup(self.hass, {}))
        await self.setup()
        self.assertEqual((len(self.hass.http.paths), len(self.hass.extra_js)), (1, len(integration.CARDS)))
        self.assertEqual(len(self.loaders()), 1)

    async def test_reload_does_not_duplicate(self):
        await self.setup()
        self.assertTrue(await integration.async_unload_entry(self.hass, ENTRY))
        await self.setup()
        self.assertEqual((len(self.hass.http.paths), len(self.hass.extra_js), len(self.loaders())), (1, len(integration.CARDS), 1))

    async def test_unload_stops_background_work(self):
        await self.setup()
        self.assertIn("maestro_player_auto_dsp", self.hass.data)
        await integration.async_unload_entry(self.hass, ENTRY)
        self.assertNotIn("maestro_player_auto_dsp", self.hass.data)
        self.assertNotIn("maestro_player_queues", self.hass.data)

    async def test_remove_deletes_loader_only(self):
        await self.setup()
        await integration.async_remove_entry(self.hass, ENTRY)
        self.assertEqual(self.resources.items, [OTHER])


if __name__ == "__main__":
    unittest.main()
