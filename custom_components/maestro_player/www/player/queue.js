import { P, svg, esc } from '../core/maestro-core.js?v=2026.12.0';
import { CLOSE_P, GRIP_P, HEART_P, HEART_OUT_P, fmt, bgStyle } from './const.js?v=2026.12.0-e2ce1e8b';

const QUEUE_POLL = 10000;
const PLAYED_KEEP = 300;

export class QueueMixin {
  _setLibQueue(on) {
    const list = this.shadowRoot.getElementById('qList');
    this._libQueue = !!on && !!list;
    this._libPanel().classList.toggle('queueing', this._libQueue);
    this.shadowRoot.getElementById('qOpen')?.classList.toggle('on', this._libQueue);
    clearInterval(this._qPoll);
    if (!list) return;
    list.hidden = !this._libQueue;
    if (!this._libQueue) return;
    this._qScrolled = false;
    if (!list.children.length) list.innerHTML = `<div class="msg">${this._t.loading}</div>`;
    this._loadQueue();
    this._startQueuePoll();
  }

  _startQueuePoll() {
    clearInterval(this._qPoll);
    this._qPoll = setInterval(() => {
      if (!this._queueShown() || !this.isConnected) { clearInterval(this._qPoll); return; }
      if (!this._qDrag) this._loadQueue();
    }, QUEUE_POLL);
  }

  _initQueueInline() {
    const host = this.shadowRoot.getElementById('queueInline');
    if (!host) return;
    host.innerHTML = `<div class="qlist" id="qList"><div class="msg">${this._t.loading}</div></div>`;
    this._qScrolled = false;
    this._loadQueue();
    this._startQueuePoll();
  }

  _queueShown() {
    if (!this.shadowRoot.getElementById('qList')) return false;
    if (this._config.queue_inline) return !!this.shadowRoot.getElementById('queueInline') && !this._secCollapsed?.queue;
    return this._libOpen() && this._libQueue;
  }

  _queueChanged() {
    if (!this._queueShown() || this._qDrag) return;
    clearTimeout(this._qChangeT);
    this._qChangeT = setTimeout(() => this._loadQueue(), 400);
  }

  _queueBurst() {
    (this._qBurstT || []).forEach(clearTimeout);
    this._qBurstT = [500, 2000, 4000, 8000, 15000].map((ms) => setTimeout(() => { if (this._queueShown() && !this._qDrag) this._loadQueue(); }, ms));
  }

  async _loadQueue() {
    const token = (this._qTok = (this._qTok || 0) + 1);
    try {
      const q = await this._queueGet();
      if (token !== this._qTok || !this._queueShown() || this._qDrag) return;
      this._queue = q;
      this._queueLen = q.total;
      const count = this.shadowRoot.getElementById('qCount');
      if (count) count.textContent = q.total || '';
      this._paintQueue();
    } catch (err) {
      const list = this.shadowRoot.getElementById('qList');
      if (list && token === this._qTok) list.innerHTML = `<div class="msg">${this._t.error}<br><small>${esc(err?.message || err)}</small></div>`;
    }
  }

  _queueGet() { return this._ws('queue/items'); }

  _queueAction(action, item, posShift = 0) {
    return this._ws('queue/action', { action, queue_item_id: item.queue_item_id, pos_shift: posShift });
  }

  _qState(it) {
    const cur = this._queue.current_index;
    return { past: cur != null && it.index < cur, current: it.index === cur };
  }

  _paintQueue() {
    const list = this.shadowRoot.getElementById('qList');
    const q = this._queue;
    if (!list || !q) return;
    const t = this._t;
    if (!q.items.length) { list.innerHTML = `<div class="msg">${t.queueEmpty}</div>`; return; }
    const keep = list.scrollTop;
    const skew = Date.now() / 1000 - (q.now || Date.now() / 1000);
    const serverNow = Date.now() / 1000 - skew;
    const cur = q.current_index;
    const endedAgo = (it) => {
      if (it.ended_at) return serverNow - it.ended_at;
      let s = 0;
      for (const x of q.items) if (x.index > it.index && x.index < cur) s += +x.duration || 0;
      const pos = this._qPos;
      if (pos) s += pos.elapsed + (this._state()?.state === 'playing' ? (Date.now() - pos.at) / 1000 : 0);
      return s;
    };
    list.innerHTML = q.items.map((it, i) => {
      const st = this._qState(it);
      if (st.past && endedAgo(it) > PLAYED_KEEP) return '';
      if (q.dynamic && !st.current && (!it.available || (it.expires_at && serverNow > it.expires_at))) return '';
      const img = typeof it.image === 'string' ? it.image : it.image?.path;
      const who = (it.artists || []).map((x) => x.name).filter(Boolean).join(', ') || it.owner || it.album?.name || '';
      const kind = it.media_type && it.media_type !== 'track' ? (t.one[it.media_type] || '') : '';
      const now = st.current && it.media_type === 'radio' && q.stream
        ? [q.stream.artist, q.stream.title].filter(Boolean).join(' — ') : '';
      const sub = now ? `♪ ${now}` : [kind, who, it.source?.name].filter(Boolean).join(' · ');
      const art = (st.current && it.media_type === 'radio' && q.stream?.image) || img;
      const canFav = !q.dynamic && !!it.uri && it.uri.includes('://');
      return `<div class="srow qrow${st.past ? ' past' : ''}${st.current ? ' cur' : ''}${it.available ? '' : ' na'}" data-i="${i}">
        <span class="q-grip" title="${esc(t.drag)}">${svg(GRIP_P)}</span>
        <div class="s-art" ${bgStyle(art && this._url(art))}>${art ? '' : svg(P.note)}</div>
        <div class="s-text"><div class="s-name" title="${esc(it.name)}">${esc(it.name)}</div><div class="s-artist">${esc(sub)}</div></div>
        <span class="s-time">${it.duration ? fmt(it.duration) : ''}</span>
        ${canFav ? `<button class="q-btn q-fav${it.favorite ? ' on' : ''}" title="${esc(t.favorite)}">${svg(it.favorite ? HEART_P : HEART_OUT_P)}</button>` : q.dynamic ? '' : '<span class="q-btn off"></span>'}
        <button class="q-btn q-del" title="${esc(t.remove)}">${svg(CLOSE_P)}</button>
      </div>`;
    }).join('');
    if (!this._qScrolled) {
      const cur = list.querySelector('.qrow.cur');
      list.scrollTop = cur ? Math.max(0, cur.offsetTop - list.offsetTop - cur.offsetHeight) : 0;
      this._qScrolled = true;
    } else list.scrollTop = keep;
    list.querySelectorAll('.qrow').forEach((row) => this._bindQueueRow(row, q.items[+row.dataset.i]));
  }

