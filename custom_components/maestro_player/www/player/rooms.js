import { P, svg, clamp, esc } from '../core/maestro-core.js';
import { hasMedia } from './const.js';
import { playerWS, setPower, togglePlayback } from './ma.js';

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

  _unlink() {
    const main = this._config.entity;
    const g = this._group(main);
    if (!g.length) return null;
    return this._regroup({ remove: g[0] === main ? g.filter((x) => x !== main) : [main] });
  }

  _detachMain() {
    if (!this._group(this._config.entity).length) return null;
    return this._regroup({ remove: [this._config.entity] });
  }

  async _toggleLink(id, row) {
    const main = this._config.entity;
    if (id === main) { this._detachMain(); return; }
    if (this._group(main).includes(id)) { this._regroup({ remove: [id] }); return; }
    const power = Object.fromEntries([main, id].map((room) => [room, this._powerFor(room)]).filter(([, entity]) => entity));
    row.classList.add('waking');
    await this._regroup({ add: [id], power });
    row.classList.remove('waking');
  }

  _toggleRoomPower(id) {
    const power = this._powerFor(id);
    if (power) setPower(this._hass, id, power, !this._entityOn(power)).catch((e) => this._notify(String(e?.message || e)));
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
    this._els.panel.querySelectorAll('.room').forEach((row) => {
      const id = row.dataset.id;
      const pick = row.querySelector('.room-name.pick');
      if (pick) {
        pick.onclick = () => this._selectPlayer(id);
        pick.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._selectPlayer(id); } };
      }
      const link = row.querySelector('.link');
      link.onclick = () => this._toggleLink(id, row);
      const fail = (e) => this._notify(String(e?.message || e));
      const ws = (type, data) => playerWS(this._hass, id, type, data).catch(fail);
      row.querySelector('.mute').onclick = () => ws('mute', { group: false });
      row.querySelector('.rpower').onclick = () => this._toggleRoomPower(id);
      const sl = row.querySelector('.slider.vol');
      const pct = row.querySelector('.pct');
      this._drag(sl, (f) => {
        this._roomDrag[id] = true; this._setSlider(sl, f); pct.textContent = `${Math.round(f * 100)}%`;
      }, (f) => {
        ws('volume', { volume_level: f });
        setTimeout(() => { delete this._roomDrag[id]; }, 1500);
      });
      const now = row.querySelector('.rnow');
      if (now) {
        now.querySelector('.rplay').onclick = () => togglePlayback(this._hass, id).catch(fail);
        now.querySelector('.rnext').onclick = () => ws('next');
        const seek = now.querySelector('.rseek');
        this._drag(seek, (f) => { this._roomSeek = { id, f }; this._setSlider(seek, f); }, (f) => {
          const dur = +this._state(id)?.attributes.media_duration || 0;
          if (dur) ws('seek', { position: f * dur });
          setTimeout(() => { this._roomSeek = null; }, 1500);
        });
      }
    });
    this._updateRooms();
  }

  _updateRooms() {
    const main = this._config.entity;
    const group = this._state()?.attributes.group_members || [];
    const mainGrouped = this._group(main).length > 0;
    this._els.panel.querySelectorAll('.room').forEach((row) => {
      const id = row.dataset.id;
      const st = this._state(id);
      if (!st) return;
      const a = st.attributes;
      row.classList.toggle('active', st.state === 'playing');
      row.title = this._hass.formatEntityState ? this._hass.formatEntityState(st) : st.state;
      const link = row.querySelector('.link');
      if (id === main) {

        const html = mainGrouped ? svg(P.link) : svg(P.star);
        if (link.dataset.v !== html) { link.dataset.v = html; link.innerHTML = html; }
        link.classList.toggle('on', mainGrouped);
        link.classList.toggle('mainmark', !mainGrouped);
      } else link.classList.toggle('on', group.includes(id));
      const mute = row.querySelector('.mute');
      const html = a.is_volume_muted ? svg(P.mute) : svg(P.volume);
      if (mute.dataset.v !== html) { mute.dataset.v = html; mute.innerHTML = html; }
      mute.classList.toggle('muted', !!a.is_volume_muted);
      const pe = this._powerFor(id);
      const pb = row.querySelector('.rpower');
      pb.hidden = !pe;
      const pOn = pe ? this._entityOn(pe) : true;
      pb.classList.toggle('on', pOn);
      pb.title = pe ? this._name(pe) : '';
      row.classList.toggle('poweroff', !pOn);
      if (!this._roomDrag[id]) {
        const v = clamp(+a.volume_level || 0);
        this._setSlider(row.querySelector('.slider.vol'), v);
        row.querySelector('.pct').textContent = `${Math.round(v * 100)}%`;
      }
      const now = row.querySelector('.rnow');
      if (now) {
        const active = this._roomOwnMedia(id);
        now.hidden = !active;
        if (active) {
          const play = st.state === 'playing' ? svg(P.pause) : svg(P.play);
          const pb = now.querySelector('.rplay');
          if (pb.dataset.v !== play) { pb.dataset.v = play; pb.innerHTML = play; }
          now.querySelector('.rt').textContent = [a.media_title, a.media_artist].filter(Boolean).join(' — ');
        }
      }
    });
    this._roomsProgress();
  }

  _roomsProgress() {
    this._els.panel.querySelectorAll('.room .rnow:not([hidden])').forEach((now) => {
      const id = now.parentElement.dataset.id;
      const st = this._state(id);
      if (!st) return;
      const seek = now.querySelector('.rseek');
      const dur = this._duration(st.attributes);
      seek.classList.toggle('live', !dur);
      if (this._roomSeek?.id === id) return;
      this._setSlider(seek, dur ? clamp(this._position(st) / dur) : 1);
    });
  }
}
