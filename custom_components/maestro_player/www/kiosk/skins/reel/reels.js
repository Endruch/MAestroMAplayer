import { clamp } from '../../../core/maestro-core.js';

export const GEOMETRY = {
  width: 700, height: 500, radius: 196, guide: 34,
  reels: [[141, 172], [559, 172]], guides: [[84, 440], [616, 440]], head: [350, 424],
};

const HUB = 0.36;
const FULL = 0.95;
const SPEED = 2;
const FRAME = 1000 / 30;
const WIND = 450;
const DRIVE = 650;
const SETTLE = 0.0005;
const LIVE = 0.5;

const radii = (p) => {
  const span = FULL * FULL - HUB * HUB;
  return [Math.sqrt(FULL * FULL - p * span), Math.sqrt(HUB * HUB + p * span)];
};

const tangent = ([cx, cy], r1, [gx, gy], r2, sign) => {
  const dx = gx - cx, dy = gy - cy;
  const a = Math.atan2(dy, dx) + sign * Math.acos(clamp((r1 - r2) / Math.hypot(dx, dy), -1, 1));
  const nx = Math.cos(a), ny = Math.sin(a);
  return [[cx + r1 * nx, cy + r1 * ny], [gx + r2 * nx, gy + r2 * ny]];
};

const pt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

export class Reels {
  constructor(root) {
    this._items = [...root.querySelectorAll('.reel')].map((el) => ({ el: el.querySelector('.spin'), pack: el.querySelector('.pack'), angle: 0, r: 0, goal: 0 }));
    this._tape = root.querySelector('.tape');
    this._drive = 0;
    this._target = 0;
    this._raf = null;
    this._last = 0;
    this._drawn = null;
    this._step = (now) => this._frame(now);
    this._aim(0);
    for (const item of this._items) item.r = item.goal;
    this._paint();
  }

  set(playing, frac) {
    this._target = playing ? 1 : 0;
    this._aim(frac == null ? LIVE : clamp(frac));
    if (this._raf == null && (this._moving() || this._target)) {
      this._last = performance.now();
      this._raf = requestAnimationFrame(this._step);
    }
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  _aim(p) {
    radii(p).forEach((r, i) => { if (this._items[i]) this._items[i].goal = r; });
  }

  _moving() {
    return this._drive > SETTLE || this._items.some((item) => Math.abs(item.goal - item.r) > SETTLE);
  }

  _frame(now) {
    this._raf = requestAnimationFrame(this._step);
    const dt = now - this._last;
    if (dt < FRAME) return;
    this._last = now;
    const ms = Math.min(dt, 250);
    this._drive += (this._target - this._drive) * (1 - Math.exp(-ms / DRIVE));
    if (!this._target && this._drive < SETTLE) this._drive = 0;
    for (const item of this._items) {
      item.r += (item.goal - item.r) * (1 - Math.exp(-ms / WIND));
      item.angle = (item.angle - (this._drive * SPEED * ms) / (item.r * 1000) * (180 / Math.PI)) % 360;
    }
    this._paint();
    if (!this._target && !this._moving()) this.stop();
  }

  _paint() {
    for (const item of this._items) {
      item.el.style.rotate = `${item.angle.toFixed(2)}deg`;
      item.pack.style.scale = (item.r / FULL).toFixed(4);
    }
    this._path();
  }

  _path() {
    if (!this._tape || this._items.length < 2) return;
    const { radius, guide, reels, guides } = GEOMETRY;
    const [rl, rr] = this._items.map((item) => item.r * radius);
    const sig = `${rl.toFixed(1)}|${rr.toFixed(1)}`;
    if (sig === this._drawn) return;
    this._drawn = sig;
    const [l1, l2] = tangent(reels[0], rl, guides[0], guide, 1);
    const [r1, r2] = tangent(reels[1], rr, guides[1], guide, -1);
    const below = ([x, y]) => [x, y + guide];
    const arc = `A ${guide} ${guide} 0 0 0`;
    this._tape.setAttribute('d', `M ${pt(l1)} L ${pt(l2)} ${arc} ${pt(below(guides[0]))} L ${pt(below(guides[1]))} ${arc} ${pt(r2)} L ${pt(r1)}`);
  }
}
