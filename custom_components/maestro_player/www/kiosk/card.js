import { clamp } from '../core/maestro-core.js';
import { MaestroPlayerCard } from '../player/card.js';
import { togglePlayback } from '../player/ma.js';
import { TAG, TEXT, DEFAULTS, readConfig } from './const.js';
import { openCardEditor } from './dashboard.js';
import { IdleTimer } from './idle.js';
import { bindKnob } from './knob.js';
import { withMedia } from './media.js';
import { arrange } from './views.js';
import { withRooms } from './rooms.js';
import { inDialog, showcase } from './showcase.js';
import { SAVER_STYLE, Saver, saverHtml } from './saver/index.js';
import { SKIN } from './skins/index.js';
import { STAGE_STYLE, Stage } from './stage.js';
import { VuMeter } from './vu.js';

const VOLUME_STEP = 0.02;
const VOLUME_RATE = 250;
const HOLD = 1500;
const TITLE_MIN = 0.55;
const MINUTE = 60000;
const OFF_IDLE = 30000;
const FIXED = { mode: 'section', collapsible: false };
const IDS = {
  card: 'card', title: 'title', artist: 'artist', vol: 'vol', muteBtn: 'muteBtn', settings: 'settingsBtn', roomList: 'roomList',
  progress: 'progress', canvas: 'viz', wave: 'wave', seek: 'seek', pos: 'pos', dur: 'dur', counter: 'counter',
  cover: 'cover', info: 'infoInline', infoBox: 'infoBox', infoBtn: 'infoBtn', fav: 'favBtn', shuffle: 'shuffleBtn', play: 'playBtn', repeat: 'repeatBtn', panel: 'panel', power: 'powerBtn', srcName: 'srcName',
};

export class MaestroKioskCard extends withRooms(withMedia(MaestroPlayerCard)) {
  static getConfigElement() { return document.createElement(`${TAG}-editor`); }

  static getStubConfig(hass) { return { ...MaestroPlayerCard.getStubConfig(hass), ...DEFAULTS }; }

  setConfig(config) {
    this._kiosk = readConfig(config);
    this._source = config;
    super.setConfig({ ...config, player: { ...config.player, info: this._kiosk.info }, dsp: FIXED, library: { ...config.library, ...FIXED }, queue: FIXED });
  }

  _wake() {
    super._wake();
    if (!this._els || this._visible === false || !this.isConnected) return;
    this._idle ||= new IdleTimer(() => this._rest());
    this._idle.start(this._idleDelay());
  }

  _idleDelay() {
    const { screensaver, screensaver_timeout: minutes } = this._kiosk;
    if (!screensaver) return 0;
    if (!this._powerOn()) return minutes * MINUTE || OFF_IDLE;
    return this._shown()?.state === 'playing' ? 0 : minutes * MINUTE;
  }

  _rest() {
    if (this.preview || document.hidden || this._saver.on) return;
    this._openSaver();
    if (this._hasPower() && this._powerOn()) this._togglePower();
  }

  get preview() { return !!this._preview; }

  set preview(on) {
    if (on || this._preview) this._closeSaver();
    this._preview = on;
    this._place();
    this._showcase();
  }

  _showcase() {
    if (!this.preview) return;
    if (showcase.on && this._kiosk.screensaver && inDialog(this)) this._openSaver(); else this._closeSaver();
  }

  connectedCallback() {
    super.connectedCallback();
    showcase.add(this);
    this._place();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    showcase.remove(this);
    this._menus = false;
    this._place();
  }

  _place() {
    if (!this._stage) return;
    this._stage.set(this.isConnected && this._kiosk.mode === 'fullscreen' && !this.preview && !this._menus);
    this._graphDirty = true;
    this._wake();
  }

  _openSettings() {
    if (!openCardEditor(this, this._source)) this._notify(TEXT.yamlOnly);
  }

  _toggleMenus() {
    if (this._kiosk.mode !== 'fullscreen') return;
    this._menus = !this._menus;
    this._place();
  }

  set layout(layout) { this.toggleAttribute('panel', layout === 'panel'); }

  getCardSize() { return 12; }

  getGridOptions() { return { columns: 'full', rows: 12, min_columns: 12, min_rows: 8 }; }

  _build() {
    const skin = SKIN[this._kiosk.skin];
    skin.load?.();
    this._theme = skin.theme;
    this._secCollapsed = {};
    this._alone = this._isAlone();
    this._layout = arrange(this._kiosk, this._alone);
    const resting = this._saver?.on;
    this.shadowRoot.innerHTML = `<style>${skin.style(this._kiosk.orientation)}${SAVER_STYLE}${STAGE_STYLE}</style><div class="stage" id="stage" popover="manual">${skin.html(this)}${saverHtml}</div>`;
    const $ = (id) => this.shadowRoot.getElementById(id);
    this._els = Object.fromEntries(Object.entries(IDS).map(([key, id]) => [key, $(id)]));
    this._els.bg = document.createElement('div');
    this._roomRows = null;
    this._vu?.stop();
    this._vu = new VuMeter([...this.shadowRoot.querySelectorAll('.needle')]);
    this._motion?.stop();
    this._motion = skin.motion?.(this.shadowRoot) || null;
    this._saver?.close();
    this._saver = new Saver(this, $('saver'));
    this._stage?.set(false);
    this._stage = new Stage($('stage'), $('logo'), () => this._toggleMenus());
    this._els.digits = [...this._els.counter.children];
    this._cache = {};
    this._pic = undefined;
    this._lastPos = this._lastFrac = this._roomSig = undefined;
    this._panel = null;
    this._infoUri = undefined;
    this._inlineDone = this._libInlineDone = this._qInlineDone = false;
    this._bindTransport($);
    this._bindSeek();
    this._bindVolume($);
    this._bindMedia($);
    this._a11y();
    this._idle?.stop();
    this._place();
    if (resting && !this.preview) this._openSaver();
  }

