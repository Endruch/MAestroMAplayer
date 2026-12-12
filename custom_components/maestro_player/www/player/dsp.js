import { P, svg, clamp, esc } from '../core/maestro-core.js';
import { CLOSE_P } from './const.js';

export const EQ_FREQS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];

export const EQ_MAX = 12;

export const EQ_PRESETS = [];

export const fLabel = (f) => (f >= 1000 ? `${f / 1000}K` : String(f));

export const sign = (g) => (g > 0 ? `+${g}` : String(g));

export class DspMixin {
  _dspGet() { return this._ws('dsp/get'); }

  _dspSave(config) { return this._ws('dsp/save', { config }); }

  async _dspAuto(enabled) {
    const gen = this._gen;
    const r = await this._ws('dsp/auto', enabled === undefined ? {} : { enabled });
    if (!EQ_PRESETS.length && r?.presets?.length) EQ_PRESETS.push(...r.presets);
    if (!this._isCurrent(gen)) return r;
    this._renderPresetNames();
    this._auto = !!r?.enabled;
    return r;
  }

  async _setAuto(enabled) {
    const gen = this._gen;
    this._auto = enabled;
    this._syncEq();
    try {
      await this._dspAuto(enabled);
      if (enabled) this._autoTrackChanged();
    } catch (e) {
      if (this._isCurrent(gen)) this._eqStatus(`${this._t.error}: ${e?.message || e}`);
    }
  }

  _autoTrackChanged() {
    if (!this._auto) return;
    clearTimeout(this._autoT);
    this._autoT = setTimeout(() => {
      if (this.shadowRoot.getElementById('eq')) this._loadDsp();
      else { this._dspPeeked = false; this._peekDsp(); }
    }, 3500);
  }

  _renderPresetNames() {
    const pn = this.shadowRoot.getElementById('pname');
    if (!pn || pn.childElementCount === EQ_PRESETS.length + 1) return;
    pn.innerHTML = `${EQ_PRESETS.map(([n], i) => `<span data-v="${i}">${esc(n)}</span>`).join('')}<span data-v="custom">${esc(this._t.custom)}</span>`;
    this._syncEq();
  }

  _presetIndex() {
    return EQ_PRESETS.findIndex(([, g]) => g.every((v, i) => Math.abs(v - this._eq.gains[i]) < 0.05));
  }

  _renderEq(host = this._els.panel, inline = false) {
    const t = this._t;
    const band = (i, label, g) => `
      <div class="band ${i < 0 ? 'pre' : ''}" data-b="${i}">
        <span class="bv">${sign(g)}</span>
        <div class="vs"><div class="vrail"></div><div class="vzero"></div><div class="vfill"></div><div class="vknob"></div></div>
        <span class="bf">${label}</span>
      </div>`;
    host.innerHTML = `
      <div class="eq" id="eq">
        <div class="eq-bar">
          <button class="pill" id="eqPower"><span class="stack"><span data-v="on">EQ ${t.on}</span><span data-v="off">EQ ${t.off}</span></span></button>
          <button class="pill" id="eqAuto" title="${esc(t.autoHint)}"><span class="stack"><span data-v="auto">${esc(t.auto)}</span><span data-v="manual">${esc(t.manual)}</span></span></button>
          <div class="preset">
            <button class="btn xs" id="prePrev"><svg viewBox="0 0 24 24" style="transform:rotate(90deg)"><path d="${P.chevron}"/></svg></button>
            <span class="pname stack" id="pname"></span>
            <button class="btn xs" id="preNext"><svg viewBox="0 0 24 24" style="transform:rotate(-90deg)"><path d="${P.chevron}"/></svg></button>
          </div>
          <button class="pill" id="eqReset">${t.reset}</button>
          <span class="eq-status" id="eqStatus"></span>
          ${inline ? '' : `<button class="lx" id="eqX" title="${esc(t.close)}" aria-label="${esc(t.close)}">${svg(CLOSE_P)}</button>`}
        </div>
        <div class="eq-bands"><canvas id="eqGraph"></canvas>
          ${band(-1, 'PRE', this._eq.preamp)}
          ${EQ_FREQS.map((f, i) => band(i, fLabel(f), this._eq.gains[i])).join('')}
        </div>
      </div>`;
    const $ = (id) => this.shadowRoot.getElementById(id);
    if (!inline) {
      this._bindClose();
      $('eqX').onclick = (e) => { e.stopPropagation(); this._togglePanel('eq'); };
    }
    $('eqAuto').onclick = () => this._setAuto(!this._auto);
    $('eqPower').onclick = () => { this._eq.enabled = !this._eq.enabled; this._syncEq(); this._queueSave(); };
    $('eqReset').onclick = () => { this._applyPreset(0); };
    const step = (d) => {
      const cur = this._presetIndex();
      if (!EQ_PRESETS.length) return;
      const next = cur < 0 ? (d > 0 ? 0 : EQ_PRESETS.length - 1) : (cur + d + EQ_PRESETS.length) % EQ_PRESETS.length;
      this._applyPreset(next);
    };
    $('prePrev').onclick = () => step(-1);
    $('preNext').onclick = () => step(1);
    host.querySelectorAll('.band').forEach((b) => {
      const i = +b.dataset.b;
      const vs = b.querySelector('.vs');
      const setFromFrac = (f) => {
        const g = Math.round((f * 2 - 1) * EQ_MAX * 2) / 2;
        if (i < 0) this._eq.preamp = g; else this._eq.gains[i] = g;
        this._syncEq();
      };
      this._drag(vs, setFromFrac, (f) => { setFromFrac(f); this._queueSave(); }, 'y');
      vs.addEventListener('dblclick', () => { if (i < 0) this._eq.preamp = 0; else this._eq.gains[i] = 0; this._syncEq(); this._queueSave(); });
    });
    this._renderPresetNames();
    this._loadDsp();
  }

