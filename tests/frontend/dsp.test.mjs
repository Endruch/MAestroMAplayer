import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement ??= class {};
const { DspMixin } = await import(new URL('../../custom_components/maestro_player/www/player/dsp.js', import.meta.url).href);

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function card({ auto = false, fail = null, delay = 0 } = {}) {
  const c = Object.create(DspMixin.prototype);
  Object.assign(c, {
    _gen: 1, _auto: auto, calls: [], status: [], _eq: { enabled: true, preamp: 0, gains: [] }, _config: {},
    _t: { error: 'Error', applying: 'Applying' },
    shadowRoot: { getElementById: () => null, querySelector: () => null },
    _isCurrent(g) { return g === this._gen; },
    _syncEq() {}, _renderPresetNames() {},
    _eqStatus(s) { this.status.push(s); },
    _name() { return 'Player'; },
    async _ws(type, data) {
      this.calls.push([type, data]);
      if (delay) await tick(delay);
      if (fail) throw new Error(fail);
      if (type === 'dsp/save') return { auto: false, preset: null, enabled: true, preamp: 0, gains: GAINS, ...data };
      return { auto: !!data?.enabled, preset: null, enabled: true, preamp: 0, gains: GAINS };
    },
  });
  return c;
}

const GAINS = [0, 0, 0, 0, 0, -7, 0, 0, 0, 0];

test('an edit is sent at once and the mode comes from the server answer', async () => {
  const c = card({ auto: true });
  c._applyDsp({ auto: true, enabled: true, preamp: 0, gains: [] });
  const pending = c._saveDsp({ preamp: 0, gains: GAINS });
  assert.deepEqual(c.calls, [['dsp/save', { preamp: 0, gains: GAINS }]]);
  assert.equal(c._auto, true);
  await pending;
  assert.equal(c._auto, false);
  assert.deepEqual(c._eq.gains, GAINS);
});

test('only the last of several edits is shown', async () => {
  const c = card();
  c._applyDsp({ auto: false, enabled: true, preamp: 0, gains: [] });
  const first = c._saveDsp({ gains: GAINS.map(() => 1) });
  await Promise.all([first, c._saveDsp({ gains: GAINS })]);
  assert.deepEqual(c._eq.gains, GAINS);
  assert.equal(c.status.filter((s) => s === 'Player').length, 1);
});

test('nothing is saved before the equalizer is loaded', async () => {
  const c = card();
  await c._saveDsp({ step: 1 });
  assert.deepEqual(c.calls, []);
});

test('enabling Auto asks the server and shows its answer', async () => {
  const c = card();
  await c._setAuto(true);
  assert.equal(c._auto, true);
  assert.deepEqual(c.calls, [['dsp/auto', { enabled: true }]]);
  assert.deepEqual(c._eq.gains, GAINS);
});

test('preset buttons send only the request', async () => {
  const c = card();
  c._applyDsp({ auto: false, enabled: true, preamp: 0, gains: [] });
  await c._saveDsp({ step: -1 });
  assert.deepEqual(c.calls, [['dsp/save', { step: -1 }]]);
});

test('failed Auto toggle shows the error', async () => {
  const c = card({ fail: 'Music Assistant is not loaded' });
  await c._setAuto(true);
  assert.deepEqual(c.status, ['Error: Music Assistant is not loaded']);
});

test('Auto answer for a previous player is ignored', async () => {
  const c = card({ delay: 5 });
  const pending = c._setAuto(true);
  c._gen = 2;
  c._auto = false;
  await pending;
  assert.equal(c._auto, false);
});

test('mode and bands follow the status feed', () => {
  const c = card();
  c._autoChanged({ auto: true, preset: 'Rock', enabled: true, preamp: 1, gains: GAINS });
  assert.equal(c._auto, true);
  assert.deepEqual(c._eq, { enabled: true, preamp: 1, gains: GAINS, preset: 'Rock' });
  c._autoChanged({ auto: false, preset: null });
  assert.equal(c._auto, false);
  assert.deepEqual(c._eq.gains, GAINS);
});

test('the feed does not move bands under a dragged slider', () => {
  const c = card();
  c._applyDsp({ auto: false, enabled: true, preamp: 0, gains: GAINS });
  c.shadowRoot.querySelector = () => ({});
  c._autoChanged({ auto: true, preset: 'Flat', enabled: true, preamp: 0, gains: [] });
  assert.equal(c._auto, true);
  assert.deepEqual(c._eq.gains, GAINS);
});
