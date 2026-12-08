const WS = 'maestro_player/player/';

export const hasBackend = (hass) => !!hass?.config?.components?.includes('maestro_player');

export const playerWS = (hass, entity, type, data = {}) => hass.callWS({ type: WS + type, entity_id: entity, ...data });

export async function resumeOrRestart(hass, entity) {
  const was = hass.states[entity]?.state;
  try {
    await hass.callWS({ type: 'call_service', domain: 'media_player', service: 'media_play_pause', service_data: { entity_id: entity } });
  } catch (err) {
    if (was === 'playing' || !hasBackend(hass)) throw err;
    const q = await playerWS(hass, entity, 'queue/get').catch(() => null);
    if (!q?.station) throw err;
    await playerWS(hass, entity, 'play', { media: q.station });
  }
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

  _playMedia(media, option) { return this._ws('play', { media, ...(option ? { option } : {}) }); }
}
