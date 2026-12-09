import { hasBackend, playerWS } from './ma.js';
const OFF = ['off', 'standby', 'unavailable', 'unknown'];
const SWITCHABLE = ['media_player', 'switch', 'light', 'input_boolean', 'fan'];

export const entityOn = (hass, id) => {
  const st = hass?.states?.[id];
  return !!st && !OFF.includes(st.state);
};

export function switchPower(hass, id, on) {
  const dom = id.split('.')[0];
  return hass.callService(SWITCHABLE.includes(dom) ? dom : 'homeassistant', on ? 'turn_on' : 'turn_off', { entity_id: id });
}

export async function silencePlayer(hass, id) {
  const st = hass.states[id];
  const g = st?.attributes.group_members || [];
  if (g.length > 1 && hasBackend(hass)) { await playerWS(hass, id, 'group', { remove: [id] }); return; }
  if (st && ['playing', 'buffering'].includes(st.state)) await hass.callService('media_player', 'media_pause', { entity_id: id });
}

export function powerDown(hass, id, pe, onError = () => {}) {
  const limit = new Promise((r) => setTimeout(r, 3000));
  return Promise.race([silencePlayer(hass, id).catch(onError), limit]).then(() => switchPower(hass, pe, false));
}

export class PowerMixin {
  _placeRoomsOff() {
    const e = this._els;
    if (!e.roomsOff || !e.rooms) return;
    const base = e.card.getBoundingClientRect();
    const put = (src, dst) => {
      const r = src.getBoundingClientRect();
      if (!r.width) return;
      Object.assign(dst.style, {
        left: `${r.left - base.left - e.card.clientLeft}px`, top: `${r.top - base.top - e.card.clientTop}px`,
        width: `${r.width}px`, height: `${r.height}px`,
      });
    };
    put(e.rooms, e.roomsOff);
    if (e.pwDiv) put(e.pwDiv, e.roomsOffDiv);
  }

  _powerOn() { return !this._hasPower() || entityOn(this._hass, this._config.power_entity); }

  _updatePower() {
    const btn = this._els.power;
    if (!btn) return;
    const on = this._powerOn();
    if (this._pwPending != null && on === this._pwPending) { this._pwPending = null; clearTimeout(this._pwT); }
    btn.classList.toggle('on', on);
    btn.classList.toggle('pending', this._pwPending != null);
    btn.title = this._name(this._config.power_entity);
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', String(on));
    this._els.card.classList.toggle('off', !on);
    if (!on) requestAnimationFrame(() => this._placeRoomsOff());
    if (!on && this._panel && this._panel !== 'rooms') this._togglePanel(this._panel);
  }

  _togglePower() {
    const turnOn = !this._powerOn();
    if (turnOn) switchPower(this._hass, this._config.power_entity, true);
    else powerDown(this._hass, this._config.entity, this._config.power_entity, (e) => this._notify(String(e?.message || e)));
    this._pwPending = turnOn;
    clearTimeout(this._pwT);
    this._pwT = setTimeout(() => { this._pwPending = null; this._updatePower(); }, 20000);
    this._updatePower();
  }

  async _powerOnAndWait(pe) {
    switchPower(this._hass, pe, true);
    for (let i = 0; i < 60 && !this._entityOn(pe); i++) await new Promise((r) => setTimeout(r, 250));
    return this._entityOn(pe);
  }

  _powerFor(id) {
    if (id === this._config.entity) return this._hasPower() ? this._config.power_entity : null;
    return this._config.power_entities?.[id] || null;
  }

  _entityOn(id) { return entityOn(this._hass, id); }
}
