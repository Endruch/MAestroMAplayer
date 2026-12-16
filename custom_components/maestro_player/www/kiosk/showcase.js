const cards = new Set();

export const inDialog = (el) => {
  for (let host = el.getRootNode().host; host; host = host.getRootNode().host) {
    if (host.localName.includes('dialog')) return true;
  }
  return false;
};

export const showcase = {
  on: false,
  set(on) {
    if (on === this.on) return;
    this.on = on;
    for (const card of cards) card._showcase();
  },
  add(card) { cards.add(card); },
  remove(card) { cards.delete(card); },
};
