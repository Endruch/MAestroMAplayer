import { P, svg, clamp, esc, THEME_NAMES, THEME_LABELS, DEFAULT_THEME, resolveTheme, openPopup, loadSettings, withSettings } from '../core/maestro-core.js';
import { TAG, TEXT, hasMedia } from './const.js';
import { BADGE_STYLE } from './styles.js';
import { silencePlayer, switchPower, entityOn } from './power.js';
import { togglePlayback } from './ma.js';
import { MaestroPlayerCard } from './card.js';
import { shadeFor } from './tone.js';

export class MaestroPlayerBadge extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }

  static getStubConfig(hass) { return MaestroPlayerCard.getStubConfig(hass); }
  static getConfigForm() {
    const L = { entity: 'Music Assistant player', power_entity: 'Receiver power (optional)', show_next: '"Next" button', show_artist: 'Artist line', show_seek: 'Progress line', theme: 'Color palette', artwork: 'Artwork background', popup: 'Player on tap: sections under the player', popup_dsp: 'DSP', popup_library: 'Library', popup_queue: 'Queue' };
    const TL = THEME_LABELS;
    return {
      schema: [
        { name: 'entity', required: true, selector: { entity: { filter: [{ integration: 'music_assistant', domain: 'media_player' }] } } },
        { name: 'power_entity', selector: { entity: { filter: [{ domain: ['media_player', 'switch', 'input_boolean', 'light'] }] } } },
        { type: 'grid', name: 'opts', flatten: true, schema: [
          { name: 'show_next', default: true, selector: { boolean: {} } },
          { name: 'show_artist', default: true, selector: { boolean: {} } },
          { name: 'show_seek', default: true, selector: { boolean: {} } },
          { name: 'artwork', default: true, selector: { boolean: {} } },
        ] },
        { name: 'theme', default: DEFAULT_THEME, selector: { select: { mode: 'dropdown', options: THEME_NAMES.map((v) => ({ value: v, label: TL[v] })) } } },
        { type: 'expandable', name: 'popup', flatten: true, icon: 'mdi:view-agenda-outline', schema: [
          { name: 'popup_dsp', default: true, selector: { boolean: {} } },
          { name: 'popup_library', default: true, selector: { boolean: {} } },
          { name: 'popup_queue', default: true, selector: { boolean: {} } },
        ] },
      ],
      computeLabel: (s) => L[s.name],
    };
  }

  setConfig(config) {
    if (!config?.entity) throw new Error('Please define "entity"');
    this._raw = config;
    if (this._settingsDone) this._configure();
  }

  _configure() {
    this._config = { show_next: true, show_artist: true, show_seek: true, icons: {}, ...withSettings(this._raw, this._settings, 'player') };
    this._build();
    if (this._hass) this._update();
  }

  set hass(h) {
    const prev = this._hass;
    this._hass = h;
    if (!this._settingsReq) {
      const done = (st) => {
        if (this._settingsDone) return;
        this._settingsDone = true;
        if (st) this._settings = st;
        if (this._raw) this._configure();
      };
      this._settingsReq = loadSettings(h, this).then(done);
      setTimeout(() => done(null), 1500);
    }
    if (this._popup) this._popup.card.hass = h;
    if (!this._els) return;
    const c = this._config;
    const lead = (h.states[c.entity]?.attributes.group_members || [])[0];
    if (prev && prev.states[c.entity] === h.states[c.entity] && (!lead || prev.states[lead] === h.states[lead])
      && (!c.power_entity || prev.states[c.power_entity] === h.states[c.power_entity])) return;
    this._update();
  }

  _settingsChanged(st) {
    const same = JSON.stringify(withSettings(this._raw, st, 'player')) === JSON.stringify(withSettings(this._raw, this._settings, 'player'));
    this._settings = st;
    if (!same && this._settingsDone && this._raw) this._configure();
  }

  _openPopup() {
    const c = this._config;
    const look = {};
    for (const k of ['theme', 'artwork']) if (c[k] !== undefined) look[k] = c[k];
    openPopup(this, TAG, { entity: c.entity, icons: c.icons || {}, ...look,
      dsp_inline: c.popup_dsp !== false, library_inline: c.popup_library !== false, queue_inline: c.popup_queue !== false, ...(c.power_entity ? { power_entity: c.power_entity } : {}) });
  }

  connectedCallback() { clearInterval(this._timer); this._timer = setInterval(() => this._progress(), 1000); }
  disconnectedCallback() { clearInterval(this._timer); this._popup?.close(); }

  _icon(name, fallback) {
    const src = this._config.icons?.[name];
    return src ? `<img src="${esc(src)}" alt="">` : fallback;
  }

  _build() {
    const c = this._config;
    const th = resolveTheme(c);
    this._theme = th;
    this.shadowRoot.innerHTML = `<style>${BADGE_STYLE}</style>
      <div class="b ${th.cls}" id="b" style="${th.vars}">
        <div class="bg" id="bg"></div>
        <div class="art"><div class="img" id="img"></div></div>
        <div class="txt" id="txt"><div class="t" id="t"></div><div class="a" id="a" ${c.show_artist ? '' : 'hidden'}></div></div>
        <button class="bb" id="play"></button>
        <button class="bb" id="next" ${c.show_next ? '' : 'hidden'}>${this._icon('next', svg(P.next))}</button>
        ${c.power_entity ? `<button class="bb power" id="power">${this._icon('power', svg(P.power))}</button>` : ''}
        <div class="seek" id="seek" ${c.show_seek ? '' : 'hidden'}><div class="rail"></div><div class="fill" id="fill"></div></div>
      </div>`;
    const $ = (id) => this.shadowRoot.getElementById(id);
    this._els = { b: $('b'), bg: $('bg'), img: $('img'), seek: $('seek'), fill: $('fill'), t: $('t'), a: $('a'), play: $('play'), next: $('next'), power: $('power') };
    this._cache = {};
    this._els.next.setAttribute('aria-label', TEXT.next);
    if (this._els.power) this._els.power.setAttribute('aria-label', TEXT.power);
    const call = (svc, data = {}, id = c.entity) => this._hass.callService('media_player', svc, { entity_id: id, ...data });
    this._els.play.onclick = (e) => {
      e.stopPropagation();
      togglePlayback(this._hass, this._src || c.entity).catch((err) => this.dispatchEvent(new CustomEvent('hass-notification', { detail: { message: String(err?.message || err) }, bubbles: true, composed: true })));
    };
    this._els.next.onclick = (e) => { e.stopPropagation(); call('media_next_track', {}, this._src || c.entity); };
    const open = () => {
      if (c.popup === false) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: c.entity }, bubbles: true, composed: true }));
      else this._openPopup();
    };
    $('txt').onclick = open;
    this.shadowRoot.querySelector('.art').onclick = open;
    if (this._els.power) this._els.power.onclick = (ev) => {
      ev.stopPropagation();
      const on = this._powerOn();
      if (on) silencePlayer(this._hass, c.entity).catch(() => {});
      switchPower(this._hass, c.power_entity, !on);
      this._pending = !on; clearTimeout(this._pT);
      this._pT = setTimeout(() => { this._pending = null; this._update(); }, 20000);
      this._update();
    };

  }

  _powerOn() { return !this._config.power_entity || entityOn(this._hass, this._config.power_entity); }

  _update() {
    const st = this._hass.states[this._config.entity];
    const e = this._els;
    const t = TEXT;
    if (!st) { e.t.textContent = `${t.notFound}`; return; }
    const a = st.attributes;
    const on = this._powerOn();
    if (this._pending != null && on === this._pending) { this._pending = null; clearTimeout(this._pT); }
    e.b.classList.toggle('off', !on);
    if (e.power) { e.power.classList.toggle('on', on); e.power.classList.toggle('pending', this._pending != null); }
    const g = a.group_members || [];
    const lead = g.length > 1 && g[0] !== st.entity_id ? this._hass.states[g[0]] : null;
    const src = lead || st, m = src.attributes;
    const active = hasMedia(src);
    this._active = active;
    this._src = src.entity_id;
    e.b.classList.toggle('playing', src.state === 'playing');
    e.t.textContent = !on ? (a.friendly_name || '') : active ? (m.media_title || '') : t.nothing;
    e.a.textContent = !on ? '' : active ? (m.media_artist || m.media_album_name || '') : (a.friendly_name || '');
    e.a.hidden = !this._config.show_artist || !on;
    const playHtml = src.state === 'playing' ? this._icon('pause', svg(P.pause)) : this._icon('play', svg(P.play));
    if (this._cache.play !== playHtml) { this._cache.play = playHtml; e.play.innerHTML = playHtml; }
    e.play.setAttribute('aria-label', src.state === 'playing' ? t.pause : t.play);
    const pic = active ? (m.entity_picture_local || m.entity_picture) : null;
    const bgPic = this._theme?.art ? pic : null;
    if (pic !== this._cache.pic) {
      this._cache.pic = pic;
      const url = pic ? (pic.startsWith('/') && this._hass.hassUrl ? this._hass.hassUrl(pic) : pic) : null;
      const css = url ? `url("${url.replace(/"/g, '%22')}")` : '';
      e.img.style.backgroundImage = css; e.bg.style.backgroundImage = bgPic ? css : '';
      e.img.innerHTML = url ? '' : svg(P.note);
      this._applyShade(bgPic ? url : null);
    }
    this._progress();
  }

  _applyShade(url) {
    const th = this._theme, c = this._config, b = this._els.b;
    b.style.setProperty('--mmp-shade-top', th.top);
    if (!url || c.shade_top !== undefined || c.shade_bottom !== undefined) return;
    const pic = this._cache.pic;
    shadeFor(url, th.p.text, th.p.bg, Number(th.top) + 0.25).then((a) => {
      if (a != null && this._cache.pic === pic && this._els.b === b) b.style.setProperty('--mmp-shade-top', a - 0.25);
    });
  }

  _progress() {
    const st = this._hass?.states[this._src || this._config?.entity];
    if (!st || !this._els) return;
    const a = st.attributes;
    const dur = this._active && !/:\/\/radio\//.test(a.media_content_id || '') ? +a.media_duration || 0 : 0;
    let pos = +a.media_position || 0;
    if (st.state === 'playing' && a.media_position_updated_at) pos += (Date.now() - new Date(a.media_position_updated_at).getTime()) / 1000;
    const f = this._seekF != null ? this._seekF : dur ? clamp(pos / dur) : (this._active ? 1 : 0);
    this._els.fill.style.width = `${f * 100}%`;
    this._els.seek.classList.toggle('live', !dur);
  }
}
