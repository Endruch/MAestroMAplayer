import { P, svg, clamp, esc, STYLE_BASE, STYLE_MQ, resolveTheme } from '../core/maestro-core.js';
import { TAG, SPEAKERS_SVG, LIBRARY_SVG, EQ_SVG, TEXT, maSvg, hasMedia, fmt, DEFAULTS } from './const.js';
import { PLAYER_STYLE } from './styles.js';
import { MaMixin, togglePlayback } from './ma.js';
import { PowerMixin } from './power.js';
import { WaveMixin } from './wave.js';
import { InfoMixin } from './info.js';
import { LibraryMixin } from './library.js';
import { QueueMixin } from './queue.js';
import { SearchMixin } from './search.js';
import { RoomsMixin } from './rooms.js';
import { AddMenuMixin } from './menu.js';
import { EQ_FREQS, DspMixin } from './dsp.js';
import { shadeFor } from './tone.js';

export class MaestroPlayerCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._libCache = {};
    this._panel = null;
    this._seekFrac = null;
    this._volFrac = null;
    this._roomDrag = {};
    this._eq = { enabled: true, preamp: 0, gains: EQ_FREQS.map(() => 0) };
    this._loop = (t) => { this._raf = null; try { this._tick(t); } catch (_) {} this._schedule(); };
  }

  static getConfigElement() { return document.createElement(`${TAG}-editor`); }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {}).filter((id) => id.startsWith('media_player.'));
    const isMa = (id) => hass.entities?.[id]?.platform === 'music_assistant';
    const ok = (id) => !['unavailable', 'unknown'].includes(hass.states[id].state);
    const ma = ids.find((id) => isMa(id) && ok(id)) || ids.find(isMa);
    return { entity: ma || ids[0] || 'media_player.music_assistant' };
  }

  setConfig(config) {
    if (!config || !config.entity) throw new Error('Please define "entity" (a Music Assistant media_player)');
    if (this._raw?.entity !== config.entity) this._target = undefined;
    this._raw = config;
    this._configure();
  }

  _targetKey() { return `maestro-player-target:${this._raw.entity}`; }

  _savedTarget() {
    if (this._target !== undefined) return this._target;
    try { return localStorage.getItem(this._targetKey()); } catch (_) { return null; }
  }

  _selectPlayer(id) {
    if (!id) return;
    const next = id === this._raw.entity ? null : id;
    if (id === this._config.entity && next === (this._savedTarget() || null)) return;
    this._target = next;
    try {
      if (id === this._raw.entity) localStorage.removeItem(this._targetKey());
      else localStorage.setItem(this._targetKey(), id);
    } catch (_) {}
    const rooms = this._panel === 'rooms';
    this._configure();
    if (rooms && this._panel !== 'rooms') this._togglePanel('rooms');
  }

  _configure() {
    this._flushDsp();
    const config = this._raw;
    const home = config.entity;
    const saved = this._savedTarget();
    const active = saved && (!this._hass || this._usable(saved)) ? saved : home;
    const power = { ...(config.power_entities || {}), ...(config.power_entity ? { [home]: config.power_entity } : {}) };
    this._config = { ...DEFAULTS, icons: {}, ...config, entity: active, power_entities: power };
    if (active !== home) {
      if (power[active]) this._config.power_entity = power[active];
      else delete this._config.power_entity;
    }
    if (Array.isArray(config.shade)) {
      if (config.shade_top === undefined) this._config.shade_top = config.shade[0];
      if (config.shade_bottom === undefined) this._config.shade_bottom = config.shade[1];
    }
    if (this._config.entity !== this._playerKey) { this._playerKey = this._config.entity; this._resetPlayerState(); }
    this._dspLoaded = false;
    this._dspPeeked = false;
    this._build();
    if (this._hass) { this._update(); this._initInlineDsp(); this._peekDsp(); }
  }

  _resetPlayerState() {
    this._gen = (this._gen || 0) + 1;
    this._auto = false;
    for (const k of ['_waveT', '_infoT', '_dynT', '_dyn2T', '_qtT', '_qChangeT', '_saveT', '_searchT']) clearTimeout(this[k]);
    (this._qBurstT || []).forEach(clearTimeout);
    clearInterval(this._qPoll);
    Object.assign(this, {
      _entry: null, _saveT: null,
      _libCache: {}, _browseStack: {}, _browseNames: {}, _syncTries: {}, _searchCache: {}, _srcList: null, _providers: undefined, _added: new Set(),
      _queue: null, _queueLen: 0, _qPos: null, _qTok: (this._qTok || 0) + 1, _searchTok: (this._searchTok || 0) + 1, _srcSel: undefined,
      _station: null, _favUri: undefined, _fav: null, _favPlaying: null,
      _info: null, _infoUri: null, _infoLoading: false,
      _dsp: null, _dspSig: null, _eq: { enabled: true, preamp: 0, gains: EQ_FREQS.map(() => 0) },
      _dynKey: null, _dynamic: false, _waveKey: null, _candMemo: null,
    });
  }

  _isCurrent(gen) { return gen === this._gen; }

  _initInlineDsp() {
    this._initInlineSections();
    const di = this.shadowRoot.getElementById('dspInline');
    if (!di || !this._hass) return;
    di.hidden = !this._maAvailable();
    if (this._config.dsp_inline && !this._inlineDone && this._maAvailable()) {
      this._inlineDone = true;
      this._dspLoaded = false;
      this._renderEq(di, true);
    }
  }

  _initInlineSections() {
    if (!this._hass || !this._maAvailable()) return;
    if (this._config.library_inline && !this._libInlineDone && this.shadowRoot.getElementById('libInline')) {
      this._libInlineDone = true;
      this._renderSources();
    }
    if (this._config.queue_inline && !this._qInlineDone && this.shadowRoot.getElementById('queueInline')) {
      this._qInlineDone = true;
      this._initQueueInline();
    }
  }

  _usable(id) {
    const st = this._hass?.states[id];
    return !!st && st.state !== 'unavailable';
  }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    if (this._config && this._config.entity !== this._raw.entity && !this._usable(this._config.entity) && hass.states[this._raw.entity]) {
      this._configure();
      return;
    }
    if (!this._els) return;
    const e = this._config.entity;
    if (this._auto && prev && prev.states[e]?.attributes.media_title !== hass.states[e]?.attributes.media_title) this._autoTrackChanged();
    if (!prev || this._panel === 'rooms' || this._changed(prev, hass)) {
      this._update();
      if (prev) this._queueChanged();
    }
    this._initInlineDsp();
    this._peekDsp();
    if (this._panel === 'rooms') this._updateRooms();
  }

  _changed(prev, hass) {
    if (prev.entities !== hass.entities || prev.config !== hass.config) return true;
    const ids = [this._config.entity, this._config.power_entity, ...(hass.states[this._config.entity]?.attributes.group_members || []), ...this._maCandidates(hass)];
    return ids.some((id) => id && prev.states[id] !== hass.states[id]);
  }

  getCardSize() { return 4; }

  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6, min_rows: 4 }; }

  connectedCallback() {
    if (!this._io && 'IntersectionObserver' in window) {
      this._io = new IntersectionObserver(([en]) => {
        this._visible = en.isIntersecting;
        if (this._visible) this._wake(); else this._sleep();
      });
    }
    this._io?.observe(this);
    if (!this._rs && 'ResizeObserver' in window) {
      this._rs = new ResizeObserver(() => {
        if (this._els?.card.classList.contains('off')) this._placeRoomsOff();
        this._graphDirty = true;
        this._wake();
      });
    }
    this._rs?.observe(this);
    if (this._els && this._queueShown()) { this._loadQueue(); this._startQueuePoll(); }
    this._wake();
  }

  disconnectedCallback() {
    this._sleep();
    for (const k of ['_waveT', '_infoT', '_dynT', '_dyn2T', '_qtT', '_wheelT', '_seekT', '_volT', '_pwT']) clearTimeout(this[k]);
    this._flushDsp();
    this._closeAddMenu();
    this._waveKey = undefined; this._favUri = undefined; this._infoUri = undefined; this._dynKey = null;
    this._io?.disconnect();
    this._rs?.disconnect();
    this._watchOutside(false);
  }

  get _t() { return TEXT; }

  _state(id = this._config.entity) { return this._hass?.states?.[id]; }

  _shown(st = this._state()) {
    const g = st?.attributes.group_members || [];
    const lead = g.length > 1 && g[0] !== st.entity_id ? this._state(g[0]) : null;
    return lead || st;
  }

  _lead() { return this._shown()?.entity_id || this._config.entity; }

  _call(service, data = {}, entity = this._config.entity) {
    return this._hass.callService('media_player', service, { entity_id: entity, ...data });
  }

  _icon(name, fallback) {
    const src = this._config.icons?.[name];
    return src ? `<img src="${esc(src)}" alt="" draggable="false">` : fallback;
  }

  _url(u) {
    if (!u) return null;
    return u.startsWith('/') && this._hass?.hassUrl ? this._hass.hassUrl(u) : u;
  }

  _secKey() { return `maestro-player-sections:${this._config.entity}`; }

  _setCollapsed(name, on) {
    this._secCollapsed = { ...this._secCollapsed, [name]: on };
    try { localStorage.setItem(this._secKey(), JSON.stringify(this._secCollapsed)); } catch (_) {}
    const box = this.shadowRoot.querySelector(`.sec[data-sec="${name}"]`);
    if (box) {
      box.classList.toggle('closed', on);
      const btn = box.querySelector('.sec-toggle');
      btn.title = on ? TEXT.expand : TEXT.collapse;
      btn.setAttribute('aria-expanded', String(!on));
    }
    if (name === 'dsp' && !on) { this._graphDirty = true; this._wake(); setTimeout(() => { this._graphDirty = true; this._wake(); }, 400); }
    if (name !== 'queue') return;
    if (on) { clearInterval(this._qPoll); return; }
    if (this._queueShown()) { this._loadQueue(); this._startQueuePoll(); }
  }

  _build() {
    const c = this._config;
    try { this._secCollapsed = JSON.parse(localStorage.getItem(this._secKey()) || '{}') || {}; } catch (_) { this._secCollapsed = {}; }
    const sec = (name, label, body, raw) => {
      const closed = !!this._secCollapsed[name];
      return `<div class="sec${closed ? ' closed' : ''}" data-sec="${name}">
        <button class="sec-toggle" title="${esc(closed ? TEXT.expand : TEXT.collapse)}" aria-expanded="${!closed}"><span class="sec-name">${raw ? label : esc(label)}</span><svg viewBox="0 0 24 24"><path d="${P.chevron}"/></svg></button>
        <div class="sec-body"><div class="sec-in">${body}</div></div>
      </div>`;
    };
    const th = resolveTheme(c);
    this._theme = th;
    const cls = th.cls;
    this.shadowRoot.innerHTML = `
      <style>${STYLE_BASE}${PLAYER_STYLE}${STYLE_MQ}</style>
      <ha-card id="card" class="${cls}" style="--mmp-blur:${Number(c.blur) || 0}px;${th.vars}">
        <div class="bg" id="bg"></div><div class="shade"></div>
        <div class="head">
        <div class="content">
          <div class="top">
            <div class="top-left">
              <button class="source" id="sourceBtn" title="${esc(TEXT.sources)}" ${c.show_source && !c.library_inline ? '' : 'hidden'}><span class="src-icon">${this._icon('source', LIBRARY_SVG)}</span></button>
              ${c.show_eq && !c.dsp_inline ? `<button class="btn sm toggle" id="eqBtn">${this._icon('dsp', EQ_SVG)}</button>` : ''}
              ${c.show_info ? `<button class="btn sm infobtn" id="infoBtn" hidden>${this._icon('info', svg(P.info))}</button>` : ''}
              ${c.show_source_name !== false ? '<span class="srcname" id="srcName" hidden></span>' : ''}
            </div>
            <div class="top-right">
              <button class="btn sm" id="muteBtn"></button>
              <div class="slider" id="vol"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
              <span class="divider" id="roomsDiv" ${c.show_multiroom ? '' : 'hidden'}></span>
              <button class="btn sm" id="roomsBtn" ${c.show_multiroom ? '' : 'hidden'}>${this._icon('multiroom', SPEAKERS_SVG)}</button>
              ${this._hasPower() ? '<span class="divider" id="pwDiv"></span><span class="pw-space"></span>' : ''}
            </div>
          </div>
          <div class="meta"><div class="title" id="title"></div><div class="artist" id="artist"></div></div>
          <div class="seek" id="seek">
            <div class="viz" id="wave"><canvas id="viz"></canvas></div>
            <div class="slider" id="progress"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
            <div class="times"><span id="pos">0:00</span><span id="dur">0:00</span></div>
          </div>
          <div class="controls">
            <div class="cside l">
              <button class="mc fav" id="favBtn" title="${esc(TEXT.favorite)}" hidden>${maSvg('heart')}</button>
              <button class="mc" id="shuffleBtn"></button>
              ${c.show_previous ? `<button class="mc" id="prevBtn">${this._icon('previous', maSvg('prev'))}</button>` : ''}
            </div>
            <button class="mplay" id="playBtn"></button>
            <div class="cside r">
              <button class="mc" id="nextBtn">${this._icon('next', maSvg('next'))}</button>
              <button class="mc" id="repeatBtn"></button>
            </div>
          </div>
        </div>
        <div class="panel" id="panel"></div>
        ${this._hasPower() ? `<button class="btn sm power" id="powerBtn">${this._icon('power', svg(P.power))}</button>` : ''}
        ${this._hasPower() && c.show_multiroom ? `<button class="btn sm roomsoff" id="roomsOff">${this._icon('multiroom', SPEAKERS_SVG)}</button><span class="divider roomsoff-div" id="roomsOffDiv"></span>` : ''}
        </div>
        ${c.dsp_inline ? sec('dsp', TEXT.dsp, '<div class="dsp-inline" id="dspInline"></div>') : ''}
        ${c.library_inline ? sec('lib', TEXT.library, '<div class="panel open p-src inline-sec" id="libInline"></div>') : ''}
        ${c.queue_inline ? sec('queue', `${esc(TEXT.queue)}<span class="qcount" id="qCount">${this._queueLen || ''}</span>`, '<div class="queue-inline" id="queueInline"></div>', true) : ''}
      </ha-card>`;
    const $ = (id) => this.shadowRoot.getElementById(id);
    this._els = {
      card: $('card'), bg: $('bg'), title: $('title'), artist: $('artist'),
      vol: $('vol'), muteBtn: $('muteBtn'), progress: $('progress'), canvas: $('viz'), wave: $('wave'), seek: $('seek'), pos: $('pos'), dur: $('dur'),
      info: $('infoBtn'), rooms: $('roomsBtn'), roomsDiv: $('roomsDiv'), fav: $('favBtn'), roomsOff: $('roomsOff'), roomsOffDiv: $('roomsOffDiv'), pwDiv: $('pwDiv'), srcName: $('srcName'),
      shuffle: $('shuffleBtn'), play: $('playBtn'), repeat: $('repeatBtn'), eqBtn: $('eqBtn'), panel: $('panel'), power: $('powerBtn'),
    };
    this._cache = {};
    this._pic = undefined;
    this._lastPos = this._lastFrac = undefined;
    this._panel = null;
    this._inlineDone = false;
    this._libInlineDone = false;
    this._qInlineDone = false;

    if (this._els.power) this._els.power.onclick = () => this._togglePower();
    $('sourceBtn').onclick = () => this._togglePanel('src');
    if (this._els.info) this._els.info.onclick = () => this._togglePanel('info');
    $('roomsBtn').onclick = () => (this._unlinkMode ? this._unlink() : this._togglePanel('rooms'));
    if (this._els.roomsOff) this._els.roomsOff.onclick = () => this._togglePanel('rooms');
    if (this._els.eqBtn) this._els.eqBtn.onclick = () => this._togglePanel('eq');
    this.shadowRoot.querySelectorAll('.sec').forEach((box) => {
      box.querySelector('.sec-toggle').onclick = () => this._setCollapsed(box.dataset.sec, !this._secCollapsed[box.dataset.sec]);
    });
    this._els.muteBtn.onclick = () => this._muteAll();
    this._els.shuffle.onclick = () => this._queueToggle('shuffle', () => ({ shuffle: !this._shown()?.attributes.shuffle }));
    this._els.repeat.onclick = () => this._queueToggle('repeat', () => {
      const order = ['off', 'all', 'one'];
      const cur = this._shown()?.attributes.repeat || 'off';
      return { repeat: order[(order.indexOf(cur) + 1) % 3] };
    });
    this._els.play.onclick = () => togglePlayback(this._hass, this._lead()).catch((e) => this._notify(String(e?.message || e)));
    this._els.fav.onclick = () => this._toggleFavorite();
    $('nextBtn').onclick = () => this._next();
    if ($('prevBtn')) $('prevBtn').onclick = () => this._call('media_previous_track', {}, this._lead());

    const seekEnd = (f) => {
      const dur = this._duration(this._shown()?.attributes || {});
      if (dur) this._call('media_seek', { seek_position: Math.round(f * dur) }, this._lead());
      clearTimeout(this._seekT);
      this._seekT = setTimeout(() => { this._seekFrac = null; this._wake(); }, 1500);
    };
    this._drag(this._els.progress, (f) => { this._seekFrac = f; }, seekEnd);
    this._drag(this._els.wave, (f) => { this._seekFrac = f; }, seekEnd);
    this._els.wave.addEventListener('pointermove', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      const r = this._els.wave.getBoundingClientRect();
      this._waveHover = r.width ? clamp((ev.clientX - r.left) / r.width) : null;
      this._wake();
    });
    this._els.wave.addEventListener('pointerleave', () => { this._waveHover = null; this._wake(); });

    let last = 0;
    this._drag(this._els.vol, (f) => {
      this._volFrac = f; this._setSlider(this._els.vol, f);
      const now = Date.now(); if (now - last > 250) { last = now; this._setMasterVolume(f); }
    }, (f) => {
      this._setMasterVolume(f);
      clearTimeout(this._volT);
      this._volT = setTimeout(() => { this._volFrac = null; }, 1500);
    });
    this._a11y();
  }

  _drag(el, onMove, onEnd, axis = 'x') {
    const frac = (e) => {
      const r = el.getBoundingClientRect();
      return axis === 'x' ? clamp((e.clientX - r.left) / r.width) : clamp(1 - (e.clientY - r.top) / r.height);
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const touch = e.pointerType === 'touch' && axis === 'x';
      let active = false;
      const begin = (ev) => {
        active = true;
        el.setPointerCapture(ev.pointerId);
        el.classList.add('drag');
        onMove(frac(ev));
        this._wake();
      };
      const move = (ev) => {
        if (!active) {
          const dx = Math.abs(ev.clientX - e.clientX), dy = Math.abs(ev.clientY - e.clientY);
          if (dy > 8 && dy > dx) { done(); return; }
          if (dx > 6) begin(ev);
          return;
        }
        onMove(frac(ev));
        this._wake();
      };
      const done = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', cancel);
      };
      const up = (ev) => {
        done();
        if (!active) begin(ev);
        el.classList.remove('drag');
        onEnd(frac(ev));
        this._wake();
      };
      const cancel = (ev) => {
        done();
        if (!active) return;
        el.classList.remove('drag');
        onEnd(frac(ev));
        this._wake();
      };
      if (!touch) { e.preventDefault(); begin(e); }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', cancel);
    });
  }

  _setSlider(el, f) {
    el.querySelector('.fill').style.width = `${f * 100}%`;
    el.querySelector('.knob').style.left = `${f * 100}%`;
  }

  _html(key, el, html) { if (this._cache[key] !== html) { this._cache[key] = html; el.innerHTML = html; } }

  _label(el, text) {
    if (el && el.getAttribute('aria-label') !== text) { el.setAttribute('aria-label', text); el.title = text; }
  }

  _a11y() {
    const t = TEXT, $ = (id) => this.shadowRoot.getElementById(id);
    const labels = { sourceBtn: t.sources, eqBtn: t.dsp, infoBtn: t.info, roomsBtn: t.multiroom, roomsOff: t.multiroom, favBtn: t.favorite, shuffleBtn: t.shuffle, prevBtn: t.previous, nextBtn: t.next };
    for (const [id, text] of Object.entries(labels)) this._label($(id), text);
    const slider = (el, label, step, get, set) => {
      Object.assign(el, { tabIndex: 0 });
      el.setAttribute('role', 'slider');
      el.setAttribute('aria-label', label);
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', '100');
      el.addEventListener('keydown', (ev) => {
        const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: step * 2, PageDown: -step * 2 }[ev.key];
        if (d == null) return;
        ev.preventDefault();
        set(clamp(get() + d));
      });
    };
    slider(this._els.vol, t.volume, 0.05, () => +this._state()?.attributes.volume_level || 0, (f) => this._setMasterVolume(f));
    slider(this._els.progress, t.seek, 0.02, () => {
      const st = this._shown(), dur = this._duration(st?.attributes || {});
      return dur ? this._position(st) / dur : 0;
    }, (f) => {
      const dur = this._duration(this._shown()?.attributes || {});
      if (dur) this._call('media_seek', { seek_position: Math.round(f * dur) }, this._lead());
    });
  }

  _text(el, v) { if (el.textContent !== v) el.textContent = v; }

  _update() {
    const st = this._state();
    const t = this._t;
    const e = this._els;
    this._updatePower();
    const noMa = this._hass?.config?.components && !this._hass.config.components.includes('music_assistant');
    if (!st || noMa) {
      e.title.textContent = noMa ? t.noMa : `${t.notFound}: ${this._config.entity}`;
      e.artist.textContent = noMa ? t.noMaHint : '';
      return;
    }
    const src = this._shown(st);
    const a = src.attributes;
    const own = st.attributes;
    const na = st.state === 'unavailable';
    const active = !na && hasMedia(src);
    this._active = active;
    e.card.classList.toggle('na', na);
    this._text(e.title, active ? (a.media_title || '') : na ? t.unavailable : t.nothing);
    this._text(e.artist, active ? (a.media_artist || a.media_album_name || '') : (own.friendly_name || ''));
    this._watchWave(active && this._config.show_spectrum !== false ? src : null);

    const playing = src.state === 'playing';
    this._html('play', e.play, playing ? this._icon('pause', maSvg('pause')) : this._icon('play', maSvg('play')));
    this._label(e.play, playing ? t.pause : t.play);
    e.shuffle.setAttribute('aria-pressed', String(!!a.shuffle));
    e.shuffle.classList.toggle('on', !!a.shuffle);
    this._html('shuffle', e.shuffle, this._icon('shuffle', maSvg(a.shuffle ? 'shuffleOn' : 'shuffleOff')));
    const rep = a.repeat || 'off';
    e.repeat.classList.toggle('on', rep !== 'off');
    this._label(e.repeat, rep === 'one' ? t.repeatOne : rep === 'all' ? t.repeatAll : t.repeat);
    e.repeat.setAttribute('aria-pressed', String(rep !== 'off'));
    this._html('repeat', e.repeat, rep === 'one' ? this._icon('repeat_one', maSvg('repeatOne'))
      : this._icon('repeat', maSvg(rep === 'all' ? 'repeat' : 'repeatOff')));
    this._watchFavorite(active ? a.media_content_id : null);
    const muted = this._groupMuted();
    this._html('mute', e.muteBtn, muted ? this._icon('mute', svg(P.mute)) : this._icon('volume', svg(P.volume)));
    this._label(e.muteBtn, muted ? t.unmute : t.mute);
    e.muteBtn.classList.toggle('muted', muted);
    if (this._volFrac == null) this._setSlider(e.vol, clamp(+own.volume_level || 0));
    e.vol.setAttribute('aria-valuenow', String(Math.round(clamp(+own.volume_level || 0) * 100)));
    if (e.rooms) {
      const players = this._maPlayers();
      const multi = !!this._config.show_multiroom && players.length > 1;
      this._unlinkMode = !multi && this._group(this._config.entity).length > 0;
      e.rooms.hidden = !multi && !this._unlinkMode;
      e.roomsDiv.hidden = e.rooms.hidden;
      if (!multi && this._panel === 'rooms') this._togglePanel('rooms');
      this._html('rooms', e.rooms, this._unlinkMode ? svg(P.link) : this._icon('multiroom', SPEAKERS_SVG));
      e.rooms.classList.toggle('link', this._unlinkMode);
      e.rooms.classList.toggle('on', this._unlinkMode);
      const others = !this._unlinkMode && this._othersPlaying(players);
      e.rooms.classList.toggle('playing', others);
      e.rooms.title = this._unlinkMode ? t.unlink : others ? t.othersPlaying : '';
      if (e.roomsOff) {
        const appears = multi && !e.roomsOff.classList.contains('show');
        e.roomsOff.classList.toggle('show', multi);
        e.roomsOffDiv.classList.toggle('show', multi);
        if (appears && e.card.classList.contains('off')) this._placeRoomsOff();
        e.roomsOff.classList.toggle('playing', others);
        e.roomsOff.title = others ? t.othersPlaying : '';
      }
    }
    if (e.eqBtn) e.eqBtn.hidden = !this._maAvailable();
    if (e.eqBtn) e.eqBtn.classList.toggle('on', this._panel === 'eq' || (this._dspLoaded && this._eq.enabled && this._eq.gains.some((g) => g)));

    const dur = this._duration(a);
    this._text(e.dur, active ? (dur ? fmt(dur) : 'LIVE') : '0:00');
    e.progress.classList.toggle('live', !active || !dur);
    this._live = active && !dur;
    this._applyRadio();

    clearTimeout(this._dynT);
    this._dynT = setTimeout(() => this._checkDynamic(false), 400);
    this._scheduleInfo(active ? a.media_content_id : null);

    const pic = active && this._theme?.art ? (a.entity_picture_local || a.entity_picture) : null;
    if (pic !== this._pic) {
      this._pic = pic;
      const url = this._url(pic);
      e.bg.style.backgroundImage = url ? `url("${url.replace(/"/g, '%22')}")` : '';
      this._applyShade(url);
    }
    this._wake();
  }

  _applyShade(url) {
    const th = this._theme, c = this._config, card = this._els.card;
    const set = (t, b) => { card.style.setProperty('--mmp-shade-top', t); card.style.setProperty('--mmp-shade-bottom', b); };
    if (!url || c.shade_top !== undefined || c.shade_bottom !== undefined) { set(th.top, th.bottom); return; }
    const pic = this._pic;
    shadeFor(url, th.p.text, th.p.bg, Number(th.top)).then((a) => {
      if (this._pic === pic && this._els.card === card) set(a ?? th.top, Math.max(a ?? 0, Number(th.bottom)));
    });
  }

  _isStream(a) { return /:\/\/radio\//.test(a.media_content_id || ''); }

  _duration(a) { return this._isStream(a) ? 0 : +a.media_duration || 0; }

  _position(st) {
    const a = st.attributes;
    const q = this._qPos;
    if (a.media_position == null && a.media_position_updated_at == null && q && q.uri === a.media_content_id) {
      let p = +q.elapsed || 0;
      if (st.state === 'playing' && q.at) p += Math.max(0, Date.now() - q.at) / 1000;
      return p;
    }
    let p = +a.media_position || 0;
    if (st.state === 'playing' && a.media_position_updated_at) {
      p += (Date.now() - new Date(a.media_position_updated_at).getTime()) / 1000;
    }
    const d = +a.media_duration || 0;
    return d ? Math.min(p, d) : p;
  }

  _wake() {
    clearTimeout(this._slowT);
    this._slowT = null;
    if (this._raf == null && this._visible !== false && this.isConnected) this._raf = requestAnimationFrame(this._loop);
  }

  _sleep() {
    cancelAnimationFrame(this._raf);
    clearTimeout(this._slowT);
    this._raf = null;
    this._slowT = null;
  }

  _schedule() {
    if (this._raf != null || this._slowT || this._visible === false || !this.isConnected || !this._els) return;
    if (this._seekFrac != null || this._waveHover != null || (this._graphDirty && (this._panel === 'eq' || this._config.dsp_inline))) { this._raf = requestAnimationFrame(this._loop); return; }
    const playing = this._active && this._shown()?.state === 'playing';
    if (playing || this._panel === 'rooms') this._slowT = setTimeout(() => { this._slowT = null; this._wake(); }, 250);
  }

  _tick(time) {
    if (!this._config || !this._els) return;
    const st = this._shown();
    if (!st) return;
    const active = this._active;
    const dur = active ? this._duration(st.attributes) : 0;
    const pos = active ? this._position(st) : 0;
    const frac = this._seekFrac != null ? this._seekFrac : dur ? clamp(pos / dur) : 0;
    const step = Math.round(frac * 1000);
    if (step !== this._lastFrac && !this._wave) { this._lastFrac = step; this._setSlider(this._els.progress, frac); }
    else if (this._wave) this._lastFrac = null;
    const txt = fmt(this._seekFrac != null ? this._seekFrac * dur : pos);
    if (txt !== this._lastPos) { this._lastPos = txt; this._els.pos.textContent = txt; }
    this._drawWave(frac);
    if (this._panel === 'eq' || this._config.dsp_inline) this._drawEqGraph();
    if (this._panel === 'info' && this._lrc && this._infoTab === 'lyrics') this._syncLyrics(st);
    if (this._panel === 'rooms' && time - (this._roomsT || 0) > 500) { this._roomsT = time; this._roomsProgress(); }
  }

  _hasPower() { return !!this._config.power_entity && this._config.show_power !== false; }

  _notify(message) {
    this.dispatchEvent(new CustomEvent('hass-notification', { detail: { message }, bubbles: true, composed: true }));
  }

  async _next() {
    if (this._maAvailable()) {
      const r = await this._ws('queue/next').catch(() => null);
      if (r?.random) return;
    }
    this._call('media_next_track', {}, this._lead());
  }

  _queueToggle(attr, data) {
    if (this._dynamic) { this._notify(this._t.dynamic); return; }
    const before = this._shown()?.attributes[attr];
    this._call(`${attr}_set`, data(), this._lead());

    clearTimeout(this._qtT);
    this._qtT = setTimeout(async () => {
      if (this._shown()?.attributes[attr] !== before) return;
      await this._checkDynamic(true);
      if (this._dynamic) this._notify(this._t.dynamic);
    }, 2000);
  }

  async _checkDynamic(force) {
    const st = this._state();
    const q = st?.attributes.active_queue;
    const key = `${q}|${st?.attributes.media_content_id}|${st?.state}|${st?.attributes.media_title}`;
    if (!q || !this._active || !this._maAvailable()) { this._dynKey = null; this._setDynamic(false); this._setSourceName(null); this._setStation(null); return; }
    if (!force && key === this._dynKey) return;
    if (!force) {

      clearTimeout(this._dyn2T);
      this._dyn2T = setTimeout(() => this._checkDynamic(true), 3000);
    }
    this._dynKey = key;
    try {
      this._setDynamic(await this._queueIsDynamic());
    } catch (_) {}
  }

  _setSourceName(name) {
    const el = this._els.srcName;
    if (!el) return;
    const show = !!name && this._active;
    el.hidden = !show;
    if (show) { this._text(el, name); el.title = name; }
  }

  _setDynamic(v) {
    this._dynamic = v;
    this._applyRadio();
  }

  _applyRadio() {
    const radio = !!(this._dynamic || this._live);
    this._els.card.classList.toggle('radio', radio);
    this._els.card.classList.toggle('noskip', !!this._live && !this._dynamic && this._queueLen === 1);
  }

  _groupIds() {
    const st = this._state();
    return [...new Set([this._config.entity, ...(st?.attributes.group_members || [])])].filter((id) => this._state(id));
  }

  _groupMuted() {
    const ids = this._groupIds();
    return ids.length > 0 && ids.every((id) => this._state(id).attributes.is_volume_muted);
  }

  _muteAll() {
    const mute = !this._groupMuted();
    for (const id of this._groupIds()) this._call('volume_mute', { is_volume_muted: mute }, id);
  }

  _setMasterVolume(v) {
    const st = this._state();
    if (!st) return;
    v = Math.round(clamp(v) * 100) / 100;
    const cur = +st.attributes.volume_level || 0;
    this._call('volume_set', { volume_level: v });
    if (!this._config.sync_group_volume) return;
    const members = (st.attributes.group_members || []).filter((id) => id !== this._config.entity && this._state(id));
    const d = v - cur;
    for (const id of members) {
      const raw = this._state(id).attributes.volume_level;
      if (raw == null || Number.isNaN(+raw)) continue;
      const mv = +raw;
      this._call('volume_set', { volume_level: Math.round(clamp(mv + d) * 100) / 100 }, id);
    }
  }

  _watchOutside(on) {
    if (on && !this._outside) {
      this._outside = (e) => { if (this._panel && !e.composedPath().includes(this)) this._togglePanel(this._panel); };
      this._escKey = (e) => { if (e.key === 'Escape' && this._panel) this._togglePanel(this._panel); };
      document.addEventListener('pointerdown', this._outside, true);
      document.addEventListener('keydown', this._escKey);
    } else if (!on && this._outside) {
      document.removeEventListener('pointerdown', this._outside, true);
      document.removeEventListener('keydown', this._escKey);
      this._outside = null;
    }
  }

  _togglePanel(kind) {
    const p = this._els.panel;
    const close = this._panel === kind;
    this._panel = close ? null : kind;
    this._watchOutside(!!this._panel);
    p.classList.toggle('open', !close);
    if (kind === 'eq' && !close) this._dspLoaded = false;
    if (!close) {
      p.className = `panel open p-${kind}`;
      if (kind === 'src') this._renderSources();
      else if (kind === 'info') this._renderInfo();
      else if (kind === 'rooms') this._renderRooms();
      else this._renderEq();
    }
    if (this._hass) this._update();
    this._wake();
  }

  _bindClose() {
    const p = this._els.panel;
    p.onclick = (e) => {
      const el = e.target;
      if (el === p || el.classList.contains('col') || el.classList.contains('libcol') || el.classList.contains('lhead') || el.classList.contains('list') || el.classList.contains('tiles')) this._togglePanel(this._panel);
    };
  }

  _name(id) { return this._state(id)?.attributes.friendly_name || id; }

  _eqStatus(text) { const el = this.shadowRoot.getElementById('eqStatus'); if (el) el.textContent = text || ''; }
}

for (const mixin of [WaveMixin, PowerMixin, InfoMixin, LibraryMixin, SearchMixin, QueueMixin, RoomsMixin, MaMixin, DspMixin, AddMenuMixin]) {
  for (const key of Object.getOwnPropertyNames(mixin.prototype)) {
    if (key !== 'constructor') Object.defineProperty(MaestroPlayerCard.prototype, key, Object.getOwnPropertyDescriptor(mixin.prototype, key));
  }
}
