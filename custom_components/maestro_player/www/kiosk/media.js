export const withMedia = (Base) => class extends Base {
  _bindMedia($) {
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
      tab.addEventListener('click', () => panel.classList.add('opened'));
    });
  }

  _crumb(label, back) {
    const name = this._tab ? this._tabLabel(this._tab) : '';
    this._libBack = label == null ? () => this._libPanel().classList.remove('opened') : back;
    super._crumb(label == null ? name : `${name} / ${label}`, this._libBack);
  }
};
