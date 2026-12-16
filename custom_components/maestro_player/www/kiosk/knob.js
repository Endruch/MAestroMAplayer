import { clamp } from '../core/maestro-core.js';

export const KNOB_SWEEP = 270;

const DEAD_ZONE = 0.12;

export function bindKnob(el, { get, move, end }) {
  el.addEventListener('pointerdown', (down) => {
    if (down.button > 0) return;
    down.preventDefault();
    const box = el.getBoundingClientRect();
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const angle = (ev) => {
      const dx = ev.clientX - cx, dy = ev.clientY - cy;
      return Math.hypot(dx, dy) < box.width * DEAD_ZONE ? null : (Math.atan2(dy, dx) * 180) / Math.PI;
    };
    let last = angle(down);
    let value = get();
    let moved = false;
    el.setPointerCapture(down.pointerId);
    const turn = (ev) => {
      const now = angle(ev);
      if (now != null && last != null) {
        const delta = ((now - last + 540) % 360) - 180;
        if (delta) { moved = true; value = clamp(value + delta / KNOB_SWEEP); move(value); }
      }
      last = now;
    };
    const stop = () => {
      el.removeEventListener('pointermove', turn);
      el.removeEventListener('pointerup', stop);
      el.removeEventListener('pointercancel', stop);
      if (moved) end(value);
    };
    el.addEventListener('pointermove', turn);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  });
}
