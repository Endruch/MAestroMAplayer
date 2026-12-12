import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement ??= class {};
const { QueueMixin } = await import(new URL('../../custom_components/maestro_player/www/player/queue.js', import.meta.url).href);

const tick = () => new Promise((r) => setImmediate(r));

function card(subscribe) {
  const c = Object.create(QueueMixin.prototype);
  Object.assign(c, {
    _config: { entity: 'media_player.living' },
    isConnected: true, shown: true, loads: 0, changes: 0,
    _hass: { connection: { subscribeMessage: subscribe } },
    _queueShown() { return this.shown; },
    _paintQueue() {}, _loadQueue() { this.loads += 1; }, _queueChanged() { this.changes += 1; },
  });
  return c;
}

test('lost backend falls back to polling the queue', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const c = card(() => Promise.reject(new Error('Music Assistant is not loaded')));
  c._queueLive(true);
  await tick();
  assert.equal(c._qSub.failed, true);
  t.mock.timers.tick(10000);
  t.mock.timers.tick(10000);
  assert.equal(c.loads, 2);
  c.isConnected = false;
  t.mock.timers.tick(10000);
  assert.equal(c._qSub, null);
  t.mock.timers.tick(30000);
  assert.equal(c.loads, 2);
});

test('polling stops when the queue is hidden', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const c = card(() => Promise.reject(new Error('offline')));
  c._queueLive(true);
  await tick();
  c.shown = false;
  t.mock.timers.tick(10000);
  assert.equal(c._qSub, null);
  assert.equal(c.loads, 0);
});

test('queue events trigger a refresh', async () => {
  let push;
  const c = card((cb) => { push = cb; return Promise.resolve(async () => {}); });
  c._queueLive(true);
  await tick();
  push({ kind: 'queue' });
  push({ kind: 'items' });
  assert.equal(c.changes, 2);
  c._queueLive(false);
});

test('a subscription that arrives after close is released', async () => {
  let resolve;
  const off = mock.fn(async () => {});
  const c = card(() => new Promise((r) => { resolve = r; }));
  c._queueLive(true);
  c._queueLive(false);
  resolve(off);
  await tick();
  assert.equal(off.mock.callCount(), 1);
});

test('switching player resubscribes and releases the old one', async () => {
  const offs = [];
  const c = card((cb, msg) => { const off = mock.fn(async () => {}); offs.push([msg.entity_id, off]); return Promise.resolve(off); });
  c._queueLive(true);
  await tick();
  c._queueLive(true);
  assert.equal(offs.length, 1);
  c._config = { entity: 'media_player.kitchen' };
  c._queueLive(true);
  await tick();
  assert.deepEqual(offs.map(([e]) => e), ['media_player.living', 'media_player.kitchen']);
  assert.equal(offs[0][1].mock.callCount(), 1);
  assert.equal(offs[1][1].mock.callCount(), 0);
  c._queueLive(false);
  assert.equal(offs[1][1].mock.callCount(), 1);
});

test('rejected unsubscribe during disconnect does not throw', async () => {
  const c = card(() => Promise.resolve(() => Promise.reject(new Error('Connection lost'))));
  c._queueLive(true);
  await tick();
  assert.doesNotThrow(() => c._queueLive(false));
  await tick();
});

test('played, playing and buffered tracks cannot be dragged or removed', () => {
  const c = card(() => Promise.resolve(() => {}));
  c._queue = { current_index: 2, boundary: 3 };
  assert.deepEqual([0, 2, 3, 4].map((index) => c._qState({ index }).locked), [true, true, true, false]);
  c._queue = { current_index: 2, boundary: null };
  assert.equal(c._qState({ index: 2 }).locked, false);
});
