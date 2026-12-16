const HOLD = 800;
const RELEASE = 400;

const block = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

const blockRelease = () => {
  const events = ['click', 'contextmenu'];
  const ends = ['pointerup', 'pointercancel'];
  const release = () => {
    for (const name of ends) window.removeEventListener(name, release, true);
    setTimeout(() => { for (const name of events) window.removeEventListener(name, block, true); }, RELEASE);
  };
  for (const name of events) window.addEventListener(name, block, true);
  for (const name of ends) window.addEventListener(name, release, true);
};

export const STAGE_STYLE = `
.stage {
  position: relative; inset: auto; display: block; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0;
  border-radius: var(--ha-card-border-radius, 12px); overflow: hidden; background: none; color: inherit;
}
:host([panel]) .stage { border-radius: 0; }
.stage.full { position: fixed; inset: 0; z-index: 9999; width: 100vw; height: 100vh; height: 100dvh; border-radius: 0; }
.stage.full > #card { height: 100%; aspect-ratio: auto; border-radius: 0; }
#logo { touch-action: none; -webkit-touch-callout: none; }
`;

export class Stage {
  constructor(root, logo, onHold) {
    this._root = root;
    let timer = null;
    const cancel = () => clearTimeout(timer);
    logo.addEventListener('pointerdown', () => { cancel(); timer = setTimeout(() => { blockRelease(); onHold(); }, HOLD); });
    for (const name of ['pointerup', 'pointercancel', 'pointerleave']) logo.addEventListener(name, cancel);
    logo.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  set(full) {
    if (this._full === full) return;
    this._full = full;
    this._root.classList.toggle('full', full);
    if (!this._root.isConnected) return;
    if (full) this._root.showPopover?.(); else this._root.hidePopover?.();
  }
}
