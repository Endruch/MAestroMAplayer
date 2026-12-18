console.info = () => {};
globalThis.HTMLElement ??= class {};

const www = new URL('../../custom_components/maestro_player/www/player/', import.meta.url);
const load = (name) => import(new URL(name, www).href);
const ENTITY = 'media_player.living';

async function commands() {
  const { MaMixin, playerWS, setPower } = await load('ma.js');
  const sent = [];
  const hass = { callWS: (msg) => { sent.push(msg); return Promise.resolve({}); } };
  const card = Object.assign(Object.create(MaMixin.prototype), { _hass: hass, _config: { entity: ENTITY }, _notify() {} });
  await card._playMedia(['library://track/1', 'library://track/2'], undefined, 1);
  await card._playMedia('library://radio/1', 'add');
  await card._playFolder('filesystem://music', 'replace');
  await card._command('group', { room: 'media_player.kitchen', power: { 'media_player.kitchen': 'switch.kitchen' } });
  await card._command('group');
  await setPower(hass, ENTITY, 'switch.living', true);
  await card._command('resume');
  await playerWS(hass, ENTITY, 'next');
  return sent;
}

async function status(snapshot) {
  const { StatusMixin } = await load('status.js');
  const card = Object.create(StatusMixin.prototype);
  const calls = [];
  Object.assign(card, {
    _els: {}, _status: {},
    _setSourceName(name) { this.source = name; },
    _setDynamic(on) { this.dynamic = on; },
    _applyFavorite() { calls.push('favorite'); },
    _applyInfo() { calls.push('info'); },
    _applyWave() { calls.push('wave'); },
    _autoChanged(eq) { calls.push('eq'); this.eq = eq; },
    _libraryChanged() { calls.push('library'); },
    _followSources() { calls.push('sources'); },
    _update() { calls.push('rooms'); },
  });
  card._onStatus(snapshot);
  card._onStatus({ library: (snapshot.library || 0) + 1 });
  return { calls, queueLen: card._queueLen, qPos: card._qPos, source: card.source, dynamic: card.dynamic, eq: card.eq };
}

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = JSON.parse(Buffer.concat(chunks).toString() || '{}');
async function constants() {
  const { EQ_FREQS, EQ_MAX } = await load('dsp.js');
  const { OFF } = await load('power.js');
  const { ACTIVE } = await load('const.js');
  return { EQ_FREQS, EQ_MAX, OFF, ACTIVE };
}

const MODES = { status, constants };
const out = await (MODES[process.argv[2]] || commands)(input);
process.stdout.write(JSON.stringify(out));
