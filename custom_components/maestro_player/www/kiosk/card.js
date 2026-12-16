import { clamp } from '../core/maestro-core.js';
import { MaestroPlayerCard } from '../player/card.js';
import { togglePlayback } from '../player/ma.js';
import { TAG, TEXT, DEFAULTS, readConfig } from './const.js';
import { IdleTimer } from './idle.js';
import { bindKnob } from './knob.js';
import { KioskRoomsMixin } from './rooms.js';
import { Saver } from './saver.js';
import { SKIN } from './skins/index.js';
import { VuMeter } from './vu.js';

const VOLUME_STEP = 0.02;
const VOLUME_RATE = 250;
const HOLD = 1500;
const TITLE_MIN = 0.55;
const MINUTE = 60000;
const FIXED = { mode: 'section', collapsible: false };
const IDS = {
  card: 'card', title: 'title', artist: 'artist', vol: 'vol', volPct: 'volPct', muteBtn: 'muteBtn', roomList: 'roomList',
  progress: 'progress', canvas: 'viz', wave: 'wave', seek: 'seek', pos: 'pos', dur: 'dur', counter: 'counter',
  info: 'infoBtn', fav: 'favBtn', shuffle: 'shuffleBtn', play: 'playBtn', repeat: 'repeatBtn', panel: 'panel', powerBtn: 'powerBtn',
};

export class MaestroKioskCard extends MaestroPlayerCard {
  static getConfigElement() { return document.createElement(`${TAG}-editor`); }

  static getStubConfig(hass) { return { ...MaestroPlayerCard.getStubConfig(hass), ...DEFAULTS }; }

  setConfig(config) {
    this._kiosk = readConfig(config);
    super.setConfig({ ...config, dsp: FIXED, library: { ...config.library, ...FIXED }, queue: FIXED });
  }

  _wake() {
    super._wake();
    if (!this._els || this._visible === false || !this.isConnected) return;
    this._idle ||= new IdleTimer(() => { if (!this._panel && !this.preview) this._openSaver(false); });
    if (!this._idle.running) this._idle.start(this._kiosk.screensaver_timeout * MINUTE);
  }

  set layout(layout) { this.toggleAttribute('panel', layout === 'panel'); }

  getCardSize() { return 12; }

  getGridOptions() { return { columns: 'full', rows: 12, min_columns: 12, min_rows: 8 }; }

  _build() {
    const skin = SKIN[this._kiosk.skin];
    skin.load?.();
    this._theme = skin.theme;
    this._secCollapsed = {};
    this.shadowRoot.innerHTML = `<style>${skin.style}</style>${skin.html(this)}`;
    const $ = (id) => this.shadowRoot.getElementById(id);
    this._els = Object.fromEntries(Object.entries(IDS).map(([key, id]) => [key, $(id)]));
    this._els.bg = document.createElement('div');
    this._vu?.stop();
    this._vu = new VuMeter([...this.shadowRoot.querySelectorAll('.needle')]);
    this._saver?.close();
    this._saver = new Saver(this, $('saver'));
    this._els.digits = [...this._els.counter.children];
    this._cache = {};
    this._pic = undefined;
    this._lastPos = this._lastFrac = this._roomSig = undefined;
    this._panel = null;
    this._inlineDone = this._libInlineDone = this._qInlineDone = false;
    this._bindTransport($);
    this._bindSeek();
    this._bindVolume($);
    this._a11y();
    this._idle?.stop();
  }

  _bindTransport($) {
    const e = this._els;
    e.play.onclick = () => togglePlayback(this._hass, this._config.entity).catch((err) => this._notify(String(err?.message || err)));
    e.shuffle.onclick = () => this._command('mode', { mode: 'shuffle' });
    e.repeat.onclick = () => this._command('mode', { mode: 'repeat' });
    e.fav.onclick = () => this._toggleFavorite();
    e.info.onclick = () => this._togglePanel('info');
    e.muteBtn.onclick = () => this._muteAll();
    e.powerBtn.onclick = () => this._pressPower();
    $('nextBtn').onclick = () => this._command('next');
    $('prevBtn').onclick = () => this._command('previous');
  }

  _pressPower() {
    if (this._hasPower()) {
      const on = this._powerOn();
      this._togglePower();
      if (on) this._openSaver(true); else this._closeSaver();
      return;
    }
    if (this._saver.on) { this._closeSaver(); return; }
    this._openSaver(true);
    if (this._group(this._config.entity).length) this._detachMain();
    else if (this._state()?.state === 'playing') this._els.play.click();
  }

  _openSaver(silenced) {
    if (this._saver.on || !this._hass) return;
    this._saver.open(silenced);
    this._els.card.classList.add('saving');
    this._vu.set(false);
  }

  _closeSaver() {
    if (!this._saver.on) return;
    this._saver.close();
    this._els.card.classList.remove('saving');
    this._wake();
  }

