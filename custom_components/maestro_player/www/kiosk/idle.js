const EVENTS = ['pointerdown', 'keydown', 'input', 'wheel'];
const OPTIONS = { capture: true, passive: true };

export class IdleTimer {
  constructor(onIdle, target = window) {
    this._onIdle = onIdle;
    this._target = target;
    this.running = false;
    this._reset = () => this._arm();
  }

  start(delay) {
    if (this.running ? delay === this._delay : !delay) return;
    this.stop();
    if (!delay) return;
    this.running = true;
    this._delay = delay;
    for (const name of EVENTS) this._target.addEventListener(name, this._reset, OPTIONS);
    this._arm();
  }

  stop() {
    this.running = false;
    clearTimeout(this._timer);
    for (const name of EVENTS) this._target.removeEventListener(name, this._reset, OPTIONS);
  }

  _arm() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._onIdle();
      if (this.running) this._arm();
    }, this._delay);
  }
}
