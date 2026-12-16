import { TEXT, SKINS, ORIENTATIONS, MODES, readConfig } from './const.js';

const select = (name, values) => ({
  name, required: true, selector: { select: { mode: 'dropdown', options: values.map((value) => ({ value, label: TEXT[value] })) } },
});

const SCHEMA = [
  { name: 'entity', required: true, selector: { entity: { filter: [{ integration: 'music_assistant', domain: 'media_player' }] } } },
  { name: 'power_entity', selector: { entity: { filter: [{ domain: ['media_player', 'switch', 'input_boolean', 'light', 'fan'] }] } } },
  { name: 'weather', selector: { entity: { filter: [{ domain: 'weather' }] } } },
  select('skin', SKINS),
  select('orientation', ORIENTATIONS),
  select('mode', MODES),
  { name: 'screensaver_timeout', selector: { number: { min: 0, max: 60, step: 1, mode: 'box', unit_of_measurement: TEXT.minutes } } },
];

export class MaestroKioskEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._render(); }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    else this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (s) => TEXT[s.name];
      this._form.schema = SCHEMA;
      this._form.addEventListener('value-changed', (e) => this._changed(e));
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = readConfig(this._config);
  }

  _changed(e) {
    e.stopPropagation();
    this._config = { ...this._config, ...e.detail.value };
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
  }
}
