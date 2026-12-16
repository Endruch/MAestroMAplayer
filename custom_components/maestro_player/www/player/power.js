import { MinuteTimer, clockText } from '../core/clock.js';
import { setPower } from './ma.js';

const OFF = ['off', 'standby', 'unavailable', 'unknown'];

export const entityOn = (hass, id) => {
  const st = hass?.states?.[id];
  return !!st && !OFF.includes(st.state);
};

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

  _bindOffClock(root) {
    this._offClock?.stop();
    this._offClock = root && new MinuteTimer(() => {
      const { time, period, date } = clockText(this._hass);
      const [hour, half, day] = root.querySelectorAll('span');
      this._text(hour, time);
      this._text(half, period);
      this._text(day, date);
    });
  }

  _runOffClock() {
    if (this._offClock && this._hass && !this._powerOn()) this._offClock.start(); else this._offClock?.stop();
  }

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
    this._runOffClock();
    if (!on) requestAnimationFrame(() => this._placeRoomsOff());
    if (!on && this._panel && this._panel !== 'rooms') this._togglePanel(this._panel);
  }

  _togglePower() {
    const turnOn = !this._powerOn();
    setPower(this._hass, this._config.entity, this._config.power_entity, turnOn).catch((e) => this._notify(String(e?.message || e)));
    this._pwPending = turnOn;
    clearTimeout(this._pwT);
    this._pwT = setTimeout(() => { this._pwPending = null; this._updatePower(); }, 20000);
    this._updatePower();
  }

  _powerFor(id) {
    if (id === this._config.entity) return this._hasPower() ? this._config.power_entity : null;
    return this._config.power_entities?.[id] || null;
  }

  _entityOn(id) { return entityOn(this._hass, id); }
}
