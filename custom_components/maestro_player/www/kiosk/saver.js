import { P, svg, clamp } from '../core/maestro-core.js';
import { TEXT, maSvg, hasMedia, mediaDuration, fmt } from '../player/const.js';
import { playerWS, togglePlayback } from '../player/ma.js';

const TICK = 1000;
const HOLD = 1500;
const PARTS = ['clock', 'half', 'date', 'weather', 'icon', 'temp', 'sky', 'now', 'art', 'title', 'sub', 'prev', 'play', 'next', 'mute', 'more', 'line', 'pos', 'dur'];

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const language = (locale) => (locale?.time_format === 'system' ? undefined : locale?.language);

const clockStyle = (locale) => {
  const twelve = { 12: true, 24: false }[locale?.time_format]
    ?? new Intl.DateTimeFormat(language(locale), { hour: 'numeric' }).resolvedOptions().hour12;
  return twelve ? { hour: 'numeric', hourCycle: 'h12' } : { hour: '2-digit', hourCycle: 'h23' };
};

export class Saver {
  constructor(card, root) {
    this._card = card;
    this._root = root;
    this._e = Object.fromEntries(PARTS.map((name) => [name, root.querySelector(`.sv-${name}`)]));
    this.on = false;
    this._frac = null;
    this._cache = {};
    this._bind();
  }

  _bind() {
    const e = this._e, card = this._card;
    const send = (type, data) => playerWS(card._hass, this._lead, type, data).catch((err) => card._notify(String(err?.message || err)));
    this._root.onclick = () => card._closeSaver();
    e.now.onclick = (ev) => ev.stopPropagation();
    e.prev.onclick = () => send('previous');
    e.next.onclick = () => send('next');
    e.mute.onclick = () => send('mute', { mute: !this._muted() });
    e.play.onclick = () => {
      this._picked = this._lead;
      togglePlayback(card._hass, this._lead).catch((err) => card._notify(String(err?.message || err)));
    };
    e.more.onclick = (ev) => {
      const lead = ev.target.closest('button')?.dataset.id;
      if (lead) { this._picked = lead; this.sync(); }
    };
    card._drag(e.line, (f) => { this._frac = f; this._progress(); }, (f) => {
      const dur = mediaDuration(card._state(this._lead).attributes);
      if (dur) send('seek', { position: f * dur });
      clearTimeout(this._seekT);
      this._seekT = setTimeout(() => { this._frac = null; }, HOLD);
    });
    card._label(e.prev, TEXT.previous);
    card._label(e.next, TEXT.next);
  }

  open(silenced) {
    this.on = true;
    this._silenced = silenced;
    this._picked = null;
    this._frac = null;
    this._format = null;
    this.sync();
    this.resume();
  }

  close() {
    this.on = false;
    this.pause();
  }

  resume() {
    if (!this.on || this._timer) return;
    this._paint();
    this._timer = setInterval(() => this._paint(), TICK);
  }

  pause() {
    clearInterval(this._timer);
    this._timer = null;
  }

  sync() {
    this._syncWeather();
    this._syncNow();
    this._paint();
  }

  _streams() {
    const card = this._card;
    const main = card._config.entity;
    if (this._silenced && card._shown(card._state(main))?.state !== 'playing') this._silenced = false;
    const ids = card._config.show_multiroom ? card._maPlayers() : [main];
    const streams = new Map();
    for (const id of [main, ...ids.filter((x) => x !== main)]) {
      const src = card._shown(card._state(id));
      if (src?.state !== 'playing' || (this._silenced && id === main)) continue;
      const lead = src.entity_id;
      if (!streams.has(lead)) streams.set(lead, []);
      streams.get(lead).push(id);
    }
    if (this._picked && !streams.has(this._picked) && hasMedia(card._state(this._picked))) streams.set(this._picked, [this._picked]);
    return streams;
  }

  _muted() { return this._rooms.every((id) => this._card._state(id)?.attributes.is_volume_muted); }

