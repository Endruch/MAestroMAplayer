import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement ??= class {};
const { StatusMixin } = await import(new URL('../../custom_components/maestro_player/www/player/status.js', import.meta.url).href);

const tick = () => new Promise((r) => setImmediate(r));

function card() {
  const c = Object.create(StatusMixin.prototype);
  const subs = [];
  Object.assign(c, {
    _config: { entity: 'media_player.living' }, _els: {}, isConnected: true, applied: [],
    _hass: { connection: { subscribeMessage(cb, msg) { const s = { cb, msg, closed: false }; subs.push(s); return Promise.resolve(async () => { s.closed = true; }); } } },
    _maAvailable() { return true; },
    _setSourceName(n) { this.src = n; }, _setDynamic(d) { this._dynamic = d; },
    _applyFavorite() { this.applied.push('favorite'); }, _applyInfo() { this.applied.push('info'); }, _applyWave() { this.applied.push('wave'); },
  });
  return { c, subs };
}

test('one subscription per player, a new one after a player change', async () => {
  const { c, subs } = card();
  c._statusLive(true);
  c._statusLive(true);
  await tick();
  assert.equal(subs.length, 1);
  assert.deepEqual(subs[0].msg, { type: 'maestro_player/player/status', entity_id: 'media_player.living' });
  c._config = { entity: 'media_player.kitchen' };
  c._statusLive(true);
  await tick();
  assert.equal(subs.length, 2);
  assert.equal(subs[0].closed, true);
});

test('status diffs update only what changed', async () => {
  const { c, subs } = card();
  c._statusLive(true);
  await tick();
  subs[0].cb({ queue: { items: 4, dynamic: true, source: 'Radio', elapsed: 10, updated: 5, uri: 'x://1' }, favorite: { uri: 'x://1', on: true } });
  assert.equal(c._queueLen, 4);
  assert.equal(c._dynamic, true);
  assert.equal(c.src, 'Radio');
  assert.deepEqual(c._qPos, { uri: 'x://1', elapsed: 10, at: 5000 });
  assert.deepEqual(c.applied, ['favorite']);
  subs[0].cb({ wave: { bins: [1] } });
  assert.deepEqual(c.applied, ['favorite', 'wave']);
  assert.deepEqual(c._status.favorite, { uri: 'x://1', on: true });
});

test('events from a closed subscription are ignored', async () => {
  const { c, subs } = card();
  c._statusLive(true);
  await tick();
  c._statusLive(false);
  subs[0].cb({ queue: { items: 9 } });
  assert.equal(c._queueLen, undefined);
});
