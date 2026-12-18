import { P, svg, clamp, esc } from '../core/maestro-core.js';
import { HOLD, hasMedia } from './const.js';
import { playerWS, setPower } from './ma.js';

export class RoomsMixin {
  _maCandidates() {
    const main = this._config.entity;
    const list = this._config.players;
    if (Array.isArray(list) && list.length) return [main, ...new Set([this._raw.entity, ...list])].filter((id, i) => i === 0 || id !== main);
    const rooms = this._status?.rooms;
    return rooms?.[0] === main ? rooms : [main];
  }

  _maPlayers() {
    const main = this._config.entity;
    const ids = this._maCandidates();
    if (Array.isArray(this._config.players) && this._config.players.length) return ids.filter((id) => this._state(id));
    return ids.filter((id) => this._state(id) && (id === main || !['unavailable', 'unknown'].includes(this._state(id).state)));
  }

  _group(id) {
    const g = this._state(id)?.attributes.group_members || [];
    return g.length > 1 ? g : [];
  }

  _othersPlaying(players = this._maPlayers()) {
    if (!this._hass) return false;
    const main = this._config.entity;
    return players.some((id) => id !== main && this._state(id)?.state === 'playing');
  }

  async _toggleLink(id, row) {
    const power = Object.fromEntries([this._config.entity, id].map((room) => [room, this._powerFor(room)]).filter(([, entity]) => entity));
    row.classList.add('waking');
    await this._command('group', { room: id, power });
    row.classList.remove('waking');
  }

  _toggleRoomPower(id) {
    const power = this._powerFor(id);
    if (power) setPower(this._hass, id, power, !this._entityOn(power)).catch((e) => this._failed(e));
  }

  _roomOwnMedia(id) {
    const st = this._state(id);
    const a = st?.attributes || {};
    const main = this._state()?.attributes || {};
    const group = a.group_members || [];
    const synced = (main.group_members || []).includes(id) || (group.length > 1 && group[0] !== id);
    const same = !!a.media_content_id && a.media_content_id === main.media_content_id && a.media_title === main.media_title;
    return hasMedia(st) && !synced && !same;
  }

  _renderRooms() {
    const t = this._t;
    const ids = this._maPlayers();
    const main = this._config.entity;
    this._els.panel.innerHTML = `
      <div class="col"><div class="list rooms">${ids.length ? ids.map((id) => `
        <div class="room" data-id="${esc(id)}">
          <div class="rline">
            ${id === main ? `<button class="btn xs link main">${svg(P.star)}</button>` : `<button class="btn xs link">${svg(P.link)}</button>`}
            <span class="room-name${id === main ? '' : ' pick'}" ${id === main ? '' : `role="button" tabindex="0" title="${esc(t.playHere)}"`}>${esc(this._name(id))}</span>
            <button class="btn xs mute"></button>
            <div class="slider vol"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
            <span class="pct"></span>
            <button class="btn xs rpower" hidden>${svg(P.power)}</button>
          </div>
          ${id === main ? '' : `<div class="rnow" hidden>
            <button class="btn rplay"></button>
            <button class="btn rnext">${svg(P.next)}</button>
            <div class="rtrack"><div class="rt"></div><div class="slider rseek"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div></div>
          </div>`}
        </div>`).join('') : `<div class="msg">${t.noPlayers}</div>`}</div></div>`;
    this._bindClose();
    this._roomRows = new Map();
    this._els.panel.querySelectorAll('.room').forEach((row) => {
      const id = row.dataset.id;
      const pick = row.querySelector('.room-name.pick');
      if (pick) {
        pick.onclick = () => this._selectPlayer(id);
        pick.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._selectPlayer(id); } };
      }
      const $ = (name) => row.querySelector(`.${name}`);
      this._roomRows.set(id, this._bindRoomControls(id, {
        row, link: $('link'), mute: $('mute'), vol: $('slider.vol'), pct: $('pct'), power: $('rpower'),
        now: $('rnow'), play: $('rplay'), next: $('rnext'), title: $('rt'), seek: $('rseek'),
      }));
    });
    this._updateRooms();
  }

  _bindRoomControls(id, refs) {
    const { row, link, mute, vol, power, play, next, seek } = refs;
    const ws = (type, data) => playerWS(this._hass, id, type, data).catch((e) => this._failed(e));
    let volT, seekT;
    link.onclick = () => this._toggleLink(id, row);
    power.onclick = () => this._toggleRoomPower(id);
    mute.onclick = () => ws('mute', { group: false });
    this._drag(vol, (f) => {
      clearTimeout(volT);
      this._roomDrag[id] = true;
      this._setRoomVolume(refs, f);
    }, (f) => {
      ws('volume', { volume_level: f });
      volT = setTimeout(() => { delete this._roomDrag[id]; }, HOLD);
    });
    if (!seek) return refs;
    play.onclick = () => ws('resume');
    next.onclick = () => ws('next');
    this._drag(seek, (f) => {
      clearTimeout(seekT);
      this._roomSeek = { id, f };
      this._setSlider(seek, f);
    }, (f) => {
      const dur = this._duration(this._state(id)?.attributes || {});
      if (dur) ws('seek', { position: f * dur });
      seekT = setTimeout(() => { this._roomSeek = null; }, HOLD);
    });
    return refs;
  }

  _setRoomVolume({ vol, pct }, f) {
    this._setSlider(vol, f);
    this._text(pct, `${Math.round(f * 100)}%`);
  }

  _syncRoomVolume(id, refs) {
    if (!this._roomDrag[id]) this._setRoomVolume(refs, clamp(+this._state(id).attributes.volume_level || 0));
  }

  _syncRoomSeeks() {
    let live = false;
    this._roomRows?.forEach(({ now, seek }, id) => {
      const st = this._state(id);
      if (!st || !now || now.hidden) return;
      const dur = this._duration(st.attributes);
      seek.classList.toggle('live', !dur);
      if (dur && st.state === 'playing') live = true;
      if (this._roomSeek?.id !== id) this._setSlider(seek, dur ? clamp(this._position(st) / dur) : 1);
    });
    return live;
  }

  _roomTitle(a) { return [a.media_title, a.media_artist].filter(Boolean).join(' — '); }

  _updateRooms() {
    const main = this._config.entity;
    const group = this._group(main);
    const icon = (el, path) => { if (el.dataset.v !== path) { el.dataset.v = path; el.innerHTML = svg(path); } };
    this._roomRows.forEach((refs, id) => {
      const st = this._state(id);
      if (!st) return;
      const { row, link, mute, power, now, play, title } = refs;
      const a = st.attributes;
      const linked = group.includes(id);
      row.classList.toggle('active', st.state === 'playing');
      row.title = this._hass.formatEntityState ? this._hass.formatEntityState(st) : st.state;
      link.classList.toggle('on', linked);
      if (id === main) {
        icon(link, linked ? P.link : P.star);
        link.classList.toggle('mainmark', !linked);
      }
      icon(mute, a.is_volume_muted ? P.mute : P.volume);
      mute.classList.toggle('muted', !!a.is_volume_muted);
      const switched = this._powerFor(id);
      const on = !switched || this._entityOn(switched);
      power.hidden = !switched;
      power.classList.toggle('on', on);
      power.title = switched ? this._name(switched) : '';
      row.classList.toggle('poweroff', !on);
      this._syncRoomVolume(id, refs);
      if (!now) return;
      now.hidden = !this._roomOwnMedia(id);
      if (now.hidden) return;
      icon(play, st.state === 'playing' ? P.pause : P.play);
      this._text(title, this._roomTitle(a));
    });
    this._syncRoomSeeks();
  }
}
