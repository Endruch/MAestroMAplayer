import { esc } from '../core/maestro-core.js';
import { bgStyle } from './const.js';

export function parseLrc(lrc) {
  if (!lrc || typeof lrc !== 'string') return [];
  const out = [];
  for (const line of lrc.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!tags.length) continue;
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of tags) out.push({ t: +m[1] * 60 + +m[2], text });
  }
  return out.sort((a, b) => a.t - b.t);
}

export class InfoMixin {
  _watchFavorite(playing) {
    const btn = this._els.fav;
    if (!btn) return;
    this._favPlaying = playing;
    const uri = playing && this._station ? this._station : playing;
    if (uri !== this._favUri) {
      this._favUri = uri;
      this._fav = null;
      if (uri && uri.includes('://') && this._maAvailable()) {
        const gen = this._gen;
        this._favorite(undefined, uri).then((r) => { if (this._isCurrent(gen) && this._favUri === uri) { this._fav = !!r?.favorite; this._paintFavorite(); } }).catch(() => {});
      }
    }
    this._paintFavorite();
  }

  _setStation(uri) {
    if (uri === (this._station || null)) return;
    this._station = uri;
    if (this._els?.fav) this._watchFavorite(this._favPlaying);
  }

  _paintFavorite() {
    const btn = this._els.fav;
    btn.hidden = this._fav == null;
    btn.classList.toggle('on', !!this._fav);
  }

  async _toggleFavorite() {
    if (this._fav == null) return;
    const want = !this._fav;
    this._fav = want; this._paintFavorite();
    const uri = this._favUri;
    try {
      await this._favorite(want, uri);
      this._favChanged(uri, want);
    } catch (e) {
      this._fav = !want; this._paintFavorite();
      this._notify(String(e?.message || e));
    }
  }

  _favChanged(uri, on) {
    if (!uri) return;
    if (this._favUri === uri && this._fav !== on) { this._fav = on; this._paintFavorite(); }
    let queue = false;
    for (const it of this._queue?.items || []) if (it.uri === uri && !!it.favorite !== on) { it.favorite = on; queue = true; }
    if (queue && this._queueShown()) this._paintQueue();
    for (const [tab, c] of Object.entries(this._libCache || {})) {
      if (tab === 'favorites') { delete this._libCache[tab]; continue; }
      for (const it of c.items || []) if (it.uri === uri) it.favorite = on;
    }
    if (this._tab === 'favorites' && this._libOpen() && !this._libQueue) this._loadLib('favorites');
  }

  _favorite(want, uri) {
    const msg = {};
    if (want !== undefined) msg.favorite = want;
    if (uri) msg.uri = uri;
    return this._ws('favorite', msg);
  }

  _scheduleInfo(uri) {
    if (!this._config.player.info || !this._els.info) return;
    this._els.info.hidden = !uri;
    if (uri === this._infoUri) return;
    this._infoUri = uri;
    this._info = null;
    this._lrc = null;
    this._infoLoading = !!uri && this._maAvailable();
    clearTimeout(this._infoT);
    if (this._panel === 'info') { if (uri) this._renderInfo(); else this._togglePanel('info'); }
    if (this._infoLoading) this._infoT = setTimeout(() => this._loadInfo(uri), 900);
  }

  async _loadInfo(uri) {
    const gen = this._gen;
    let info = null;
    try { info = await this._infoGet(); } catch (_) { info = null; }
    if (!this._isCurrent(gen) || uri !== this._infoUri) return;
    this._info = info || {};
    this._infoLoading = false;
    if (this._panel === 'info') this._renderInfo();
  }

  _infoGet() { return this._ws('media/info'); }

