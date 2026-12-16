import { MaestroPlayerEditor, EDITOR_TEXT, MA_FILTER, bool, group } from '../player/editor.js';
import { TEXT, DEFAULTS, SKINS, ORIENTATIONS, MODES, WEATHER_ITEMS, readConfig } from './const.js';
import { showcase } from './showcase.js';
import { viewsOf, changeViews } from './views.js';

const FIELDS = ['entity', 'weather', ...Object.keys(DEFAULTS)];
const FLAT = ['power', 'show_power', 'power_entity', 'library', 'multiroom', 'source_tabs', 'provider_tabs', 'library_limit', 'show_multiroom', 'players', 'sync_group_volume', 'power_entities'];

const select = (name, values) => ({
  name, required: true, selector: { select: { mode: 'dropdown', options: values.map((value) => ({ value, label: TEXT[value] })) } },
});

const list = (name, values, locked) => ({
  name, selector: { select: { multiple: true, mode: 'list', options: values.map((value) => ({ value, label: TEXT[value], disabled: value === locked })) } },
});

const slot = (name, d) => list(name, viewsOf(d), d[name].length === 1 ? d[name][0] : null);

const SAVER = [
  { name: 'screensaver_timeout', selector: { number: { min: 0, max: 60, step: 1, mode: 'box', unit_of_measurement: TEXT.minutes } } },
  bool('screensaver_date'),
  { name: 'weather', selector: { entity: { filter: [{ domain: 'weather' }] } } },
  list('weather_show', WEATHER_ITEMS),
];

const SAVER_FIELDS = ['screensaver', ...SAVER.map(({ name }) => name)];

const onExpand = (e) => {
  const name = e.composedPath().find((el) => el.schema?.type === 'expandable')?.schema.name;
  if (name === 'saver') showcase.set(e.detail.expanded); else if (name && e.detail.expanded) showcase.set(false);
};

export class MaestroKioskEditor extends MaestroPlayerEditor {
  connectedCallback() { this.addEventListener('expanded-changed', onExpand); }

  disconnectedCallback() { showcase.set(false); }

  _label(s) { return TEXT[s.name] || super._label(s); }

  _helper(s) { return (s.name === 'info' && EDITOR_TEXT.h_player_info) || TEXT[`h_${s.name}`] || super._helper(s); }

  _schema(d) {
    return [
      { name: 'entity', required: true, selector: { entity: { filter: MA_FILTER } } },
      select('skin', SKINS),
      select('orientation', ORIENTATIONS),
      select('mode', MODES),
      group('sections', 'mdi:view-dashboard-outline', [bool('info'), slot('right_top', d), slot('right_bottom', d), ...(d.info ? [slot('left', d)] : [])]),
      group('power', 'mdi:power', this._powerFields(d)),
      group('library', 'mdi:music-box-multiple', this._libraryFields(d)),
      group('multiroom', 'mdi:speaker-multiple', this._multiroomFields(d)),
      group('saver', 'mdi:clock-outline', [bool('screensaver'), ...(d.screensaver ? SAVER : [])]),
    ];
  }

  _toData(c) {
    const kiosk = readConfig(c);
    const data = super._toData(c);
    for (const key of Object.keys(DEFAULTS)) data[key] = kiosk[key];
    data.left = [kiosk.left];
    data.weather = kiosk.weather;
    return data;
  }

  _changed(data) {
    const field = FIELDS.find((key) => JSON.stringify(data[key]) !== JSON.stringify(this._data[key]));
    if (field) showcase.set(SAVER_FIELDS.includes(field));
    const { right_top, right_bottom } = this._config;
    const before = readConfig(this._config);
    const left = data.left.find((name) => name !== before.left) || before.left;
    const v = { ...data, left, ...(changeViews(before, data) || { right_top, right_bottom }) };
    const out = { ...this._config };
    for (const key of FLAT) delete out[key];
    for (const key of FIELDS) {
      if (v[key] === undefined || v[key] === '') delete out[key]; else out[key] = v[key];
    }
    const power = this._powerConfig(v);
    const library = this._libraryConfig(v);
    const multiroom = this._multiroomConfig(v);
    if (power) out.power = power;
    if (Object.keys(library).length) out.library = library;
    if (Object.keys(multiroom).length) out.multiroom = multiroom;
    this._save(out);
  }
}
