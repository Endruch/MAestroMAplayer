import { MinuteTimer, clockText } from '../../core/clock.js';
import { WeatherView, weatherEntity } from './weather.js';

export { SAVER_STYLE } from './style.js';

const PARTS = ['clock', 'period', 'date', 'weather', 'rooms'];

let font = null;

const loadFont = () => {
  if (font) return;
  font = new FontFace('MAestro Clock', `url("${new URL('./clock.ttf', import.meta.url).href}")`, { display: 'swap' });
  document.fonts.add(font);
  font.load().catch(() => {});
};

export const saverHtml = `
  <div class="saver" id="saver"><div class="sv-grid">
    <div class="sv-main">
      <div class="sv-time"><div class="sv-clock"></div><span class="sv-period"></span></div>
      <div class="sv-date"></div>
      <div class="sv-weather"></div>
    </div>
    <div class="sv-rooms"></div>
  </div></div>`;

const line = (name, text) => {
  const el = document.createElement('div');
  el.className = name;
  el.textContent = text;
  return el;
};

export class Saver {
  constructor(card, root) {
    loadFont();
    this._card = card;
    this._root = root;
    this._e = Object.fromEntries(PARTS.map((name) => [name, root.querySelector(`.sv-${name}`)]));
    this._weather = new WeatherView(card, this._e.weather);
    this._clock = new MinuteTimer(() => this._paintClock());
    this.on = false;
    root.onclick = () => card._closeSaver();
  }

  open() {
    this.on = true;
    this._roomSig = null;
    this._weather.open();
    this._syncRooms();
    this.resume();
    this._root.classList.add('open');
  }

  close() {
    if (!this.on) return;
    this.on = false;
    this.pause();
    this._weather.close();
    this._root.classList.remove('open');
  }

  resume() { if (this.on) this._clock.start(); }

  pause() { this._clock.stop(); }

  sync() {
    this._weather.sync();
    this._syncRooms();
  }

  watches(prev, hass) {
    const id = weatherEntity(hass, this._card._kiosk.weather);
    return this.on && prev.states[id] !== hass.states[id];
  }

  _streams() {
    const card = this._card;
    const ids = card._config.show_multiroom ? card._maPlayers() : [card._config.entity];
    const streams = new Map();
    for (const id of ids) {
      const src = card._shown(card._state(id));
      if (src?.state !== 'playing') continue;
      const stream = streams.get(src.entity_id) || { names: [], title: src.attributes.media_title || '', artist: src.attributes.media_artist || src.attributes.media_album_name || '' };
      stream.names.push(card._name(id));
      streams.set(src.entity_id, stream);
    }
    return [...streams.values()];
  }

  _syncRooms() {
    const streams = this._streams();
    const sig = JSON.stringify(streams);
    if (sig === this._roomSig) return;
    this._roomSig = sig;
    this._root.classList.toggle('busy', streams.length > 0);
    this._e.rooms.replaceChildren(...streams.map((stream) => {
      const row = document.createElement('div');
      row.append(line('sv-room', stream.names.join(' + ')), line('sv-title', stream.title), line('sv-artist', stream.artist));
      return row;
    }));
  }

  _paintClock() {
    const { time, period, date } = clockText(this._card._hass);
    this._card._text(this._e.clock, time);
    this._card._text(this._e.period, period);
    this._card._text(this._e.date, this._card._kiosk.screensaver_date ? date : '');
  }
}
