import { P, svg, esc } from '../core/maestro-core.js';
import { PLUS_P, CHECK_P, fmt, bgStyle } from './const.js';

const SEARCH_DELAY = 350;
const SEARCH_LIMIT = 25;
const SEARCH_TTL = 5 * 60 * 1000;
const LIBRARY = 'library';

export class SearchMixin {
  _bindSearch() {
    const root = this.shadowRoot;
    const input = root.getElementById('libSearch');
    const clear = root.getElementById('libClear');
    if (!input) return;
    input.value = this._q || '';
    clear.hidden = !input.value;
    input.oninput = () => this._onSearchInput(input.value);
    input.onkeydown = (e) => {
      if (e.key === 'Escape' && input.value) { e.stopPropagation(); this._clearSearch(); }
    };
    clear.onclick = (e) => { e.preventDefault(); e.stopPropagation(); this._clearSearch(); };
    const filt = root.getElementById('libFilt');
    filt.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { filt.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    this._chipFirst = new Set(this._filterSel() || []);
    this._renderFilters();
    if (this._q) this._showSearch(this._q);
  }

  _onSearchInput(value) {
    this._q = value;
    this.shadowRoot.getElementById('libClear').hidden = !value;
    clearTimeout(this._searchT);
    const q = value.trim();
    if (!q) { this._setSearching(false); return; }
    this._setSearching(true);
    const cached = this._foundItems(this._searchKey(q));
    if (cached) { this._renderResults(cached); return; }
    this._searchMsg(this._t.searching);
    this._searchT = setTimeout(() => this._showSearch(q), SEARCH_DELAY);
  }

  _clearSearch() {
    this._resetSearch();
    this.shadowRoot.getElementById('libSearch')?.focus();
  }

  _resetSearch() {
    clearTimeout(this._searchT);
    this._q = '';
    const input = this.shadowRoot.getElementById('libSearch');
    if (input) input.value = '';
    const clear = this.shadowRoot.getElementById('libClear');
    if (clear) clear.hidden = true;
    this._setSearching(false);
  }

  _setSearching(on) {
    this._libPanel().classList.toggle('searching', on);
    for (const id of ['libRes', 'libFilt']) {
      const el = this.shadowRoot.getElementById(id);
      if (el) el.hidden = !on;
    }
  }

  _searchMsg(text) {
    const res = this.shadowRoot.getElementById('libRes');
    if (res) res.innerHTML = `<div class="msg">${text}</div>`;
  }

  get _filterStoreKey() { return `maestro-player:search-sources:${this._config.entity}`; }

  _filterSel() {
    if (this._srcSel === undefined) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(this._filterStoreKey) || 'null'); } catch (_) {}
      this._srcSel = Array.isArray(saved) && saved.length ? new Set(saved) : null;
    }
    return this._srcSel;
  }

  _setFilterSel(sel) {
    this._srcSel = sel && sel.size ? sel : null;
    try {
      if (this._srcSel) localStorage.setItem(this._filterStoreKey, JSON.stringify([...this._srcSel]));
      else localStorage.removeItem(this._filterStoreKey);
    } catch (_) {}
  }

  _searchSources() {
    if (!this._srcList) {
      this._srcList = this._fetchSearchSources()
        .then((list) => [{ instance_id: LIBRARY, name: this._t.library }, ...list])
        .catch(() => { this._srcList = null; return []; });
    }
    return this._srcList;
  }

  _fetchSearchSources() { return this._ws('providers', { feature: 'search' }); }

  async _renderFilters() {
    const list = await this._searchSources();
    const filt = this.shadowRoot.getElementById('libFilt');
    if (!filt || !list.length) return;
    let sel = this._filterSel();
    if (sel) {
      const known = new Set(list.map((s) => s.instance_id));
      const kept = new Set([...sel].filter((id) => known.has(id)));
      if (kept.size !== sel.size) { this._setFilterSel(kept); sel = this._filterSel(); }
    }
    const chip = (id, name, on) => `<button class="schip${on ? ' on' : ''}" data-id="${esc(id)}" title="${esc(name)}">${esc(name)}</button>`;
    const first = this._chipFirst || new Set();
    const ordered = [...list.filter((s) => first.has(s.instance_id)), ...list.filter((s) => !first.has(s.instance_id))];
    filt.innerHTML = chip('', this._t.all, !sel) + ordered.map((s) => chip(s.instance_id, s.name, !!sel?.has(s.instance_id))).join('');
    filt.querySelectorAll('.schip').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const id = el.dataset.id;
        let next = null;
        if (id) {
          next = new Set(this._filterSel() || []);
          if (next.has(id)) next.delete(id); else next.add(id);
        }
        const left = filt.scrollLeft;
        this._setFilterSel(next);
        this._renderFilters().then(() => { filt.scrollLeft = left; });
        if ((this._q || '').trim()) this._showSearch(this._q);
      };
    });
  }

  _searchKey(q) {
    const sel = this._filterSel();
    return `${q.trim().toLowerCase()}|${sel ? [...sel].sort().join(',') : '*'}`;
  }

  _foundItems(key) {
    const hit = this._searchCache?.get(key);
    return hit && Date.now() - hit.ts < SEARCH_TTL ? hit.items : null;
  }

  _keepFound(key, items) {
    const now = Date.now();
    const cache = (this._searchCache ||= new Map());
    for (const [old, { ts }] of cache) if (now - ts >= SEARCH_TTL) cache.delete(old);
    cache.set(key, { ts: now, items });
  }

  async _showSearch(q) {
    q = q.trim();
    if (!q) return;
    this._setSearching(true);
    const key = this._searchKey(q);
    const token = (this._searchTok = (this._searchTok || 0) + 1);
    const cached = this._foundItems(key);
    if (cached) { this._renderResults(cached); return; }
    this._searchMsg(this._t.searching);
    const sel = this._filterSel();
    try {
      const items = await this._search(q, sel ? [...sel] : null);
      this._keepFound(key, items);
      if (token === this._searchTok && this._searchKey(this._q || '') === key) this._renderResults(items);
    } catch (err) {
      if (token === this._searchTok) this._searchMsg(this._errorHtml(err));
    }
  }

  _search(query, providers) {
    return this._ws('search', { query, limit: SEARCH_LIMIT, ...(providers ? { providers } : {}) });
  }

  _renderResults(items) {
    const res = this.shadowRoot.getElementById('libRes');
    if (!res) return;
    const t = this._t;
    if (!items.length) { res.innerHTML = `<div class="msg">${t.noResults}</div>`; return; }
    this._added ||= new Set();
    res.scrollTop = 0;
    res.innerHTML = items.map((it, i) => {
      const kind = it.media_type !== 'track' ? (t.one[it.media_type] || '') : '';
      const sub = [kind, it.by].filter(Boolean).join(' · ');
      const added = this._added.has(it.uri);
      return `<div class="srow ${esc(it.media_type)}" data-i="${i}">
        <div class="s-art" ${bgStyle(this._url(it.image))}>${it.image ? '' : svg(P.note)}</div>
        <div class="s-text"><div class="s-name" title="${esc(it.name)}">${esc(it.name)}</div><div class="s-artist">${esc(sub)}</div></div>
        ${it.source ? `<span class="s-src" title="${esc(it.source.name)}">${esc(it.source.name)}</span>` : '<span class="s-src none"></span>'}
        <span class="s-time">${it.duration ? fmt(it.duration) : ''}</span>
        <button class="s-btn s-add${added ? ' added' : ''}" title="${esc(added ? t.added : t.addQueue)}">${svg(added ? CHECK_P : PLUS_P)}</button>
        <button class="s-btn s-play" title="${esc(t.playNow)}">${svg(P.play)}</button>
      </div>`;
    }).join('');
    res.querySelectorAll('.srow').forEach((row) => {
      const it = items[+row.dataset.i];
      const add = row.querySelector('.s-add');
      add.onclick = (e) => {
        e.stopPropagation();
        if (it.uri && !add.classList.contains('added')) this._addMenu(add, (opt) => this._playMedia(it.uri, opt), () => this._added.add(it.uri));
      };
      row.querySelector('.s-play').onclick = (e) => {
        e.stopPropagation();
        if (!it.uri) return;
        this._playMedia(it.uri).catch((err) => this._failed(err));
        this._closeLib();
      };
    });
  }
}
