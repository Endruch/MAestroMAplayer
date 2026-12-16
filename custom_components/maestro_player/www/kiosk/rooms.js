import { P, svg, clamp, esc } from '../core/maestro-core.js';
import { TEXT } from '../player/const.js';
import { playerWS } from '../player/ma.js';

const HOLD = 1500;

const roomHtml = (card, id, main) => `
  <div class="room" data-id="${esc(id)}">
    <button class="r-link"></button>
    <button class="r-name" ${id === main ? 'disabled' : `title="${esc(TEXT.playHere)}"`}><span>${esc(card._name(id))}</span><span class="r-bars"><i></i><i></i><i></i></span></button>
    <span class="r-pct"></span>
    <button class="r-mute"></button>
    <div class="slider r-vol"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
  </div>`;

export class KioskRoomsMixin {
  _paintRooms() {
    const host = this._els.roomList;
    const ids = this._config.show_multiroom ? this._maPlayers() : [this._config.entity];
    const sig = ids.map((id) => `${id}|${this._name(id)}`).join('\n');
    if (sig !== this._roomSig) {
      this._roomSig = sig;
      host.innerHTML = ids.map((id) => roomHtml(this, id, this._config.entity)).join('');
      this._roomRows = new Map([...host.children].map((row) => [row.dataset.id, this._bindRoom(row)]));
    }
    this._roomRows.forEach((row, id) => this._syncRoom(row, id));
  }

  _bindRoom(row) {
    const id = row.dataset.id;
    const main = this._config.entity;
    const $ = (name) => row.querySelector(`.${name}`);
    const refs = { row, link: $('r-link'), pct: $('r-pct'), mute: $('r-mute'), vol: $('r-vol') };
    const send = (type, data) => playerWS(this._hass, id, type, data).catch((e) => this._notify(String(e?.message || e)));
    refs.link.onclick = async () => {
      if (id === main) { this._detachMain(); return; }
      if (this._group(main).includes(id)) { this._regroup({ remove: [id] }); return; }
      const power = this._powerFor(id);
      row.classList.add('waking');
      await this._regroup({ add: [id], ...(power ? { power: { [id]: power } } : {}) });
      row.classList.remove('waking');
    };
    $('r-name').onclick = () => this._selectPlayer(id);
    refs.mute.onclick = () => send('mute', { group: false });
    this._drag(refs.vol, (f) => {
      this._roomDrag[id] = true;
      this._setSlider(refs.vol, f);
      refs.pct.textContent = `${Math.round(f * 100)}%`;
    }, (f) => {
      send('volume', { volume_level: f });
      setTimeout(() => { delete this._roomDrag[id]; }, HOLD);
    });
    return refs;
  }

  _syncRoom({ row, link, pct, mute, vol }, id) {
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
    if (mute.dataset.muted !== String(muted)) {
      mute.dataset.muted = String(muted);
      mute.innerHTML = svg(muted ? P.mute : P.volume);
      this._label(mute, muted ? TEXT.unmute : TEXT.mute);
    }
    if (this._roomDrag[id]) return;
    const v = clamp(+a.volume_level || 0);
    this._setSlider(vol, v);
    this._text(pct, `${Math.round(v * 100)}%`);
  }
}
