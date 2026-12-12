import { P, svg, esc } from '../core/maestro-core.js';
import { CLOSE_P, GRIP_P, HEART_P, HEART_OUT_P, fmt, bgStyle } from './const.js';

const QUEUE_POLL = 10000;
const QUEUE_REPAINT = 30000;
const PLAYED_KEEP = 300;

export class QueueMixin {
  _setLibQueue(on) {
    const list = this.shadowRoot.getElementById('qList');
    this._libQueue = !!on && !!list;
    this._libPanel().classList.toggle('queueing', this._libQueue);
    this.shadowRoot.getElementById('qOpen')?.classList.toggle('on', this._libQueue);
    if (!list) { this._queueLive(false); return; }
    list.hidden = !this._libQueue;
    if (!this._libQueue) { this._queueLive(false); return; }
    this._qScrolled = false;
    if (!list.children.length) this._queueMsg(list, this._t.loading);
    this._loadQueue();
    this._queueLive(true);
  }

  _initQueueInline() {
    const host = this.shadowRoot.getElementById('queueInline');
    if (!host) return;
    host.innerHTML = '<div class="qlist" id="qList"></div>';
    this._queueMsg(host.firstChild, this._t.loading);
    this._qScrolled = false;
    this._loadQueue();
    this._queueLive(true);
  }

  _queueShown() {
    if (!this.shadowRoot.getElementById('qList')) return false;
    if (this._config.queue_inline) return !!this.shadowRoot.getElementById('queueInline') && !this._secCollapsed?.queue;
    return this._libOpen() && this._libQueue;
  }

  _queueLive(on) {
    const entity = this._config?.entity;
    if (on && this._queueShown() && this.isConnected && this._hass) {
      if (this._qSub && this._qSub.entity === entity) return;
      this._queueLive(false);
      const sub = { entity, off: null, failed: false };
      this._qSub = sub;
      this._qRepaint = setInterval(() => {
        if (this._visible !== false && this._queueShown() && !this._qDrag) this._paintQueue();
      }, QUEUE_REPAINT);
      this._hass.connection.subscribeMessage(() => { if (!this._qDrag) this._queueChanged(); }, {
        type: 'maestro_player/player/queue/subscribe', entity_id: entity,
      }).then((off) => {
        if (this._qSub === sub) sub.off = off; else off();
      }).catch(() => {
        if (this._qSub !== sub) return;
        sub.failed = true;
        this._qPoll = setInterval(() => {
          if (!this._queueShown() || !this.isConnected) { this._queueLive(false); return; }
          if (this._visible !== false && !this._qDrag) this._loadQueue();
        }, QUEUE_POLL);
      });
      return;
    }
    const sub = this._qSub;
    this._qSub = null;
    clearInterval(this._qPoll);
    clearInterval(this._qRepaint);
    (this._qBurstT || []).forEach(clearTimeout);
    this._qBurstT = [];
    if (sub?.off) sub.off().catch?.(() => {});
  }

  _queueSignal() {
    const st = this._shown();
    const a = st?.attributes || {};
    const sig = `${st?.entity_id}|${a.active_queue}|${a.media_content_id}|${a.media_title}|${a.shuffle}|${a.repeat}|${(this._state()?.attributes.group_members || []).join(',')}`;
    if (sig === this._qSig) return;
    const first = this._qSig == null;
    this._qSig = sig;
    if (!first) this._queueChanged();
  }

  _queueChanged() {
    if (!this._queueShown() || this._qDrag) return;
    clearTimeout(this._qChangeT);
    this._qChangeT = setTimeout(() => this._loadQueue(), 400);
  }

  _queueBurst() {
    if (this._qSub && !this._qSub.failed) return;
    (this._qBurstT || []).forEach(clearTimeout);
    this._qBurstT = [500, 2000, 4000, 8000, 15000].map((ms) => setTimeout(() => { if (this._queueShown() && !this._qDrag) this._loadQueue(); }, ms));
  }

  async _loadQueue() {
    const token = (this._qTok = (this._qTok || 0) + 1);
    try {
      const q = await this._queueGet();
      if (token !== this._qTok || !this._queueShown() || this._qDrag) return;
      q.skew = q.now ? Date.now() / 1000 - q.now : 0;
      this._queue = q;
      this._queueLen = q.total;
      const count = this.shadowRoot.getElementById('qCount');
      if (count) count.textContent = q.total || '';
      this._paintQueue();
    } catch (err) {
      const list = this.shadowRoot.getElementById('qList');
      if (list && token === this._qTok) this._queueMsg(list, `${this._t.error}<br><small>${esc(err?.message || err)}</small>`);
    }
  }

  _queueMsg(list, html) {
    this._qRows = new Map();
    list.innerHTML = `<div class="msg">${html}</div>`;
  }

  _queueGet() { return this._ws('queue/items'); }

  _queueAction(action, item, posShift = 0) {
    return this._ws('queue/action', { action, queue_item_id: item.queue_item_id, pos_shift: posShift });
  }

  _qState(it) {
    const q = this._queue;
    const cur = q.current_index;
    return { past: cur != null && it.index < cur, current: it.index === cur, locked: q.boundary != null && it.index <= q.boundary };
  }

