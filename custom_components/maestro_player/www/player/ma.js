import { esc } from '../core/maestro-core.js';

const WS = 'maestro_player/player/';

export const hasBackend = (hass) => !!hass?.config?.components?.includes('maestro_player');

export const playerWS = (hass, entity, type, data = {}) => hass.callWS({ type: WS + type, entity_id: entity, ...data });

export const setPower = (hass, entity, powerEntity, on) => playerWS(hass, entity, 'power', { power_entity: powerEntity, on });

export const errorText = (e) => String(e?.message || e);

export const notify = (el, message) => el.dispatchEvent(new CustomEvent('hass-notification', { detail: { message }, bubbles: true, composed: true }));

export class MaMixin {
  _maAvailable() { return hasBackend(this._hass); }

  _ws(type, data) { return playerWS(this._hass, this._config.entity, type, data); }

  _command(type, data) { return this._ws(type, data).catch((e) => this._failed(e)); }

  _notify(message) { notify(this, message); }

  _failed(e) {
    this._notify(errorText(e));
    return null;
  }

  _errorHtml(e) { return `${this._t.error}<br><small>${esc(errorText(e))}</small>`; }

  _playMedia(media, option, start) { return this._ws('play', { media, ...(option ? { option } : {}), ...(start ? { start } : {}) }); }

  _playFolder(folder, option) { return this._ws('play', { folder, ...(option ? { option } : {}) }); }
}