  _isAlone() {
    if (!this._config.show_multiroom) return true;
    const known = this._config.players?.length || this._status?.rooms?.[0] === this._config.entity;
    if (!this._hass || !known) return !!this._alone;
    return this._maCandidates().filter((id) => this._state(id)).length < 2;
  }

  _bindTransport($) {
    const e = this._els;
    e.play.onclick = () => togglePlayback(this._hass, this._config.entity).catch((err) => this._notify(String(err?.message || err)));
    e.shuffle.onclick = () => this._command('mode', { mode: 'shuffle' });
    e.repeat.onclick = () => this._command('mode', { mode: 'repeat' });
    e.fav.onclick = () => this._toggleFavorite();
    e.infoBtn.onclick = () => this._growInfo();
    e.settings.onclick = () => this._openSettings();
    e.infoBtn.hidden = !this._kiosk.info;
    if (this._kiosk.info) $('infoClose').onclick = () => this._growInfo();
    e.muteBtn.onclick = () => this._muteAll();
    e.power.hidden = !this._hasPower();
    e.power.onclick = () => this._togglePower();
    $('nextBtn').onclick = () => this._command('next');
    $('prevBtn').onclick = () => this._command('previous');
  }

  _openSaver() {
    if (!this._saver || this._saver.on || !this._hass) return;
    this._saver.open();
    this._menus = false;
    this._place();
    this._els.card.classList.add('saving');
    this._vu.set(false);
    this._motion?.set(false);
  }

  _closeSaver() {
    if (!this._saver?.on) return;
    this._saver.close();
    this._els.card.classList.remove('saving');
    this._wake();
  }

  _updatePower() {
    super._updatePower();
    const on = this._powerOn();
    const entity = this._config.power_entity;
    const seen = this._power;
    this._power = { on, entity };
    if (!on && this._els.infoBox?.classList.contains('big')) this._growInfo();
    if (seen && (seen.entity !== entity || seen.on === on)) return;
    if (!on && !this.preview && this._kiosk.screensaver) this._openSaver(); else if (seen && on) this._closeSaver();
  }

  _changed(prev, hass) {
    return super._changed(prev, hass) || this._saver.watches(prev, hass)
      || Object.values(this._config.power_entities).some((id) => prev.states[id] !== hass.states[id]);
  }

  _growInfo() {
    this._els.infoBtn.classList.toggle('on', this._els.infoBox.classList.toggle('big'));
    this._lyIdx = -1;
    this._wake();
  }

  _infoHost() { return this._els.info; }

  _infoOpen() { return !!this._els.info; }

  _infoGone() { this._els.info.replaceChildren(); }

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
    for (const [id, step] of [['volDown', -VOLUME_STEP], ['volUp', VOLUME_STEP]]) {
      const key = $(id);
      if (key) key.onclick = () => end(clamp(level() + step));
    }
  }

  _setSlider(el, f) {
    if (el !== this._els.vol) { super._setSlider(el, f); return; }
    el.parentElement.style.setProperty('--level', f);
  }

  _update() {
    if (this._isAlone() !== this._alone) { this._configure(); return; }
    super._update();
    this._paintCover();
    this._els.settings.hidden = this._kiosk.mode !== 'fullscreen' || !this._hass.user?.is_admin;
    const playing = this._active && this._shown()?.state === 'playing';
    this._els.card.classList.toggle('playing', !!playing);
    this._fitTitle();
    if (this._state() && this._els.roomList) this._paintRooms();
    this._showcase();
    if (this._saver.on) this._saver.sync();
  }

  _paintCover() {
    const el = this._els.cover;
    if (!el || el.dataset.pic === (this._pic || '')) return;
    el.dataset.pic = this._pic || '';
    el.style.backgroundImage = this._pic ? `url(${JSON.stringify(this._pic)})` : '';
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

  _schedule() {
    if (!this._saver?.on) super._schedule();
  }

  _tick(time) {
    if (this._saver?.on) { this._saver.resume(); return; }
    super._tick(time);
    const st = this._shown();
    if (!st) return;
    this._paintRoomSeek();
    const pos = this._seekFrac != null ? this._seekFrac * this._duration(st.attributes) : this._active ? this._position(st) : 0;
    this._paintCounter(pos);
    const playing = !!this._active && st.state === 'playing';
    this._vu.set(playing, this._waveLevel(st, pos));
    if (this._motion) {
      const dur = this._active ? this._duration(st.attributes) : 0;
      this._motion.set(playing, !this._active ? 0 : dur ? pos / dur : null);
    }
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
    this._motion?.stop();
    this._saver?.pause();
    this._idle?.stop();
  }
}
