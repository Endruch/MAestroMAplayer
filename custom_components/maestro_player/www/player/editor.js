import { THEME_NAMES, THEME_LABELS, DEFAULT_THEME } from '../core/maestro-core.js';
import { TEXT, PROV, ALL_TABS, DEFAULT_TABS, PLAYER_ITEMS, MODES, readConfig } from './const.js';

export const EDITOR_TEXT = {
  entity: 'Default player',
  h_entity: 'Rooms picked in the multiroom panel replace it on this device only.',
  g_player: 'Player', g_power: 'Power', g_dsp: 'DSP', g_library: 'Library', g_queue: 'Playlist', g_multiroom: 'Multiroom', g_appearance: 'Appearance',
  player_volume: 'Volume slider', h_player_volume: 'Main volume in the top row.',
  player_mute: 'Mute button', h_player_mute: 'Speaker icon next to the volume slider.',
  player_info: 'Track info button', h_player_info: 'Lyrics and artist, album and track descriptions. For best results enable metadata providers in Music Assistant (Settings → Providers → Metadata), e.g. LRCLIB or Genius for lyrics, Wikipedia, MusicBrainz and TheAudioDB for descriptions.',
  player_source_name: 'Music source name', h_player_source_name: 'Badge with the provider of the current track.',
  player_artist: 'Artist line', h_player_artist: 'Second line under the track title.',
  player_seek: 'Seek bar', h_player_seek: 'Progress bar with the spectrum and time.',
  player_spectrum: 'Spectrum', h_player_spectrum: 'Waveform in place of the plain progress bar.',
  player_time: 'Time', h_player_time: 'Elapsed time and track length under the seek bar.',
  player_previous: '"Previous" button', h_player_previous: 'Jump to the previous track.',
  player_next: '"Next" button', h_player_next: 'Jump to the next track.',
  player_shuffle: 'Shuffle button', h_player_shuffle: 'Toggle random order of the playlist.',
  player_repeat: 'Repeat button', h_player_repeat: 'Cycle off, repeat all and repeat one.',
  player_favorite: 'Favorite button', h_player_favorite: 'Heart that adds the track to Music Assistant favorites.',
  power_enabled: 'Power button', h_power_enabled: 'While the device is off the player is blurred and only the power button works.',
  power_entity: 'Power entity', h_power_entity: 'Select a device to show the power button: amplifier, receiver or smart plug of this player.',
  dsp_mode: 'Show as', h_dsp_mode: 'Button: opens over the player. Section: always under the player.',
  library_mode: 'Show as', h_library_mode: 'Button: opens over the player. Section: always under the player.',
  queue_mode: 'Show as', h_queue_mode: 'In library: a Playlist button inside the library. Section: a list under the player.',
  collapsible: 'Collapsible', h_collapsible: 'Off: the section is always open and has no collapse arrow.',
  library_tabs: 'Tabs', h_library_tabs: 'Music Assistant sources (Pandora, local files…) can be added, moved and removed here too. While the list is untouched, new sources are added automatically.',
  library_limit: 'Items per tab', h_library_limit: 'How many items each tab loads.',
  multiroom_enabled: 'Multiroom', h_multiroom_enabled: 'Off: this card controls only its own player, without the multiroom panel.',
  multiroom_players: 'Players you can group with', h_multiroom_players: 'Empty = all Music Assistant players. The button hides by itself while only one player is available.',
  multiroom_sync_volume: 'Main volume moves the whole group', h_multiroom_sync_volume: 'Off: the main slider changes only this player, the others keep their level.',
  room_power: 'Power:', h_room_power: 'Switched together with this room in the multiroom panel.',
  appearance_theme: 'Color palette',
  appearance_artwork: 'Artwork as background', h_appearance_artwork: 'Off: plain palette background.',
  appearance_blur: 'Artwork blur', h_appearance_blur: 'From a sharp picture on the left to a soft color wash on the right.',
  appearance_overlay_auto: 'Automatic overlay', h_appearance_overlay_auto: 'Darkens or lightens the artwork just enough to keep the text readable. Off: fixed value below.',
  appearance_overlay: 'Overlay', h_appearance_overlay: 'From a clear picture on the left to a solid palette color on the right.',
  m_hidden: 'Hidden', m_button: 'Button', m_section: 'Section', m_library: 'In library',
};

const ROOM_POWER = 'power__';
const POWER_SELECTOR = { entity: { filter: [{ domain: ['media_player', 'switch', 'input_boolean', 'light', 'fan'] }] } };
export const MA_FILTER = [{ integration: 'music_assistant', domain: 'media_player' }];
export const bool = (name) => ({ name, selector: { boolean: {} } });
export const group = (name, icon, schema) => ({ type: 'expandable', name, flatten: true, icon, schema });
const PANELS = ['dsp', 'library', 'queue'];
const DEFAULT_MODE = { dsp: 'button', library: 'button', queue: 'library' };

