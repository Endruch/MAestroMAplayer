import { P, svg, clamp, esc } from '../core/maestro-core.js';
import { TEXT } from '../player/const.js';
import { playerWS, togglePlayback } from '../player/ma.js';

const HOLD = 1500;
const ROOM_TICK = 1000;
const SLIDER = '<div class="rail"><div class="fill"></div></div><div class="knob"></div>';

const roomHtml = (card, id, main) => `
  <div class="room" data-id="${esc(id)}">
    <button class="r-link"></button>
    <button class="r-name" ${id === main ? 'disabled' : `title="${esc(TEXT.playHere)}"`}><span>${esc(card._name(id))}</span><span class="r-bars"><i></i><i></i><i></i></span></button>
    <button class="r-mute"></button>
    <div class="slider r-vol">${SLIDER}</div>
    <span class="r-pct"></span>
    <button class="r-power" hidden>${svg(P.power)}</button>
    ${id === main ? '' : `<div class="r-now" hidden>
      <button class="r-play"></button><button class="r-next">${svg(P.next)}</button>
      <div class="r-track"><div class="r-title"></div><div class="slider r-seek">${SLIDER}</div></div>
    </div>`}
  </div>`;

export const withRooms = (Base) => class extends Base {
  _paintRooms() {
    const host = this._els.roomList;
    const ids = this._config.show_multiroom ? this._maPlayers() : [this._config.entity];
    const sig = ids.map((id) => `${id}|${this._name(id)}`).join('\n');
    if (sig !== this._roomSig) {
      this._roomSig = sig;
      host.innerHTML = ids.map((id) => roomHtml(this, id, this._config.entity)).join('');
      this._roomRows = new Map([...host.children].map((row) => [row.dataset.id, this._bindRoom(row)]));
    }
    this._roomRows.forEach((refs, id) => this._syncRoom(refs, id));
    this._paintRoomSeek();
  }

  _bindRoom(row) {
    const id = row.dataset.id;
    const main = this._config.entity;
    const $ = (name) => row.querySelector(`.${name}`);
    const refs = { row, link: $('r-link'), pct: $('r-pct'), power: $('r-power'), mute: $('r-mute'), vol: $('r-vol'), now: $('r-now'), play: $('r-play'), title: $('r-title'), seek: $('r-seek') };
    const fail = (e) => this._notify(String(e?.message || e));
    const send = (type, data) => playerWS(this._hass, id, type, data).catch(fail);
    refs.link.onclick = () => this._toggleLink(id, row);
    $('r-name').onclick = () => this._selectPlayer(id);
    refs.power.onclick = () => this._toggleRoomPower(id);
    refs.mute.onclick = () => send('mute', { group: false });
    this._drag(refs.vol, (f) => {
      this._roomDrag[id] = true;
      this._setSlider(refs.vol, f);
      refs.pct.textContent = `${Math.round(f * 100)}%`;
    }, (f) => {
      send('volume', { volume_level: f });
      setTimeout(() => { delete this._roomDrag[id]; }, HOLD);
    });
    if (!refs.now) return refs;
    refs.play.onclick = () => togglePlayback(this._hass, id).catch(fail);
    $('r-next').onclick = () => send('next');
    this._label($('r-next'), TEXT.next);
    this._drag(refs.seek, (f) => { this._roomSeek = { id, f }; this._setSlider(refs.seek, f); }, (f) => {
      const dur = this._duration(this._state(id)?.attributes || {});
      if (dur) send('seek', { position: f * dur });
      setTimeout(() => { this._roomSeek = null; }, HOLD);
    });
    return refs;
  }

  _syncRoom({ row, link, pct, power, mute, vol, now, play, title }, id) {
    const st = this._state(id);
    if (!st) return;
    const a = st.attributes;
    const main = id === this._config.entity;
    const grouped = this._group(this._config.entity);
    const linked = main ? grouped.length > 0 : grouped.includes(id);
    const muted = !!a.is_volume_muted;
    link.className = `r-link ${linked ? 'linked' : main ? 'main' : 'join'}`;
    this._label(link, linked ? TEXT.unlink : TEXT.multiroom);
    row.classList.toggle('active', this._shown(st).state === 'playing');
    const switched = this._powerFor(id);
    const on = !switched || this._entityOn(switched);
    power.hidden = !switched;
    power.classList.toggle('on', on);
    if (switched) this._label(power, this._name(switched));
    row.classList.toggle('switched', !!switched);
    row.classList.toggle('poweroff', !on);
    if (mute.dataset.muted !== String(muted)) {
      mute.dataset.muted = String(muted);
      mute.innerHTML = svg(muted ? P.mute : P.volume);
      this._label(mute, muted ? TEXT.unmute : TEXT.mute);
    }
    if (now) {
      const playing = st.state === 'playing';
      now.hidden = !this._roomOwnMedia(id);
      if (play.dataset.on !== String(playing)) {
        play.dataset.on = String(playing);
        play.innerHTML = svg(playing ? P.pause : P.play);
        this._label(play, playing ? TEXT.pause : TEXT.play);
      }
      this._text(title, [a.media_title, a.media_artist].filter(Boolean).join(' — '));
    }
    if (this._roomDrag[id]) return;
    const v = clamp(+a.volume_level || 0);
    this._setSlider(vol, v);
    this._text(pct, `${Math.round(v * 100)}%`);
  }

  _paintRoomSeek() {
    this._roomsLive = false;
    this._roomRows?.forEach(({ now, seek }, id) => {
      const st = this._state(id);
      if (!st || !now || now.hidden) return;
      const dur = this._duration(st.attributes);
      seek.classList.toggle('live', !dur);
      if (st.state === 'playing' && dur) this._roomsLive = true;
      if (this._roomSeek?.id !== id) this._setSlider(seek, dur ? clamp(this._position(st) / dur) : 1);
    });
  }

  _schedule() {
    super._schedule();
    if (!this._roomsLive || this._raf != null || this._slowT || this._visible === false || !this.isConnected) return;
    this._slowT = setTimeout(() => { this._slowT = null; this._wake(); }, ROOM_TICK);
  }
};