  _applyPreset(idx) {
    if (!EQ_PRESETS[idx]) { this._eq.gains = this._eq.gains.map(() => 0); this._eq.enabled = true; this._syncEq(); this._queueSave(); return; }
    this._eq.gains = EQ_PRESETS[idx][1].slice();
    this._eq.enabled = true;
    this._syncEq();
    this._queueSave();
  }

  _syncEq() {
    const root = this.shadowRoot.getElementById('eq');
    if (!root) return;
    const t = this._t;
    root.classList.toggle('disabled', !this._eq.enabled);
    const power = this.shadowRoot.getElementById('eqPower');
    const state = this._eq.enabled ? 'on' : 'off';
    power.querySelectorAll('.stack>span').forEach((x) => x.classList.toggle('on', x.dataset.v === state));
    power.classList.toggle('on', this._eq.enabled);
    const auto = this.shadowRoot.getElementById('eqAuto');
    if (auto) {
      const mode = this._auto ? 'auto' : 'manual';
      auto.querySelectorAll('.stack>span').forEach((x) => x.classList.toggle('on', x.dataset.v === mode));
      auto.classList.toggle('on', !!this._auto);
    }
    const pi = this._presetIndex();
    const pn = this.shadowRoot.getElementById('pname');
    pn.querySelectorAll(':scope>span').forEach((x) => x.classList.toggle('on', x.dataset.v === (pi >= 0 ? String(pi) : 'custom')));
    root.querySelectorAll('.band').forEach((b) => {
      const i = +b.dataset.b;
      const g = i < 0 ? this._eq.preamp : this._eq.gains[i];
      const f = (g / EQ_MAX + 1) / 2;
      b.querySelector('.bv').textContent = sign(g);
      b.querySelector('.vknob').style.top = `${(1 - f) * 100}%`;
      const fill = b.querySelector('.vfill');
      if (g >= 0) { fill.style.top = `${(1 - f) * 100}%`; fill.style.bottom = '50%'; }
      else { fill.style.top = '50%'; fill.style.bottom = `${f * 100}%`; }
    });
    this._graphDirty = true;
    this._wake?.();
  }

