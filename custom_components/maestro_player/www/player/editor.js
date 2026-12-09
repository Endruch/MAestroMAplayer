import { THEME_NAMES, THEME_LABELS, DEFAULT_THEME, resolveTheme } from '../core/maestro-core.js';
import { TEXT, PROV, ALL_TABS, DEFAULTS, ICON_KEYS } from './const.js';

export const EDITOR_TEXT = {
  entity: 'Default player', show_power: 'Power button', power_entity: 'Entity for the power button',
  g_buttons: 'Buttons & elements', g_sections: 'Sections under the player', g_look: 'Appearance', g_sources: 'Sources', g_rooms: 'Multiroom', icons: 'Custom icons',
  show_source_name: 'Music source name',
  show_previous: '"Previous" button', show_eq: 'DSP button', show_source: 'Library button', show_queue: 'Queue button', show_multiroom: 'Multiroom button',
  sync_group_volume: 'Main volume moves the whole group',
  dsp_inline: 'DSP', library_inline: 'Library', queue_inline: 'Queue',
  h_dsp_inline: 'Shown under the player instead of behind the DSP button.',
  h_library_inline: 'Shown under the player instead of behind the library button.',
  h_queue_inline: 'A list of 5 rows under the player (and the library) instead of the Queue button in the library.',
  theme: 'Color palette', artwork: 'Artwork as background',
  blur: 'Artwork blur', overlay: 'Overlay',
  source_tabs: 'Tabs', library_limit: 'Items per tab',
  provider_tabs: 'Add all Music Assistant sources automatically',
  h_provider_tabs: 'Used while no source is picked in the Tabs list. Once you add or move a source there, the list decides.',
  h_source_tabs: 'Music Assistant sources (Pandora, local files…) can be added, moved and removed here too.',
  players: 'Players you can group with',
  h_entity: 'Tap a room name in the multiroom panel to control that room from the card. The choice is kept on this device.',
  h_power_entity: 'While it is off the player is blurred and only the power button works.',
  h_players: 'Empty = all Music Assistant players. The button hides by itself while only one player is available.',
  room_power: 'Power:',
  h_show_multiroom: 'Off: this card controls only its own player, without the multiroom panel.',
  h_icons: 'Path to an image, e.g. /local/ma-player/play.svg. Empty = built-in icon.',
};