  _queueRowHtml(it, st, q) {
    const t = this._t;
    const img = typeof it.image === 'string' ? it.image : it.image?.path;
    const who = (it.artists || []).map((x) => x.name).filter(Boolean).join(', ') || it.owner || it.album?.name || '';
    const kind = it.media_type && it.media_type !== 'track' ? (t.one[it.media_type] || '') : '';
    const now = st.current && it.media_type === 'radio' && q.stream
      ? [q.stream.artist, q.stream.title].filter(Boolean).join(' — ') : '';
    const sub = now ? `♪ ${now}` : [kind, who, it.source?.name].filter(Boolean).join(' · ');
    const art = (st.current && it.media_type === 'radio' && q.stream?.image) || img;
    const canFav = !q.dynamic && !!it.uri && it.uri.includes('://');
    return `<div class="srow qrow${st.past ? ' past' : ''}${st.current ? ' cur' : ''}${it.available ? '' : ' na'}">
        ${st.locked ? '<span class="q-grip off"></span>' : `<span class="q-grip" title="${esc(t.drag)}">${svg(GRIP_P)}</span>`}
        <div class="s-art" ${bgStyle(art && this._url(art))}>${art ? '' : svg(P.note)}</div>
        <div class="s-text"><div class="s-name" title="${esc(it.name)}">${esc(it.name)}</div><div class="s-artist">${esc(sub)}</div></div>
        <span class="s-time">${it.duration ? fmt(it.duration) : ''}</span>
        ${canFav ? `<button class="q-btn q-fav${it.favorite ? ' on' : ''}" title="${esc(t.favorite)}">${svg(it.favorite ? HEART_P : HEART_OUT_P)}</button>` : q.dynamic ? '' : '<span class="q-btn off"></span>'}
        ${st.locked ? '<span class="q-btn off"></span>' : `<button class="q-btn q-del" title="${esc(t.remove)}">${svg(CLOSE_P)}</button>`}
      </div>`;
  }

  _paintQueue() {
    const list = this.shadowRoot.getElementById('qList');
    const q = this._queue;
    if (!list || !q) return;
    if (!q.items.length) { this._queueMsg(list, this._t.queueEmpty); return; }
    const keep = list.scrollTop;
    const serverNow = Date.now() / 1000 - (q.skew || 0);
    const cur = q.current_index;
    const pos = this._qPos;
    const playedNow = pos ? pos.elapsed + (this._state()?.state === 'playing' ? (Date.now() - pos.at) / 1000 : 0) : 0;
    const between = new Map();
    let acc = 0;
    for (let k = q.items.length - 1; k >= 0; k--) {
      const x = q.items[k];
      if (cur == null || x.index >= cur) continue;
      between.set(x.index, acc);
      acc += +x.duration || 0;
    }
    const endedAgo = (it) => (it.ended_at ? serverNow - it.ended_at : (between.get(it.index) || 0) + playedNow);
    const prev = this._qRows || new Map();
    const rows = new Map();
    const nodes = [];
    q.items.forEach((it, i) => {
      const st = this._qState(it);
      if (st.past && endedAgo(it) > PLAYED_KEEP) return;
      if (q.dynamic && !st.current && (!it.available || (it.expires_at && serverNow > it.expires_at))) return;
      const html = this._queueRowHtml(it, st, q);
      const key = it.queue_item_id || `i${it.index}`;
      let entry = prev.get(key);
      if (!entry || entry.html !== html) {
        const tpl = document.createElement('template');
        tpl.innerHTML = html.trim();
        entry = { html, el: tpl.content.firstChild };
      }
      entry.el.dataset.i = String(i);
      entry.el.classList.remove('gone', 'drag');
      entry.el.style.transform = '';
      rows.set(key, entry);
      nodes.push(entry.el);
    });
    this._qRows = rows;
    list.replaceChildren(...nodes);
    if (!this._qScrolled) {
      const el = list.querySelector('.qrow.cur');
      list.scrollTop = el ? Math.max(0, el.offsetTop - list.offsetTop - el.offsetHeight) : 0;
      this._qScrolled = true;
    } else list.scrollTop = keep;
    for (const el of nodes) this._bindQueueRow(el, q.items[+el.dataset.i]);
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
      const paint = (on) => {
        it.favorite = on;
        fav.classList.toggle('on', on);
        fav.innerHTML = svg(on ? HEART_P : HEART_OUT_P);
        this._qRows?.forEach((entry) => { if (entry.el === row) entry.html = null; });
      };
      paint(want);
      try {
        await this._favorite(want, it.uri);
        this._favChanged(it.uri, want);
      } catch (err) {
        paint(!want);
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
    const grip = row.querySelector('.q-grip:not(.off)');
    if (grip) grip.onpointerdown = (e) => this._dragQueueRow(e, row, it);
  }

  _dragQueueRow(e, row, it) {
    e.preventDefault();
    e.stopPropagation();
    const list = this.shadowRoot.getElementById('qList');
    const rows = [...list.querySelectorAll('.qrow')];
    const from = rows.indexOf(row);
    const first = Math.max(0, rows.findIndex((r) => !this._qState(this._queue.items[+r.dataset.i]).locked));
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
      rows.forEach((r) => { r.style.transform = ''; });
      const dest = to !== from ? this._queue.items[+rows[to].dataset.i] : null;
      const shift = dest ? dest.index - it.index : 0;
      if (shift) {
        const items = this._queue.items;
        items.splice(items.indexOf(it), 1);
        const at = items.indexOf(dest);
        items.splice(shift > 0 ? at + 1 : at, 0, it);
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