  _renderInfo() {
    const t = this._t, i = this._info || {};
    const a = this._shown()?.attributes || {};
    const pic = this._url(a.entity_picture_local || a.entity_picture) || i.image;
    const tabs = [];
    if (i.lrc_lyrics || i.lyrics) tabs.push(['lyrics', t.lyrics]);
    if (i.artist_description) tabs.push(['artist', t.aboutArtist]);
    if (i.album_description || i.album_review) tabs.push(['album', t.aboutAlbum]);
    if (i.track_description) tabs.push(['track', t.aboutTrack]);
    if (!tabs.some(([k]) => k === this._infoTab)) this._infoTab = tabs[0]?.[0];
    const meta = [i.artist || a.media_artist, i.album || a.media_album_name, i.year].filter(Boolean).join(' · ');
    this._els.panel.innerHTML = `
      <div class="info-wrap">
        <div class="info-art" ${bgStyle(pic)}></div>
        <div class="info-col">
          <div class="info-head"><div class="i-title">${esc(i.title || a.media_title || '')}</div><div class="i-meta">${esc(meta)}</div></div>
          <div class="info-tabs">${tabs.length > 1 ? tabs.map(([k, l]) => `<button class="tab ${k === this._infoTab ? 'on' : ''}" data-itab="${k}">${esc(l)}</button>`).join('') : ''}</div>
          <div class="info-body" id="infoBody"></div>
        </div>
      </div>`;
    this._bindClose();
    this._els.panel.querySelectorAll('[data-itab]').forEach((b) => {
      b.onclick = () => {
        this._infoTab = b.dataset.itab;
        this._els.panel.querySelectorAll('[data-itab]').forEach((x) => x.classList.toggle('on', x === b));
        this._fillInfoBody();
      };
    });
    this._fillInfoBody();
  }

  _fillInfoBody() {
    const body = this.shadowRoot.getElementById('infoBody');
    if (!body) return;
    const i = this._info || {};
    this._lrc = null;
    this._lyIdx = -1;
    const chips = (i.genres || []).length ? `<div class="chips">${i.genres.slice(0, 8).map((g) => `<span class="chip">${esc(g)}</span>`).join('')}</div>` : '';
    const links = (i.links || []).length ? `<div class="links">${i.links.slice(0, 6).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.type || 'link')}</a>`).join('')}</div>` : '';
    const scroller = body.parentElement;
    scroller.scrollTop = 0;
    if (!this._infoTab) {
      body.innerHTML = `<div class="info-none">${this._infoLoading ? this._t.loading : this._t.noInfo}</div>`;
      return;
    }
    if (this._infoTab === 'lyrics') {
      const lrc = parseLrc(i.lrc_lyrics);
      if (lrc.length) {
        this._lrc = lrc;
        body.innerHTML = lrc.map((l, n) => `<div class="ly" data-n="${n}">${esc(l.text) || '&nbsp;'}</div>`).join('');
        body.querySelectorAll('.ly').forEach((el) => {
          el.onclick = () => this._call('media_seek', { seek_position: Math.max(0, Math.round(lrc[+el.dataset.n].t)) }, this._lead());
        });
        const pause = () => { this._lyHold = Date.now() + 4000; };
        scroller.onwheel = pause;
        scroller.ontouchstart = pause;
      } else body.textContent = i.lyrics || '';
    } else if (this._infoTab === 'artist') body.innerHTML = `${esc(i.artist_description)}${chips}${links}`;
    else if (this._infoTab === 'album') body.innerHTML = `${esc([i.album_description, i.album_review].filter(Boolean).join('\n\n'))}${i.label ? `<div class="chips"><span class="chip">${esc(i.label)}</span></div>` : ''}`;
    else body.innerHTML = `${esc(i.track_description)}${chips}`;
  }

  _syncLyrics(st) {
    const pos = this._position(st) + 0.3;
    let idx = -1;
    for (let n = 0; n < this._lrc.length && this._lrc[n].t <= pos; n++) idx = n;
    if (idx === this._lyIdx) return;
    this._lyIdx = idx;
    const body = this.shadowRoot.getElementById('infoBody');
    if (!body) return;
    body.querySelectorAll('.ly.cur').forEach((x) => x.classList.remove('cur'));
    const el = body.querySelector(`.ly[data-n="${idx}"]`);
    if (!el) return;
    el.classList.add('cur');
    const scroller = body.parentElement;
    if (Date.now() > (this._lyHold || 0)) scroller.scrollTo({ top: el.offsetTop - scroller.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' });
  }
}