export class MaestroPlayerEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._render(); this._loadSources(); }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first || !this._form) { this._render(); this._loadSources(); } else this._form.hass = hass;
  }

  async _loadSources() {
    const entity = this._config?.entity;
    if (!this._hass || !entity || this._srcFor === entity) return;
    this._srcFor = entity;
    if (!this._hass.config?.components?.includes('maestro_player')) return;
    try {
      const list = await this._hass.callWS({ type: 'maestro_player/player/providers', entity_id: entity });
      if (this._srcFor !== entity) return;
      this._sources = list || [];
      this._render();
    } catch (_) { }
  }

  _autoTabs() { return [...DEFAULT_TABS, ...(this._sources || []).map((p) => PROV + p.instance_id)]; }

  _tabOptions(tabs) {
    const opts = ALL_TABS.map((v) => ({ value: v, label: TEXT[v] || v }));
    for (const p of this._sources || []) opts.push({ value: PROV + p.instance_id, label: p.name });
    for (const v of tabs || []) if (!opts.some((o) => o.value === v)) opts.push({ value: v, label: v.replace(PROV, '') });
    return opts;
  }

  _rooms(d) {
    const ents = this._hass?.entities || {};
    const ids = d.multiroom_players?.length ? d.multiroom_players
      : Object.values(ents).filter((e) => e.platform === 'music_assistant' && e.entity_id.startsWith('media_player.') && !e.hidden).map((e) => e.entity_id);
    return ids.filter((id) => id !== d.entity);
  }

  _label(s) {
    const L = EDITOR_TEXT;
    if (s.name.startsWith(ROOM_POWER)) {
      const id = s.name.slice(ROOM_POWER.length);
      return `${L.room_power} ${this._hass?.states[id]?.attributes.friendly_name || id}`;
    }
    if (s.name.endsWith('_collapsible')) return L.collapsible;
    return L[s.name] || L[`g_${s.name}`] || s.name;
  }

  _helper(s) {
    const L = EDITOR_TEXT;
    if (s.name.startsWith(ROOM_POWER)) return L.h_room_power;
    if (s.name.endsWith('_collapsible')) return L.h_collapsible;
    return L[`h_${s.name}`];
  }

  _powerFields(d) {
    return [
      bool('power_enabled'),
      ...(d.power_enabled ? [{ name: 'power_entity', required: true, selector: POWER_SELECTOR }] : []),
    ];
  }

  _libraryFields(d) {
    return [
      { name: 'library_tabs', selector: { select: { multiple: true, reorder: true, mode: 'list', options: this._tabOptions(d.library_tabs) } } },
      { name: 'library_limit', selector: { number: { min: 5, max: 500, step: 5, mode: 'box' } } },
    ];
  }

  _multiroomFields(d) {
    return [
      bool('multiroom_enabled'),
      ...(d.multiroom_enabled ? [
        { name: 'multiroom_players', selector: { entity: { multiple: true, filter: MA_FILTER } } },
        bool('multiroom_sync_volume'),
        ...this._rooms(d).map((id) => ({ name: `${ROOM_POWER}${id}`, selector: POWER_SELECTOR })),
      ] : []),
    ];
  }

  _schema(d) {
    const L = EDITOR_TEXT;
    const mode = (cat) => ({ name: `${cat}_mode`, selector: { select: { mode: 'box', options: MODES[cat].map((v) => ({ value: v, label: L[`m_${v}`] })) } } });
    const fold = (cat) => (d[`${cat}_mode`] === 'section' ? [bool(`${cat}_collapsible`)] : []);
    return [
      { name: 'entity', required: true, selector: { entity: { filter: MA_FILTER } } },
      group('player', 'mdi:play-circle-outline', PLAYER_ITEMS.filter((k) => k !== 'spectrum' && k !== 'time' || d.player_seek).map((k) => bool(`player_${k}`))),
      group('power', 'mdi:power', this._powerFields(d)),
      group('dsp', 'mdi:equalizer', [mode('dsp'), ...fold('dsp')]),
      group('library', 'mdi:music-box-multiple', [
        mode('library'), ...fold('library'),
        ...(d.library_mode === 'hidden' ? [] : this._libraryFields(d)),
      ]),
      group('queue', 'mdi:playlist-music', [mode('queue'), ...fold('queue')]),
      group('multiroom', 'mdi:speaker-multiple', this._multiroomFields(d)),
      group('appearance', 'mdi:palette', [
        { name: 'appearance_theme', selector: { select: { mode: 'dropdown', options: THEME_NAMES.map((v) => ({ value: v, label: THEME_LABELS[v] })) } } },
        bool('appearance_artwork'),
        ...(d.appearance_artwork ? [
          { name: 'appearance_blur', selector: { number: { min: 0, max: 100, step: 1, mode: 'slider' } } },
          bool('appearance_overlay_auto'),
          ...(d.appearance_overlay_auto ? [] : [{ name: 'appearance_overlay', selector: { number: { min: 0, max: 1, step: 0.05, mode: 'slider' } } }]),
        ] : []),
      ]),
    ];
  }

  _toData(c) {
    const r = readConfig(c);
    const d = { entity: r.entity };
    for (const k of PLAYER_ITEMS) d[`player_${k}`] = r.player[k];
    d.power_enabled = r.power.enabled || (!!c.power && !r.power.entity && c.power.enabled !== false);
    d.power_entity = r.power.entity;
    for (const cat of PANELS) { d[`${cat}_mode`] = r[cat].mode; d[`${cat}_collapsible`] = r[cat].collapsible; }
    this._explicitTabs = !!r.library.tabs;
    d.library_tabs = r.library.tabs || (r.library.auto_sources ? this._autoTabs() : DEFAULT_TABS);
    d.library_limit = r.library.limit;
    d.multiroom_enabled = r.multiroom.enabled;
    d.multiroom_players = r.multiroom.players;
    d.multiroom_sync_volume = r.multiroom.sync_volume;
    for (const [id, pe] of Object.entries(r.multiroom.power)) d[`${ROOM_POWER}${id}`] = pe;
    const s = r.appearance;
    const shade = s.shade.find((x) => x !== undefined);
    d.appearance_theme = THEME_NAMES.includes(s.theme) ? s.theme : DEFAULT_THEME;
    d.appearance_artwork = s.artwork;
    d.appearance_blur = s.blur;
    d.appearance_overlay_auto = shade === undefined;
    d.appearance_overlay = shade ?? 0.5;
    return d;
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (s) => this._label(s);
      this._form.computeHelper = (s) => this._helper(s);
      this._form.addEventListener('value-changed', (e) => this._changed(e.detail.value));
      this._form.addEventListener('expanded-changed', () => this._plainSliders());
      this.appendChild(this._form);
    }
    const d = this._toData(this._config);
    this._data = d;
    this._form.hass = this._hass;
    this._form.schema = this._schema(d);
    this._form.data = d;
    this._plainSliders();
  }

  _plainSliders() {
    cancelAnimationFrame(this._sliderRaf);
    this._sliderRaf = requestAnimationFrame(() => requestAnimationFrame(() => {
      const walk = (root) => {
        for (const el of root.querySelectorAll('*')) {
          if (!el.shadowRoot) continue;
          if (el.localName === 'ha-selector-number') {
            if (!el.shadowRoot.getElementById('mmp-plain')) {
              const st = document.createElement('style');
              st.id = 'mmp-plain';
              st.textContent = 'ha-textfield:not(.single),ha-input:not(.single){display:none}.input:has(ha-slider){min-height:48px}ha-slider{margin-inline-end:0}';
              el.shadowRoot.appendChild(st);
            }
          } else walk(el.shadowRoot);
        }
      };
      if (this._form?.shadowRoot) walk(this._form.shadowRoot);
    }));
  }

  _powerConfig(v) {
    if (!v.power_enabled) return null;
    return v.power_entity ? { entity: v.power_entity } : { enabled: true };
  }

  _libraryConfig(v) {
    const out = {};
    const tabs = v.library_tabs || [];
    if (this._explicitTabs || JSON.stringify(tabs) !== JSON.stringify(this._data.library_tabs)) out.tabs = tabs;
    if (Number(v.library_limit) && Number(v.library_limit) !== 50) out.limit = Number(v.library_limit);
    return out;
  }

  _multiroomConfig(v) {
    if (v.multiroom_enabled === false) return { enabled: false };
    const out = {};
    if (v.multiroom_players?.length) out.players = v.multiroom_players;
    if (v.multiroom_sync_volume === false) out.sync_volume = false;
    const power = {};
    for (const [k, x] of Object.entries(v)) if (k.startsWith(ROOM_POWER) && x) power[k.slice(ROOM_POWER.length)] = x;
    if (Object.keys(power).length) out.power = power;
    return out;
  }

  _save(config) {
    this._config = config;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
  }

  _changed(v) {
    const out = { type: this._config.type, entity: v.entity };
    const player = Object.fromEntries(PLAYER_ITEMS.filter((k) => v[`player_${k}`] === false).map((k) => [k, false]));
    if (Object.keys(player).length) out.player = player;
    const power = this._powerConfig(v);
    if (power) out.power = power;
    for (const cat of PANELS) {
      const o = {};
      if (v[`${cat}_mode`] !== DEFAULT_MODE[cat]) o.mode = v[`${cat}_mode`];
      if (v[`${cat}_mode`] === 'section' && v[`${cat}_collapsible`] === false) o.collapsible = false;
      if (cat === 'library') Object.assign(o, this._libraryConfig(v));
      if (Object.keys(o).length) out[cat] = o;
    }
    const multiroom = this._multiroomConfig(v);
    if (Object.keys(multiroom).length) out.multiroom = multiroom;
    const a = {};
    if (v.appearance_theme && v.appearance_theme !== DEFAULT_THEME) a.theme = v.appearance_theme;
    if (v.appearance_artwork === false) a.artwork = false;
    if (v.appearance_blur !== undefined && Number(v.appearance_blur) !== 30) a.blur = Number(v.appearance_blur);
    if (v.appearance_overlay_auto === false) a.overlay = Number(v.appearance_overlay ?? 0.5);
    if (Object.keys(a).length) out.appearance = a;
    this._save(out);
  }
}
