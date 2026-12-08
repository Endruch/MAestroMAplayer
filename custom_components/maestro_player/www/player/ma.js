const WS = 'maestro_player/player/';

export const hasBackend = (hass) => !!hass?.config?.components?.includes('maestro_player');

export const playerWS = (hass, entity, type, data = {}) => hass.callWS({ type: WS + type, entity_id: entity, ...data });

export function togglePlayback(hass, entity) {
  if (hasBackend(hass)) return playerWS(hass, entity, 'resume');
  return hass.callService('media_player', 'media_play_pause', { entity_id: entity });
}

export class MaMixin {
  _maAvailable() { return hasBackend(this._hass); }

  _ws(type, data) { return playerWS(this._hass, this._config.entity, type, data); }

  async _queueIsDynamic() {
    const gen = this._gen;
    const q = await this._ws('queue/get');
    if (!this._isCurrent(gen)) return this._dynamic;
    this._queueLen = +q?.items || 0;
    this._setSourceName(q?.source);
    const upd = +q?.elapsed_time_last_updated || 0;
    this._qPos = q?.elapsed_time == null ? null : {
      uri: this._state()?.attributes.media_content_id,
      elapsed: +q.elapsed_time,
      at: upd ? upd * 1000 : Date.now(),
    };
    this._setStation(q?.station || null);
    return !!q?.is_dynamic;
  }

  _regroup(data) {
    return this._ws('group', data).catch((e) => { this._notify(String(e?.message || e)); return null; });
  }

  _playMedia(media, option) { return this._ws('play', { media, ...(option ? { option } : {}) }); }

  _playFolder(folder, option) { return this._ws('play', { folder, ...(option ? { option } : {}) }); }
}
