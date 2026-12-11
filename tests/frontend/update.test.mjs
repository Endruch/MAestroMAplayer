import { test } from 'node:test';
import assert from 'node:assert/strict';

const { watchUpdates, staleBuild } = await import(new URL('../../custom_components/maestro_player/www/core/update.js', import.meta.url).href);

const OLD = '/maestro_player/aaaaaaaaaa/';
const NEW = '/maestro_player/bbbbbbbbbb/player/maestro-player.js';
const fast = { tries: 3, delay: 1 };

class Conn {
  constructor(answers) {
    this.answers = [...answers];
    this.listeners = {};
    this.sent = 0;
  }

  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }

  async sendMessagePromise(msg) {
    assert.equal(msg.type, 'maestro_player/settings');
    this.sent += 1;
    const next = this.answers.length > 1 ? this.answers.shift() : this.answers[0];
    if (next instanceof Error) throw next;
    return next;
  }

  async ready() { await Promise.all((this.listeners.ready || []).map((fn) => fn())); }
}

class Store {
  constructor() { this.data = {}; }
  getItem(k) { return this.data[k] ?? null; }
  setItem(k, v) { this.data[k] = v; }
}

const watch = (conn, store = new Store()) => {
  const reloads = [];
  const ok = watchUpdates(conn, { base: OLD, reload: () => reloads.push(1), store, ...fast });
  return { ok, reloads, store };
};

test('reconnect after an update reloads the page once', async () => {
  const conn = new Conn([{ modules: [NEW] }]);
  const w = watch(conn);
  assert.equal(w.ok, true);
  await conn.ready();
  await conn.ready();
  assert.equal(w.reloads.length, 1);
});

test('reconnect without an update keeps the page', async () => {
  const conn = new Conn([{ modules: [`${OLD}player/maestro-player.js`] }]);
  const w = watch(conn);
  await conn.ready();
  assert.equal(w.reloads.length, 0);
});

test('settings command not registered yet is retried', async () => {
  const conn = new Conn([new Error('unknown_command'), new Error('unknown_command'), { modules: [NEW] }]);
  const w = watch(conn);
  await conn.ready();
  assert.equal(conn.sent, 3);
  assert.equal(w.reloads.length, 1);
});

test('integration removed or unreachable never reloads', async () => {
  for (const answers of [[new Error('unknown_command')], [{ modules: [] }], [null]]) {
    const conn = new Conn(answers);
    const w = watch(conn);
    await conn.ready();
    assert.equal(w.reloads.length, 0);
  }
});

test('cards served outside the integration path are not watched', () => {
  const conn = new Conn([{ modules: [NEW] }]);
  assert.equal(watchUpdates(conn, { base: '/local/maestro/' }), false);
  assert.equal(conn.listeners.ready, undefined);
});

test('stale build reports the served entry module', async () => {
  assert.equal(await staleBuild(new Conn([{ modules: [`https://ha.local:8123${NEW}`] }]), OLD, fast), NEW);
});
