import { clamp } from '../core/maestro-core.js';

const FRAME = 1000 / 30;
const BEAT = [70, 190];
const ATTACK = 45;
const RELEASE = 240;
const REST = 0.004;
const IDLE_LEVEL = 0.62;

const random = (a, b) => a + Math.random() * (b - a);

export class VuMeter {
  constructor(needles) {
    this._channels = needles.map((el) => ({ el, value: 0, target: 0, next: 0, shown: 0 }));
    this._level = null;
    this._raf = null;
    this._last = 0;
    this._step = (now) => this._frame(now);
  }

  set(playing, level) {
    this._level = playing ? level ?? IDLE_LEVEL : null;
    if (this._raf == null && (playing || this._channels.some((c) => c.value))) {
      this._last = performance.now();
      this._raf = requestAnimationFrame(this._step);
    }
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  _frame(now) {
    this._raf = requestAnimationFrame(this._step);
    const dt = now - this._last;
    if (dt < FRAME) return;
    this._last = now;
    let moving = this._level != null;
    for (const c of this._channels) {
      if (this._level == null) c.target = 0;
      else if (now >= c.next) {
        c.target = clamp(this._level * random(0.55, 1.25));
        c.next = now + random(...BEAT);
      }
      c.value += (c.target - c.value) * (1 - Math.exp(-dt / (c.target > c.value ? ATTACK : RELEASE)));
      if (c.value < REST && !c.target) c.value = 0;
      if (c.value) moving = true;
      const shown = Math.round(c.value * 500) / 500;
      if (shown !== c.shown) { c.shown = shown; c.el.style.setProperty('--level', shown); }
    }
    if (!moving) this.stop();
  }
}
