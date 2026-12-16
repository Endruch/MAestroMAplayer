const EVENTS = ['pointerdown', 'keydown', 'wheel'];
const OPTIONS = { capture: true, passive: true };

export class IdleTimer {
  constructor(onIdle) {
    this._onIdle = onIdle;
    this.running = false;
    this._reset = () => this._arm();
  }

  start(delay) {
    if (this.running ? delay === this._delay : !delay) return;
    this.stop();
    if (!delay) return;
    this.running = true;
    this._delay = delay;
    for (const name of EVENTS) window.addEventListener(name, this._reset, OPTIONS);
    this._arm();
  }

  stop() {
    this.running = false;
    clearTimeout(this._timer);
    for (const name of EVENTS) window.removeEventListener(name, this._reset, OPTIONS);
  }

  _arm() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => { this._onIdle(); this._arm(); }, this._delay);
  }
}