  _bindQueueRow(row, it) {
    row.onclick = (e) => {
      if (e.target.closest('.q-btn, .q-grip') || this._qState(it).current) return;
      this._queueAction('play', it).catch((err) => this._notify(String(err?.message || err)));
      this._queueChanged();
    };
    const fav = row.querySelector('.q-fav');
    if (fav) fav.onclick = async (e) => {
      e.stopPropagation();
      const want = !it.favorite;
      it.favorite = want;
      fav.classList.toggle('on', want);
      fav.innerHTML = svg(want ? HEART_P : HEART_OUT_P);
      try {
        await this._favorite(want, it.uri);
        if (it.uri === this._shown()?.attributes.media_content_id) { this._fav = want; this._paintFavorite(); }
      } catch (err) {
        it.favorite = !want;
        fav.classList.toggle('on', !want);
        fav.innerHTML = svg(!want ? HEART_P : HEART_OUT_P);
        this._notify(String(err?.message || err));
      }
    };
    const del = row.querySelector('.q-del');
    if (del) del.onclick = (e) => {
      e.stopPropagation();
      row.classList.add('gone');
      this._queue.items = this._queue.items.filter((x) => x !== it);
      this._queueAction('delete', it)
        .catch((err) => this._notify(String(err?.message || err)))
        .finally(() => this._loadQueue());
      setTimeout(() => this._paintQueue(), 180);
    };
    const grip = row.querySelector('.q-grip');
    if (grip) grip.onpointerdown = (e) => this._dragQueueRow(e, row, it);
  }

  _dragQueueRow(e, row, it) {
    e.preventDefault();
    e.stopPropagation();
    const list = this.shadowRoot.getElementById('qList');
    const rows = [...list.querySelectorAll('.qrow')];
    const from = rows.indexOf(row);
    const first = 0;
    const h = row.offsetHeight;
    const y0 = e.clientY;
    const top0 = list.scrollTop;
    let to = from;
    this._qDrag = true;
    row.classList.add('drag');
    row.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const dy = ev.clientY - y0 + (list.scrollTop - top0);
      to = Math.max(first, Math.min(rows.length - 1, from + Math.round(dy / h)));
      row.style.transform = `translateY(${dy}px)`;
      rows.forEach((r, i) => {
        if (r === row) return;
        let shift = 0;
        if (to > from && i > from && i <= to) shift = -h;
        if (to < from && i < from && i >= to) shift = h;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      const r = list.getBoundingClientRect();
      if (ev.clientY < r.top + 24) list.scrollTop -= 8;
      else if (ev.clientY > r.bottom - 24) list.scrollTop += 8;
    };
    const up = () => {
      row.removeEventListener('pointermove', move);
      row.removeEventListener('pointerup', up);
      row.removeEventListener('pointercancel', up);
      const target = to !== from ? this._queue.items[+rows[to].dataset.i] : null;
      const shift = target ? target.index - it.index : 0;
      if (shift) {
        const items = this._queue.items;
        items.splice(items.indexOf(it), 1);
        const t = items.indexOf(target);
        items.splice(shift > 0 ? t + 1 : t, 0, it);
        items.forEach((x, i) => { x.index = this._queue.offset + i; });
      }
      this._qDrag = false;
      this._paintQueue();
      if (shift) {
        this._queueAction('move', it, shift)
          .catch((err) => this._notify(String(err?.message || err)))
          .finally(() => this._loadQueue());
      }
    };
    row.addEventListener('pointermove', move);
    row.addEventListener('pointerup', up);
    row.addEventListener('pointercancel', up);
  }
}