const ROOM_POWER = 'power__';
const POWER_DOMAINS = ['media_player', 'switch', 'input_boolean', 'light'];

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

  _autoTabs() { return [...DEFAULTS.source_tabs, ...(this._sources || []).map((p) => PROV + p.instance_id)]; }

  _tabOptions() {
    const T = TEXT;
    const opts = ALL_TABS.map((v) => ({ value: v, label: T[v] || v }));
    for (const p of this._sources || []) opts.push({ value: PROV + p.instance_id, label: p.name });
    for (const v of this._config?.source_tabs || []) if (!opts.some((o) => o.value === v)) opts.push({ value: v, label: v.replace(PROV, '') });
    return opts;
  }

  get _l() { return EDITOR_TEXT; }

  _rooms() {
    const c = this._data || this._config || {};
    const ents = this._hass?.entities || {};
    const ids = c.players?.length ? c.players
      : Object.values(ents).filter((e) => e.platform === 'music_assistant' && e.entity_id.startsWith('media_player.') && !e.hidden).map((e) => e.entity_id);
    return ids.filter((id) => id !== c.entity);
  }

  _label(s) {
    if (s.name.startsWith(ROOM_POWER)) {
      const id = s.name.slice(ROOM_POWER.length);
      return `${this._l.room_power} ${this._hass?.states[id]?.attributes.friendly_name || id}`;
    }
    return this._l[s.name] || (ICON_KEYS.includes(s.name) ? s.name : undefined) || s.name;
  }

  _schema() {
    const bool = (name) => ({ name, selector: { boolean: {} } });
    const text = (name) => ({ name, selector: { text: {} } });
    return [
      { name: 'entity', required: true, selector: { entity: { filter: [{ integration: 'music_assistant', domain: 'media_player' }] } } },
      { name: 'show_power', selector: { boolean: {} } },
      ...(this._powerOnInEditor ? [{ name: 'power_entity', required: true, selector: { entity: { filter: [{ domain: POWER_DOMAINS }] } } }] : []),
      { type: 'expandable', name: 'g_buttons', flatten: true, icon: 'mdi:gesture-tap-button', schema: [
        bool('show_previous'), bool('show_eq'), bool('show_source'), bool('show_queue'), bool('show_source_name'),
      ] },
      { type: 'expandable', name: 'g_sections', flatten: true, icon: 'mdi:view-agenda-outline', schema: [
        bool('dsp_inline'), bool('library_inline'), bool('queue_inline'),
      ] },
      { type: 'expandable', name: 'g_look', flatten: true, icon: 'mdi:palette', schema: [
        { name: 'theme', selector: { select: { mode: 'dropdown', options: THEME_NAMES.map((v) => ({ value: v, label: THEME_LABELS[v] })) } } },
        { name: 'artwork', selector: { boolean: {} } },
        { name: 'blur', selector: { number: { min: 0, max: 40, step: 1, mode: 'slider', unit_of_measurement: 'px' } } },
        { name: 'overlay', selector: { number: { min: 0, max: 1, step: 0.05, mode: 'slider' } } },
      ] },
      { type: 'expandable', name: 'g_sources', flatten: true, icon: 'mdi:music-box-multiple', schema: [
        { name: 'source_tabs', selector: { select: { multiple: true, reorder: true, mode: 'list', options: this._tabOptions() } } },
        { name: 'library_limit', selector: { number: { min: 5, max: 500, step: 5, mode: 'box' } } },
        { name: 'provider_tabs', selector: { boolean: {} } },
      ] },
      { type: 'expandable', name: 'g_rooms', flatten: true, icon: 'mdi:speaker-multiple', schema: [
        bool('show_multiroom'),
        ...(this._data?.show_multiroom === false ? [] : [
          { name: 'players', selector: { entity: { multiple: true, filter: [{ integration: 'music_assistant', domain: 'media_player' }] } } },
          bool('sync_group_volume'),
          ...this._rooms().map((id) => ({ name: `${ROOM_POWER}${id}`, selector: { entity: { filter: [{ domain: POWER_DOMAINS }] } } })),
        ]),
      ] },
      { type: 'expandable', name: 'icons', icon: 'mdi:image-edit', schema: ICON_KEYS.map((k) => text(k)) },
    ];
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (s) => this._label(s);
      this._form.computeHelper = (s) => this._l[`h_${s.name}`] || (s.name === 'icons' ? this._l.h_icons : undefined);
      this._form.addEventListener('value-changed', (e) => this._changed(e.detail.value));
      this.appendChild(this._form);
    }
    const c = this._config;
    const data = { ...DEFAULTS, ...c, icons: { ...(c.icons || {}) } };
    if (!c.source_tabs && c.provider_tabs !== false) data.source_tabs = this._autoTabs();
    for (const [id, pe] of Object.entries(c.power_entities || {})) data[`${ROOM_POWER}${id}`] = pe;
    delete data.power_entities;
    data.show_power = c.show_power ?? !!c.power_entity;
    this._powerOnInEditor = data.show_power;
    const th = resolveTheme(c);
    data.theme = th.name;
    data.artwork = th.art;
    data.overlay = c.shade_top ?? c.shade?.[0] ?? c.shade_bottom ?? th.bottom;
    delete data.shade_top; delete data.shade_bottom; delete data.shade;
    this._data = data;
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = data;
  }

  _changed(value) {
    const out = { type: this._config.type };
    const order = ['entity', 'power_entity'];
    const entries = Object.entries(value).sort(([a], [b]) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    for (const [k, v] of entries) {
      if (k === 'type' || k === 'shade' || k === 'shade_top' || k === 'shade_bottom') continue;
      if (k === 'overlay') {
        const c = this._config;
        if (v === this._data?.overlay) {
          if (c.shade_top !== undefined) out.shade_top = c.shade_top;
          if (c.shade_bottom !== undefined) out.shade_bottom = c.shade_bottom;
          if (c.shade !== undefined && c.shade_top === undefined && c.shade_bottom === undefined) out.shade = c.shade;
        } else { out.shade_top = v; out.shade_bottom = v; }
        continue;
      }
      if (k.startsWith(ROOM_POWER)) { if (v) (out.power_entities ||= {})[k.slice(ROOM_POWER.length)] = v; continue; }
      if (k === 'power_entities') continue;
      if (k === 'show_power') { if (v) out.show_power = true; continue; }
      if (k === 'theme') { if (v !== DEFAULT_THEME) out.theme = v; continue; }
      if (k.startsWith('custom_')) continue;
      if (k === 'artwork') { if (v === false) out[k] = v; continue; }
      if (k === 'power_entity' && !value.show_power) continue;
      if (v === '' || v === undefined || v === null) continue;
      if (Array.isArray(v) && !v.length && k !== 'source_tabs') continue;
      if (k === 'icons') {
        const icons = Object.fromEntries(Object.entries(v).filter(([, x]) => x));
        if (Object.keys(icons).length) out.icons = icons;
        continue;
      }
      if (k === 'source_tabs' && !this._config.source_tabs && JSON.stringify(v) === JSON.stringify(this._autoTabs())) continue;
      if (k in DEFAULTS && JSON.stringify(DEFAULTS[k]) === JSON.stringify(v)) continue;
      out[k] = v;
    }
    this._config = out;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: out }, bubbles: true, composed: true }));
  }
}
