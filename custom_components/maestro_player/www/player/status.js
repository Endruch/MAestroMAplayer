const RETRY = 30000;

export class StatusMixin {
  _statusLive(on) {
    const entity = this._config?.entity;
    if (on && this._hass?.connection && this.isConnected && this._maAvailable()) {
      if (this._stSub && this._stSub.entity === entity) return;
      this._statusLive(false);
      const sub = { entity, off: null };
      this._stSub = sub;
      this._status = {};
      this._hass.connection.subscribeMessage((diff) => { if (this._stSub === sub) this._onStatus(diff); }, {
        type: 'maestro_player/player/status', entity_id: entity,
      }).then((off) => {
        if (this._stSub === sub) sub.off = off; else off();
      }).catch(() => {
        if (this._stSub !== sub) return;
        clearTimeout(this._stRetry);
        this._stRetry = setTimeout(() => { if (this._stSub === sub) { this._stSub = null; this._statusLive(true); } }, RETRY);
      });
      return;
    }
    const sub = this._stSub;
    this._stSub = null;
    clearTimeout(this._stRetry);
    if (sub?.off) sub.off().catch?.(() => {});
  }

  _onStatus(diff) {
    const lib = this._status?.library;
    const s = Object.assign(this._status ||= {}, diff);
    if (!this._els) return;
    if ('library' in diff && lib !== undefined && lib !== diff.library) this._libraryChanged();
    if ('queue' in diff) {
      const q = s.queue;
      this._queueLen = q?.items || 0;
      this._qPos = q?.elapsed == null ? null : { uri: q.uri, elapsed: +q.elapsed, at: q.updated ? q.updated * 1000 : Date.now() };
      this._setSourceName(q?.source);
      this._setDynamic(!!q?.dynamic);
    }
    if ('favorite' in diff) this._applyFavorite();
    if ('info' in diff) this._applyInfo();
    if ('wave' in diff) this._applyWave();
    if ('eq' in diff) this._autoChanged(s.eq);
    if ('sources' in diff) this._followSources(s.sources);
    if ('rooms' in diff) { this._update(); if (this._panel === 'rooms') this._renderRooms(); }
  }
}
