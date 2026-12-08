import { svg, esc } from '../core/maestro-core.js?v=2026.12.0';
import { CHECK_P, NEXT_UP_P, ADD_END_P } from './const.js?v=2026.12.0-e2ce1e8b';

export class AddMenuMixin {
  _addMenu(btn, uri, done) {
    this._closeAddMenu();
    const card = this._els.card;
    const t = this._t;
    const menu = document.createElement('div');
    menu.className = 'amenu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = [['next', NEXT_UP_P, t.playNext], ['add', ADD_END_P, t.addEnd]]
      .map(([opt, icon, label]) => `<button role="menuitem" data-opt="${opt}">${svg(icon)}<span>${esc(label)}</span></button>`).join('');
    card.appendChild(menu);
    const c = card.getBoundingClientRect(), b = btn.getBoundingClientRect();
    const w = menu.offsetWidth, h = menu.offsetHeight;
    const left = Math.max(8, Math.min(b.right - c.left - w, c.width - w - 8));
    const below = b.bottom - c.top + 6;
    const top = below + h <= c.height - 8 ? below : Math.max(8, b.top - c.top - h - 6);
    Object.assign(menu.style, { left: `${left}px`, top: `${top}px` });
    const close = (ev) => { if (!ev || !ev.composedPath().includes(menu)) this._closeAddMenu(); };
    const key = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); this._closeAddMenu(); } };
    this.shadowRoot.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', key, true);
    this._menu = { menu, off: () => { this.shadowRoot.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', key, true); } };
    menu.querySelectorAll('button').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        this._closeAddMenu();
        this._playMedia(uri, el.dataset.opt).then(() => {
          btn.classList.add('added');
          btn.title = t.added;
          btn.innerHTML = svg(CHECK_P);
          done?.();
          this._queueBurst();
        }).catch((err) => this._notify(String(err?.message || err)));
      };
    });
    menu.querySelector('button').focus({ preventScroll: true });
  }

  _closeAddMenu() {
    if (!this._menu) return;
    this._menu.off();
    this._menu.menu.remove();
    this._menu = null;
  }
}
