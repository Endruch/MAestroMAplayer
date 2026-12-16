const WS = 'maestro_player/player/';

export const hasBackend = (hass) => !!hass?.config?.components?.includes('maestro_player');

export const playerWS = (hass, entity, type, data = {}) => hass.callWS({ type: WS + type, entity_id: entity, ...data });

export const togglePlayback = (hass, entity) => playerWS(hass, entity, 'resume');

export const setPower = (hass, entity, powerEntity, on) => playerWS(hass, entity, 'power', { power_entity: powerEntity, on });

export class MaMixin {
  _maAvailable() { return hasBackend(this._hass); }

  _ws(type, data) { return playerWS(this._hass, this._config.entity, type, data); }

  _regroup(data) {
    return this._ws('group', data).catch((e) => { this._notify(String(e?.message || e)); return null; });
  }

  _playMedia(media, option, start) { return this._ws('play', { media, ...(option ? { option } : {}), ...(start ? { start } : {}) }); }

  _playFolder(folder, option) { return this._ws('play', { folder, ...(option ? { option } : {}) }); }
}
