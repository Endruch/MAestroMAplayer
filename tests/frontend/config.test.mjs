import { test } from 'node:test';
import assert from 'node:assert/strict';

const { readConfig, flatConfig, DEFAULT_TABS } = await import(new URL('../../custom_components/maestro_player/www/player/const.js', import.meta.url).href);

const flat = (c) => flatConfig(readConfig({ entity: 'media_player.living', ...c }));

test('empty config shows every element and keeps panels behind buttons', () => {
  const c = flat({});
  assert.ok(Object.values(c.player).every(Boolean));
  assert.equal(c.show_eq, true);
  assert.equal(c.show_source, true);
  assert.equal(c.show_queue, true);
  assert.equal(c.dsp_inline || c.library_inline || c.queue_inline, false);
  assert.equal(c.show_power, false);
  assert.deepEqual(c.source_tabs, DEFAULT_TABS);
  assert.equal(c.auto_sources, true);
  assert.equal(c.blur, 2.2);
  assert.equal(c.shade_top, undefined);
});

test('legacy flat keys keep working', () => {
  const c = flat({
    show_eq: false, library_inline: true, queue_inline: true, show_info: false, show_previous: false,
    power_entity: 'switch.amp', show_multiroom: false, sync_group_volume: false, provider_tabs: false,
    theme: 'blue_hour', artwork: false, blur: 6, shade: [0.3, 0.7],
  });
  assert.equal(c.show_eq, false);
  assert.equal(c.dsp_inline, false);
  assert.equal(c.library_inline, true);
  assert.equal(c.queue_inline, true);
  assert.equal(c.player.info, false);
  assert.equal(c.player.previous, false);
  assert.equal(c.show_power, true);
  assert.equal(c.power_entity, 'switch.amp');
  assert.equal(c.show_multiroom, false);
  assert.equal(c.sync_group_volume, false);
  assert.equal(c.auto_sources, false);
  assert.equal(c.theme, 'blue_hour');
  assert.equal(c.artwork, false);
  assert.equal(c.blur, 6);
  assert.equal(c.shade_top, 0.3);
  assert.equal(c.shade_bottom, 0.7);
});

test('nested categories win over legacy keys', () => {
  const c = flat({
    show_eq: false, power_entity: 'switch.old',
    player: { shuffle: false }, dsp: { mode: 'section', collapsible: false },
    queue: { mode: 'hidden' }, power: { entity: 'fan.amp' },
    library: { tabs: ['radio'], limit: 20 }, appearance: { overlay: 0.4, blur: 100 },
  });
  assert.equal(c.player.shuffle, false);
  assert.equal(c.dsp_inline, true);
  assert.equal(c.dsp_collapsible, false);
  assert.equal(c.show_queue || c.queue_inline, false);
  assert.equal(c.power_entity, 'fan.amp');
  assert.deepEqual(c.source_tabs, ['radio']);
  assert.equal(c.auto_sources, false);
  assert.equal(c.library_limit, 20);
  assert.equal(c.shade_top, 0.4);
  assert.equal(c.shade_bottom, 0.4);
  assert.equal(c.blur, 24);
});

test('power button stays off without an entity', () => {
  assert.equal(flat({ power: { enabled: true } }).show_power, false);
  assert.equal(flat({ power_entity: 'switch.amp', show_power: false }).show_power, false);
});

test('unknown panel mode falls back to the default', () => {
  const c = flat({ dsp: { mode: 'popup' }, queue: { mode: 'button' } });
  assert.equal(c.show_eq, true);
  assert.equal(c.show_queue, true);
});