  _updatePower() {
    const btn = this._els.powerBtn;
    const on = this._powerOn();
    if (this._pwPending != null && on === this._pwPending) { this._pwPending = null; clearTimeout(this._pwT); }
    btn.classList.toggle('lit', on);
    btn.classList.toggle('pending', this._pwPending != null);
    this._label(btn, this._hasPower() ? this._name(this._config.power_entity) : TEXT.powerOff);
  }

  _changed(prev, hass) {
    return super._changed(prev, hass) || (this._saver.on && Object.keys(hass.states).some((id) => id.startsWith('weather.') && prev.states[id] !== hass.states[id]));
  }

  _bindSeek() {
    const move = (f) => { this._seekFrac = f; };
    const end = (f) => {
      this._seekTo(f);
      clearTimeout(this._seekT);
      this._seekT = setTimeout(() => { this._seekFrac = null; this._wake(); }, HOLD);
    };
    this._drag(this._els.progress, move, end);
    this._drag(this._els.wave, move, end);
  }

  _bindVolume($) {
    let sent = 0;
    const level = () => this._volFrac ?? clamp(+this._state()?.attributes.volume_level || 0);
    const move = (f) => {
      this._volFrac = f;
      this._setSlider(this._els.vol, f);
      const now = Date.now();
      if (now - sent > VOLUME_RATE) { sent = now; this._setMasterVolume(f); }
    };
    const end = (f) => {
      this._volFrac = f;
      this._setSlider(this._els.vol, f);
      this._setMasterVolume(f);
      clearTimeout(this._volT);
      this._volT = setTimeout(() => { this._volFrac = null; }, HOLD);
    };
    bindKnob(this._els.vol, { get: level, move, end });
    $('volDown').onclick = () => end(clamp(level() - VOLUME_STEP));
    $('volUp').onclick = () => end(clamp(level() + VOLUME_STEP));
  }

  _setSlider(el, f) {
    if (el !== this._els.vol) { super._setSlider(el, f); return; }
    el.parentElement.style.setProperty('--level', f);
    this._text(this._els.volPct, `${Math.round(f * 100)}%`);
  }

  _update() {
    super._update();
    const playing = this._active && this._shown()?.state === 'playing';
    this._els.card.classList.toggle('playing', !!playing);
    this._fitTitle();
    if (this._state()) this._paintRooms();
    if (this._saver.on) this._saver.sync();
  }

  _fitTitle() {
    const el = this._els.title;
    const sig = `${el.textContent}|${el.clientWidth}`;
    if (sig === this._titleSig && this._titleEl === el) return;
    this._titleSig = sig;
    this._titleEl = el;
    el.style.setProperty('--fit', 1);
    const fit = el.scrollWidth > el.clientWidth ? Math.max(TITLE_MIN, (el.clientWidth / el.scrollWidth) * 0.98) : 1;
    el.style.setProperty('--fit', fit);
  }

  _renderSources() {
    super._renderSources();
    const panel = this._libPanel();
    panel.querySelectorAll('.wtab').forEach((tab) => {
      const label = document.createElement('span');
      label.textContent = tab.textContent;
      tab.replaceChildren(label);
      tab.title = label.textContent;
      tab.addEventListener('click', () => panel.classList.add('opened'));
    });
  }

  _crumb(label, back) {
    const name = this._tab ? this._tabLabel(this._tab) : '';
    if (label == null) super._crumb(name, () => this._libPanel().classList.remove('opened'));
    else super._crumb(`${name} / ${label}`, back);
  }

  _schedule() {
    if (!this._saver?.on) super._schedule();
  }

  _tick(time) {
    if (this._saver?.on) { this._saver.resume(); return; }
    super._tick(time);
    const st = this._shown();
    if (!st) return;
    const pos = this._seekFrac != null ? this._seekFrac * this._duration(st.attributes) : this._active ? this._position(st) : 0;
    this._paintCounter(pos);
    this._vu.set(!!this._active && st.state === 'playing', this._waveLevel(st, pos));
    this._fitTitle();
  }

  _paintCounter(pos) {
    const s = Math.max(0, Math.floor(pos || 0));
    const text = String(Math.floor(s / 60) % 100).padStart(2, '0') + String(s % 60).padStart(2, '0');
    this._els.digits.forEach((el, i) => this._text(el, text[i]));
  }

  _waveLevel(st, pos) {
    const bins = this._wave;
    const dur = this._duration(st.attributes);
    return bins?.length && dur ? bins[Math.round(clamp(pos / dur) * (bins.length - 1))] : null;
  }

  _sleep() {
    super._sleep();
    this._vu?.stop();
    this._saver?.pause();
    this._idle?.stop();
  }
}

for (const key of Object.getOwnPropertyNames(KioskRoomsMixin.prototype)) {
  if (key !== 'constructor') Object.defineProperty(MaestroKioskCard.prototype, key, Object.getOwnPropertyDescriptor(KioskRoomsMixin.prototype, key));
}
