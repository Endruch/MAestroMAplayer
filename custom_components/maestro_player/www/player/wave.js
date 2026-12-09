import { isStream } from './const.js';

export class WaveMixin {
  _watchWave(st) {
    const a = st?.attributes || {};
    const key = st && !isStream(a) ? `${a.media_content_id}|${a.media_title}|${a.media_duration}` : null;
    if (key === this._waveKey) return;
    this._waveKey = key;
    this._setWave(null);
    clearTimeout(this._waveT);
    if (key && this._maAvailable()) this._loadWave(key, 0);
  }

  async _loadWave(key, tries) {
    const gen = this._gen;
    let bins = null;
    try { bins = (await this._waveGet())?.bins; } catch (_) { bins = null; }
    if (!this._isCurrent(gen) || key !== this._waveKey) return;
    if (bins?.length) { this._setWave(bins); return; }
    if (tries < 8) this._waveT = setTimeout(() => this._loadWave(key, tries + 1), 15000);
  }

  _waveGet() { return this._ws('waveform'); }

  _setWave(bins) {
    this._wave = bins;
    this._waveSig = null;
    this._els.seek.classList.toggle('wave', !!bins);
    this._wake();
  }

  _drawWave(frac) {
    const bins = this._wave;
    if (!bins) return;
    const cv = this._els.canvas;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    const shown = this._waveHover != null && this._seekFrac == null ? this._waveHover : frac;
    const sig = `${w}x${h}x${dpr}|${Math.round(shown * w)}|${this._theme.fg}`;
    if (sig === this._waveSig) return;
    this._waveSig = sig;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const STEP = 3, BAR = 2, MIN = 2;
    const n = Math.ceil(w / STEP);
    const cut = shown * w;
    ctx.lineWidth = BAR;
    ctx.lineCap = 'round';
    for (const played of [false, true]) {
      ctx.strokeStyle = `rgba(${this._theme.fg},${played ? 1 : 0.3})`;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = i * STEP + BAR / 2;
        if ((x <= cut) !== played) continue;
        const a = Math.floor((i * bins.length) / n), b = Math.max(a + 1, Math.floor(((i + 1) * bins.length) / n));
        let v = 0;
        for (let j = a; j < b; j++) if (bins[j] > v) v = bins[j];
        const bh = Math.max(MIN, v * h);
        const y0 = (h - bh) / 2 + BAR / 2, y1 = (h - bh) / 2 + Math.max(BAR / 2, bh - BAR / 2);
        ctx.moveTo(x, y0); ctx.lineTo(x, y1);
      }
      ctx.stroke();
    }
  }
}
