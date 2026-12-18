import { P, svg, esc } from '../core/maestro-core.js';
import { SEARCH_P, CLOSE_P, QUEUE_SVG, MORE_SVG, FOLDER_P, BACK_P, PROV, ALL_TABS, bgStyle } from './const.js';

const LIB_TTL = 5 * 60 * 1000;
const LIB_RELOAD = 1500;

export class LibraryMixin {
  _libPanel() { return (this._config.library_inline && this.shadowRoot.getElementById('libInline')) || this._els.panel; }
  _libOpen() { return (!!this._config.library_inline && !!this.shadowRoot.getElementById('libInline')) || this._panel === 'src'; }
  _closeLib() { if (!this._config.library_inline) this._togglePanel('src'); }

  _renderSources() {
    const t = this._t;
    const tabs = this._tabList();
    if (!tabs.includes(this._tab)) this._tab = tabs[0];
    const qBtn = this._config.show_queue !== false && !this._config.queue_inline
      ? `<button class="qopen" id="qOpen" title="${esc(t.queue)}">${QUEUE_SVG}<span class="qname">${esc(t.queue)}</span><span class="qcount" id="qCount">${this._queueLen || ''}</span></button>` : '';
    this._libPanel().innerHTML = `
      <div class="libcol">
        <div class="lbar"><div class="ltop" id="ltop">
          <label class="lsearch">${svg(SEARCH_P)}<input id="libSearch" type="search" placeholder="${esc(t.search)}" autocomplete="off" spellcheck="false"><button class="lclear" id="libClear" title="${esc(t.clear)}" hidden>${svg(CLOSE_P)}</button></label>
          ${qBtn}
          ${tabs.map((ty) => `<button class="wtab${ty === this._tab ? ' on' : ''}" data-tab="${esc(ty)}">${esc(this._tabLabel(ty))}</button>`).join('')}
        </div>${this._config.library_inline ? '' : `<button class="lx" id="libX" title="${esc(t.close)}" aria-label="${esc(t.close)}">${svg(CLOSE_P)}</button>`}</div>
        <div class="crumb" id="libCrumb" hidden><button class="btn xs crumb-back" title="${esc(t.back)}">${svg(BACK_P)}</button><span class="crumb-name"></span></div>
        <div class="tiles" id="libList"></div>
        ${qBtn ? '<div class="qlist" id="qList" hidden></div>' : ''}
        <div class="sfilt" id="libFilt" hidden></div>
        <div class="sres" id="libRes" hidden></div>
      </div>`;
    if (!this._config.library_inline) {
      this._bindClose();
      this.shadowRoot.getElementById('libX').onclick = (e) => { e.stopPropagation(); this._closeLib(); };
    }
    this._bindSearch();
    const top = this.shadowRoot.getElementById('ltop');
    const items = [...top.querySelectorAll('.wtab')];
    const mark = () => items.forEach((el) => el.classList.toggle('on', el.dataset.tab === this._tab));
    items.forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const leave = this._libQueue;
        if (leave) this._setLibQueue(false);
        if (el.dataset.tab === this._tab && leave) return;
        this._tab = el.dataset.tab;
        mark();
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        this._loadLib(this._tab);
      };
    });
    top.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { top.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    const qOpen = this.shadowRoot.getElementById('qOpen');
    if (qOpen) qOpen.onclick = (e) => { e.stopPropagation(); this._setLibQueue(!this._libQueue); };
    const list = this.shadowRoot.getElementById('libList');
    list.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { list.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    requestAnimationFrame(() => items.find((x) => x.dataset.tab === this._tab)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    this._loadLib(this._tab);
    if (this._libQueue && qOpen) this._setLibQueue(true);
    else this._libQueue = false;
    if (this._wantsSources() && this._providers === undefined) { this._providers = null; this._loadProviders(); }
  }

  _wantsSources() { return this._config.auto_sources || (this._config.source_tabs || []).some((x) => x.startsWith(PROV)); }

  async _loadProviders() {
    const gen = this._gen;
    const list = await this._fetchProviders();
    if (list.length) this._providers = list; else this._providers ||= undefined;
    if (this._isCurrent(gen) && list.length && this._libOpen()) this._renderSources();
  }

  _followSources(ids) {
    const sig = ids?.join();
    if (sig === undefined || sig === this._sourcesSig) return;
    const known = this._sourcesSig !== undefined;
    this._sourcesSig = sig;
    if (!known) return;
    this._srcList = null;
    this._searchCache = null;
    if (this._wantsSources()) this._loadProviders(); else if (this._libOpen()) this._renderFilters();
  }

  _tabList() {
    const listed = this._config.source_tabs || [];
    const have = new Set((this._providers || []).map((p) => PROV + p.instance_id));
    const tabs = listed.filter((x) => ALL_TABS.includes(x) || have.has(x));
    if (this._config.auto_sources) {
      for (const id of have) if (!tabs.includes(id)) tabs.push(id);
    }
    return tabs;
  }

  _tabLabel(ty) {
    if (ty.startsWith(PROV)) return (this._providers || []).find((p) => PROV + p.instance_id === ty)?.name || ty.slice(PROV.length);
    return this._t[ty] || ty;
  }

  async _fetchProviders() {
    try { return (await this._ws('providers')) || []; } catch (_) { return []; }
  }

  _browse(path) { return this._ws('browse', { path }); }

  _libraryGet(tab) { return this._ws('library', { tab, limit: Number(this._config.library_limit) || 50 }); }

  _libraryChanged() {
    for (const c of Object.values(this._libCache || {})) c.ts = 0;
    this._searchCache = null;
    clearTimeout(this._libT);
    this._libT = setTimeout(() => { if (this._libOpen() && !this._libQueue && this._tab) this._loadLib(this._tab); }, LIB_RELOAD);
  }

  async _loadBrowse(tab) {
    const list = this.shadowRoot.getElementById('libList');
    const t = this._t;
    const stack = ((this._browseStack ||= {})[tab] ||= [`${tab.slice(PROV.length)}://`]);
    const names = ((this._browseNames ||= {})[tab] ||= ['']);
    const path = stack[stack.length - 1];
    const nav = {
      path: stack.length > 1 ? path : null,
      open: (it) => { stack.push(it.path); names.push(it.name || ''); this._loadBrowse(tab); },
      back: () => { if (stack.length > 1) { stack.pop(); names.pop(); } this._loadBrowse(tab); },
    };
    this._crumb(stack.length > 1 ? names.slice(1).join(' / ') : null, nav.back);
    const gen = this._gen;
    const current = () => this._isCurrent(gen) && this._tab === tab && this._libOpen() && stack[stack.length - 1] === path;
    const show = (items) => { if (current()) this._renderLib(list, items, nav); };
    const key = `${tab}|${path}`;
    const cached = this._libCache[key];
    if (cached && Date.now() - cached.ts < LIB_TTL) return show(cached.items);
    if (!cached) list.innerHTML = `<div class="msg">${t.loading}</div>`;
    try {
      const r = await this._browse(path);
      if (!this._isCurrent(gen)) return;
      this._libCache[key] = { ts: r.syncing ? 0 : Date.now(), items: r.items };
      show(r.items);
    } catch (err) {
      if (current()) list.innerHTML = `<div class="msg">${this._errorHtml(err)}</div>`;
    }
  }

  _crumb(label, back) {
    const el = this.shadowRoot.getElementById('libCrumb');
    if (!el) return;
    el.hidden = label == null;
    this._libPanel().classList.toggle('nested', label != null);
    if (label == null) return;
    const name = el.querySelector('.crumb-name');
    name.textContent = label;
    name.title = label;
    el.querySelector('.crumb-back').onclick = (e) => { e.stopPropagation(); back(); };
  }

  async _loadLib(tab) {
    if (!tab) { this._crumb(null); this.shadowRoot.getElementById('libList').innerHTML = ''; return; }
    if (tab.startsWith(PROV)) return this._loadBrowse(tab);
    this._crumb(null);
    const list = this.shadowRoot.getElementById('libList');
    const t = this._t;
    const cached = this._libCache[tab];
    if (cached && Date.now() - cached.ts < LIB_TTL) return this._renderLib(list, cached.items);
    if (cached) this._renderLib(list, cached.items);
    else list.innerHTML = `<div class="msg">${t.loading}</div>`;
    const gen = this._gen;
    try {
      const items = await this._libraryGet(tab);
      this._libCache[tab] = { ts: Date.now(), items };
      if (!this._isCurrent(gen)) return;
      if (this._tab === tab && this._libOpen()) this._renderLib(list, items);
    } catch (err) {
      if (this._isCurrent(gen) && this._tab === tab) list.innerHTML = `<div class="msg">${this._errorHtml(err)}</div>`;
    }
  }

  _renderLib(list, items, nav) {
    if (!items.length) { list.innerHTML = `<div class="msg">${this._t.empty}</div>`; return; }
    list.scrollLeft = 0;
    list.innerHTML = items.map((it, i) => {
      const sub = it.by || (this._t[it.media_type] || '');
      const folder = it.media_type === 'folder';
      const icon = folder ? FOLDER_P : P.note;
      const playable = it.playable;
      const fplay = playable ? `<div class="tacts">
          <button class="tadd tmore" title="${esc(this._t.more)}">${MORE_SVG}</button>
        </div>` : '';
      return `<div class="tile ${esc(it.media_type)}" data-i="${i}" title="${esc(it.name)}">
        <div class="cover" ${bgStyle(this._url(it.image))}>${it.image ? '' : svg(icon)}${fplay}</div>
        <div class="t-name">${esc(it.name)}</div><div class="t-sub">${esc(sub)}</div>
      </div>`;
    }).join('');
    const tracks = items.filter((x) => x.media_type === 'track' && x.uri);
    const play = (data) => {
      this._closeLib();
      const run = data.folder ? this._playFolder(data.folder, 'replace') : this._playMedia(data.media_id, data.option, data.start);
      run.catch((e) => this._failed(e));
    };
    list.querySelectorAll('.tile').forEach((el) => {
      const it = items[+el.dataset.i];
      const more = el.querySelector('.tmore');
      if (more) more.onclick = (e) => {
        e.stopPropagation();
        const folder = it.media_type === 'folder';
        this._addMenu(more, (opt) => (folder ? this._playFolder(it.path, opt) : this._playMedia(it.uri, opt)), null, folder ? null : nav?.path, {
          now: () => (folder ? play({ folder: it.path }) : el.onclick()),
          fav: folder ? null : it,
        });
      };
      el.onclick = () => {
        if (it.media_type === 'folder' && nav) { nav.open(it); return; }
        const at = tracks.indexOf(it);
        play(at >= 0 && tracks.length > 1 ? { media_id: tracks.map((x) => x.uri), start: at } : { media_id: it.uri });
      };
    });
  }
}