  _syncNow() {
    const card = this._card, e = this._e;
    const streams = this._streams();
    const lead = streams.has(this._picked) ? this._picked : streams.keys().next().value;
    this._lead = lead;
    this._rooms = streams.get(lead) || [];
    e.now.hidden = !lead;
    if (!lead) return;
    const st = card._state(lead), a = st.attributes;
    const names = (ids) => ids.map((id) => card._name(id)).join(' + ');
    const playing = st.state === 'playing', muted = this._muted();
    card._text(e.title, a.media_title || names(this._rooms));
    card._text(e.sub, [a.media_artist || a.media_album_name, names(this._rooms)].filter(Boolean).join(' · '));
    this._html(e.play, playing ? maSvg('pause') : maSvg('play'), 'play');
    card._label(e.play, playing ? TEXT.pause : TEXT.play);
    this._html(e.mute, svg(muted ? P.mute : P.volume), 'mute');
    card._label(e.mute, muted ? TEXT.unmute : TEXT.mute);
    e.mute.classList.toggle('muted', muted);
    const url = card._url(a.entity_picture_local || a.entity_picture);
    if (url !== this._cache.art) {
      this._cache.art = url;
      e.art.style.backgroundImage = url ? `url("${url.replace(/"/g, '%22')}")` : '';
      e.art.innerHTML = url ? '' : svg(P.note);
    }
    this._syncMore([...streams].filter(([id]) => id !== lead).map(([id, ids]) => [id, names(ids)]));
  }

  _syncMore(others) {
    const sig = JSON.stringify(others);
    if (sig === this._cache.more) return;
    this._cache.more = sig;
    this._e.more.replaceChildren(...others.map(([id, label]) => {
      const button = document.createElement('button');
      button.dataset.id = id;
      button.append(document.createElement('i'), label);
      return button;
    }));
  }

  _syncWeather() {
    const card = this._card, e = this._e, hass = card._hass;
    const id = card._kiosk.weather || Object.keys(hass.states).find((x) => x.startsWith('weather.'));
    const st = hass.states[id];
    const temp = st?.attributes.temperature;
    e.weather.hidden = !st || st.state === 'unavailable';
    if (e.weather.hidden) return;
    Object.assign(e.icon, { hass, stateObj: st });
    card._text(e.temp, temp == null ? '' : `${Math.round(temp)}°`);
    card._text(e.sky, hass.formatEntityState?.(st) || st.state);
  }

  _html(el, html, key) {
    if (this._cache[key] !== html) { this._cache[key] = html; el.innerHTML = html; }
  }

  _formats() {
    const { locale, config } = this._card._hass;
    const timeZone = locale?.time_zone === 'server' ? config.time_zone : undefined;
    return {
      time: new Intl.DateTimeFormat(language(locale), { ...clockStyle(locale), minute: '2-digit', numberingSystem: 'latn', timeZone }),
      date: new Intl.DateTimeFormat(locale?.language, { weekday: 'long', day: 'numeric', month: 'long', timeZone }),
    };
  }

  _paint() {
    const { _card: card, _e: e } = this;
    const now = new Date();
    const format = (this._format ||= this._formats());
    const part = Object.fromEntries(format.time.formatToParts(now).map((x) => [x.type, x.value]));
    card._text(e.clock, `${part.hour}:${part.minute}`);
    card._text(e.half, part.dayPeriod || '');
    card._text(e.date, capital(format.date.format(now)));
    this._progress();
  }

  _progress() {
    const { _card: card, _e: e } = this;
    const st = this._lead && card._state(this._lead);
    if (!st) return;
    const dur = mediaDuration(st.attributes);
    const pos = this._frac != null ? this._frac * dur : card._position(st);
    e.line.classList.toggle('live', !dur);
    card._setSlider(e.line, dur ? clamp(pos / dur) : 0);
    card._text(e.pos, fmt(pos));
    card._text(e.dur, dur ? fmt(dur) : 'LIVE');
  }
}
