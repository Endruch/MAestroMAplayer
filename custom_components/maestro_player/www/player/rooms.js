import { P, svg, clamp, esc } from '../core/maestro-core.js?v=2026.12.0';
import { hasMedia } from './const.js?v=2026.12.0-e2ce1e8b';
import { silencePlayer, switchPower } from './power.js?v=2026.12.0-e2ce1e8b';

export class RoomsMixin {
  _maCandidates(hass = this._hass) {
    const main = this._config.entity;
    if (Array.isArray(this._config.players)) return [main, ...this._config.players.filter((id) => id !== main)];
    const states = hass.states, ents = hass.entities || {};
    const keyN = Object.keys(states).length;
    const m = this._candMemo;
    if (m && m.ents === ents && m.n === keyN && m.main === main) return m.ids;
    const ids = Object.keys(states)
      .filter((id) => id.startsWith('media_player.'))
      .filter((id) => {
        const a = states[id].attributes;
        return id === main || ents[id]?.platform === 'music_assistant' || 'mass_player_type' in a || a.app_id === 'music_assistant';
      })
      .filter((id) => !ents[id]?.hidden)
      .sort((x, y) => (x === main ? -1 : y === main ? 1 : (states[x].attributes.friendly_name || x).localeCompare(states[y].attributes.friendly_name || y)));
    this._candMemo = { ents, n: keyN, main, ids };
    return ids;
  }

  _maPlayers() {
    const main = this._config.entity;
    const ids = this._maCandidates();
    if (Array.isArray(this._config.players)) return ids.filter((id) => this._state(id));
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

  async _unlink() {
    const main = this._config.entity;
    const g = this._group(main);
    try {
      if (g[0] === main) { for (const id of g.filter((x) => x !== main)) await this._call('unjoin', {}, id); }
      else await this._call('unjoin', {}, main);
    } catch (e) {
      this._notify(String(e?.message || e));
    }
  }

  async _detachMain() {
    if (!this._group(this._config.entity).length) return;
    try { await silencePlayer(this._hass, this._config.entity); } catch (e) { this._notify(String(e?.message || e)); }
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
            <span class="room-name">${esc(this._name(id))}</span>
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
      const link = row.querySelector('.link');
      link.onclick = async () => {
        if (id === main) { if (this._group(main).length) this._detachMain(); return; }
        const members = this._state(main)?.attributes.group_members || [];
        if (members.includes(id)) { this._call('unjoin', {}, id); return; }
        const pe = this._powerFor(id);
        if (pe && !this._entityOn(pe)) {
          row.classList.add('waking');
          const ok = await this._powerOnAndWait(pe);
          row.classList.remove('waking');
          if (!ok) { this._notify(`${this._name(pe)}: ${this._t.noPower}`); return; }
        }
        Promise.resolve(this._call('join', { group_members: [id] }, main)).catch(() => {});
        setTimeout(() => {
          if (!(this._state(main)?.attributes.group_members || []).includes(id)) {
            this._notify(this._t.cantGroup.replace('{a}', this._name(main)).replace('{b}', this._name(id)));
          }
        }, 3000);
      };
      row.querySelector('.mute').onclick = () => this._call('volume_mute', { is_volume_muted: !this._state(id)?.attributes.is_volume_muted }, id);
      row.querySelector('.rpower').onclick = () => {
        const pe = this._powerFor(id);
        if (!pe) return;
        const on = this._entityOn(pe);
        if (on) silencePlayer(this._hass, id).catch((e) => this._notify(String(e?.message || e)));
        switchPower(this._hass, pe, !on);
      };
      const sl = row.querySelector('.slider.vol');
      const pct = row.querySelector('.pct');
      this._drag(sl, (f) => {
        this._roomDrag[id] = true; this._setSlider(sl, f); pct.textContent = `${Math.round(f * 100)}%`;
      }, (f) => {
        this._call('volume_set', { volume_level: Math.round(f * 100) / 100 }, id);
        setTimeout(() => { delete this._roomDrag[id]; }, 1500);
      });
      const now = row.querySelector('.rnow');
      if (now) {
        now.querySelector('.rplay').onclick = () => this._call('media_play_pause', {}, id);
        now.querySelector('.rnext').onclick = () => this._call('media_next_track', {}, id);
        const seek = now.querySelector('.rseek');
        this._drag(seek, (f) => { this._roomSeek = { id, f }; this._setSlider(seek, f); }, (f) => {
          const dur = +this._state(id)?.attributes.media_duration || 0;
          if (dur) this._call('media_seek', { seek_position: Math.round(f * dur) }, id);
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
        const g = a.group_members || [];
        const ma = this._state()?.attributes || {};
        const synced = group.includes(id) || (g.length > 1 && g[0] !== id);
        const same = !!a.media_content_id && a.media_content_id === ma.media_content_id && a.media_title === ma.media_title;
        const active = hasMedia(st) && !synced && !same;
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
