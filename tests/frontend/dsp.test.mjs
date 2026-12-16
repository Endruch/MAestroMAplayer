import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement ??= class {};
const { DspMixin, EQ_PRESETS } = await import(new URL('../../custom_components/maestro_player/www/player/dsp.js', import.meta.url).href);

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function card({ auto = false, fail = null, delay = 0 } = {}) {
  const c = Object.create(DspMixin.prototype);
  Object.assign(c, {
    _gen: 1, _auto: auto, calls: [], status: [], saved: 0,
    _t: { error: 'Error' },
    shadowRoot: { getElementById: () => null },
    _isCurrent(g) { return g === this._gen; },
    _syncEq() {}, _renderPresetNames() {},
    _eqStatus(s) { this.status.push(s); },
    _saveDsp() { this.saved += 1; },
    async _ws(type, data) {
      this.calls.push([type, data]);
      if (delay) await tick(delay);
      if (fail) throw new Error(fail);
      return { enabled: data?.enabled ?? this._auto, presets: [['Flat', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]]] };
    },
  });
  return c;
}

test('manual EQ edit switches to Manual locally and leaves Auto off to the save', async () => {
  const c = card({ auto: true });
  c._queueSave();
  assert.equal(c._auto, false);
  await tick();
  assert.deepEqual(c.calls, []);
  assert.ok(c._saveT);
  c._flushDsp();
  assert.equal(c.saved, 1);
});

test('manual EQ edit with Auto off does not call the Auto endpoint', async () => {
  const c = card();
  c._queueSave();
  await tick();
  assert.deepEqual(c.calls, []);
  c._flushDsp();
  assert.equal(c.saved, 1);
});

test('repeated edits are saved once', async () => {
  const c = card({ auto: true });
  c._queueSave(); c._queueSave(); c._queueSave();
  c._flushDsp();
  c._flushDsp();
  assert.equal(c.saved, 1);
});

test('enabling Auto asks the server and keeps the preset list', async () => {
  const c = card();
  await c._setAuto(true);
  assert.equal(c._auto, true);
  assert.deepEqual(c.calls, [['dsp/auto', { enabled: true }]]);
  assert.ok(EQ_PRESETS.length > 0);
});

test('failed Auto toggle shows the error', async () => {
  const c = card({ fail: 'Music Assistant is not loaded' });
  await c._setAuto(true);
  assert.deepEqual(c.status, ['Error: Music Assistant is not loaded']);
});

test('Auto answer for a previous player is ignored', async () => {
  const c = card({ delay: 5 });
  const pending = c._dspAuto(true);
  c._gen = 2;
  c._auto = false;
  await pending;
  assert.equal(c._auto, false);
});

test('a new Auto preset from the server reloads the equalizer', () => {
  const c = card();
  let loads = 0;
  c._dspPeeked = true;
  c._peekDsp = () => { loads += 1; };
  c._autoChanged({ auto: true, preset: 'Rock' });
  c._autoChanged({ auto: true, preset: 'Rock' });
  assert.equal(loads, 1);
  assert.equal(c._auto, true);
  c._autoChanged({ auto: false, preset: null });
  assert.equal(loads, 1);
  assert.equal(c._auto, false);
});
