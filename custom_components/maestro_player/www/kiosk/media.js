import { IdleTimer } from './idle.js';

const LIBRARY_IDLE = 120000;

export const withMedia = (Base) => class extends Base {
  _bindMedia($) {
    const panel = this._libPanel();
    this._libIdle?.stop();
    this._libIdle = new IdleTimer(() => this._showShelf(), panel.closest('.media') || panel);
    this.shadowRoot.querySelectorAll('.media').forEach((media) => {
      const tabs = [...media.querySelectorAll('[data-show]')];
      const show = (name) => {
        media.dataset.view = name;
        tabs.forEach((tab) => tab.classList.toggle('on', tab.dataset.show === name));
        if (name === 'playlist' && this._qInlineDone) { this._qScrolled = false; this._paintQueue(); }
      };
      tabs.forEach((tab) => { tab.onclick = () => show(tab.dataset.show); });
      const back = media.querySelector('.back');
      if (back) back.onclick = () => {
        if (media.dataset.view !== 'library') { show('library'); return; }
        const clear = $('libClear');
        if (clear && !clear.hidden) { clear.click(); return; }
        if (this._libPanel().classList.contains('opened')) this._libBack?.();
      };
      show(media.dataset.view);
    });
  }

  _renderSources() {
    super._renderSources();
    const panel = this._libPanel();
    panel.querySelectorAll('.wtab').forEach((tab) => {
      const label = document.createElement('span');
      label.textContent = tab.textContent;
      tab.replaceChildren(label);
      tab.title = label.textContent;
      tab.addEventListener('click', () => {
        panel.classList.add('opened');
        this._libIdle.start(LIBRARY_IDLE);
      });
    });
  }

  _setSearching(on) {
    super._setSearching(on);
    if (on) this._libIdle.start(LIBRARY_IDLE);
  }

  _showShelf() {
    this._libIdle.stop();
    this._closeAddMenu();
    this._resetSearch();
    this.shadowRoot.getElementById('libSearch')?.blur();
    for (const trail of [this._browseStack, this._browseNames].flatMap((tabs) => Object.values(tabs || {}))) trail.length = 1;
    this._crumb(null);
    this._libPanel().classList.remove('opened');
  }

  _crumb(label, back) {
    const name = this._tab ? this._tabLabel(this._tab) : '';
    this._libBack = label == null ? () => this._libPanel().classList.remove('opened') : back;
    super._crumb(label == null ? name : `${name} / ${label}`, this._libBack);
  }
};