  _drawEqGraph() {
    const cv = this.shadowRoot.getElementById('eqGraph');
    const w = cv?.clientWidth, h = cv?.clientHeight;
    if (!w || !h) { this._graphDirty = false; this._graphSize = null; return; }
    const dpr = window.devicePixelRatio || 1;
    const sizeKey = `${w}x${h}x${dpr}`;
    if (!this._graphDirty && this._graphSize === sizeKey) return;
    this._graphDirty = false; this._graphSize = sizeKey;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cr = cv.getBoundingClientRect();
    const tracks = [...this.shadowRoot.querySelectorAll('.band:not(.pre) .vs')];
    if (!tracks.length) return;
    const r0 = tracks[0].getBoundingClientRect();
    const yOf = (db) => r0.top - cr.top + (1 - (db / EQ_MAX + 1) / 2) * r0.height;
    const first = r0.left + r0.width / 2 - cr.left;

    for (const db of [-12, -6, 0, 6, 12]) {
      const y = Math.round(yOf(db)) + 0.5;
      ctx.strokeStyle = db === 0 ? `rgba(${this._theme.fg},.2)` : `rgba(${this._theme.fg},.07)`;
      ctx.beginPath(); ctx.moveTo(first - 14, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const pts = tracks.map((vs, i) => {
      const r = vs.getBoundingClientRect();
      const g = this._eq.enabled ? clamp(this._eq.gains[i] + this._eq.preamp, -EQ_MAX, EQ_MAX) : 0;
      return [r.left + r.width / 2 - cr.left, yOf(g)];
    });
    const stepX = pts.length > 1 ? pts[1][0] - pts[0][0] : 20;
    const all = [[pts[0][0] - stepX * 0.6, pts[0][1]], ...pts, [pts[pts.length - 1][0] + stepX * 0.6, pts[pts.length - 1][1]]];
    const path = () => {
      ctx.moveTo(all[0][0], all[0][1]);
      for (let i = 0; i < all.length - 1; i++) {
        const p0 = all[i - 1] || all[i], p1 = all[i], p2 = all[i + 1], p3 = all[i + 2] || p2;
        ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
      }
    };
    const zero = yOf(0);
    const grad = ctx.createLinearGradient(0, yOf(EQ_MAX), 0, yOf(-EQ_MAX));
    const A = this._theme.accent;
    grad.addColorStop(0, `rgba(${A},.3)`); grad.addColorStop(0.5, `rgba(${A},.05)`); grad.addColorStop(1, `rgba(${A},.3)`);
    ctx.beginPath(); path();
    ctx.lineTo(all[all.length - 1][0], zero); ctx.lineTo(all[0][0], zero); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
    ctx.beginPath(); path();
    ctx.strokeStyle = `rgba(${A},.85)`; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  }

  _applyDsp(dsp) {
    this._dsp = dsp || {};
    const peq = (this._dsp.filters || []).find((f) => f.type === 'parametric_eq');
    const bands = peq?.bands || [];
    this._eq.gains = EQ_FREQS.map((f) => {
      const b = bands.find((x) => Math.abs(x.frequency - f) / f < 0.12);
      return b ? clamp(Math.round(b.gain * 10) / 10, -EQ_MAX, EQ_MAX) : 0;
    });
    this._eq.preamp = clamp(Math.round((peq?.preamp || 0) * 10) / 10, -EQ_MAX, EQ_MAX);
    this._eq.enabled = !!(this._dsp.enabled && (!peq || peq.enabled));
    this._dspLoaded = true;
    this._dspSig = JSON.stringify(this._dspConfig());
  }

  _peekDsp() {
    if (this._dspPeeked || !this._els?.eqBtn || !this._maAvailable()) return;
    this._dspPeeked = true;
    const gen = this._gen;
    Promise.all([this._dspGet(), this._dspAuto().catch(() => null)]).then(([dsp]) => {
      if (!this._isCurrent(gen) || this._panel === 'eq' || this._config.dsp_inline) return;
      this._applyDsp(dsp);
      this._update();
    }).catch(() => setTimeout(() => { this._dspPeeked = false; }, 30000));
  }

  async _loadDsp() {
    const t = this._t;
    this._eqStatus(t.connecting);
    const gen = this._gen;
    try {
      const [dsp] = await Promise.all([this._dspGet(), this._dspAuto().catch(() => null)]);
      if (!this._isCurrent(gen)) return;
      this._applyDsp(dsp);
      this._eqStatus(this._name(this._config.entity));
      this._syncEq();
    } catch (e) {
      if (this._isCurrent(gen)) this._eqStatus(`${t.error}: ${e?.message || e}`);
    }
  }

  _queueSave() {
    if (this._auto) this._setAuto(false);
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => { this._saveT = null; this._saveDsp(); }, 2000);
  }

  _flushDsp() {
    if (!this._saveT) return;
    clearTimeout(this._saveT);
    this._saveT = null;
    this._saveDsp();
  }

  _dspConfig() {
    const base = this._dsp || {};
    const filters = base.filters || [];
    const old = filters.find((f) => f.type === 'parametric_eq');
    const peq = {
      ...(old || {}),
      type: 'parametric_eq',
      enabled: this._eq.enabled,
      preamp: this._eq.preamp,
      bands: EQ_FREQS.map((f, i) => ({
        frequency: f, gain: this._eq.gains[i], type: 'peak', enabled: true, channel: 'ALL',
      })),
    };
    return {
      output_gain: 0,
      ...base,
      enabled: this._eq.enabled || filters.some((f) => f !== old && f.enabled),
      filters: old ? filters.map((f) => (f === old ? peq : f)) : [...filters, peq],
    };
  }

  async _saveDsp() {
    const t = this._t;
    if (!this._dspLoaded) return;
    const config = this._dspConfig();
    const sig = JSON.stringify(config);
    if (sig === this._dspSig) return;
    const gen = this._gen;
    this._eqStatus(t.applying);
    try {
      await this._dspSave(config);
      if (!this._isCurrent(gen)) return;
      this._dsp = config;
      this._dspSig = sig;
      this._eqStatus(this._name(this._config.entity));
    } catch (e) {
      if (this._isCurrent(gen)) this._eqStatus(`${t.error}: ${e?.message || e}`);
    }
  }
}
