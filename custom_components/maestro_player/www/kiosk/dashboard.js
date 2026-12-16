const ancestor = (el, name) => {
  let node = el;
  while (node && node.localName !== name) node = node.parentNode || node.host;
  return node;
};

const findCard = (view, config) => {
  const wanted = JSON.stringify(config);
  const lists = [[['cards'], view.cards], ...(view.sections || []).map((section, i) => [['sections', i, 'cards'], section.cards])];
  for (const [path, cards] of lists) {
    const texts = (cards || []).map((card) => JSON.stringify(card));
    const exact = texts.indexOf(wanted);
    const index = exact >= 0 ? exact : texts.findIndex((text) => text.includes(wanted));
    if (index >= 0) return [...path, index];
  }
  return null;
};

export function openCardEditor(card, config) {
  const view = ancestor(card, 'hui-view');
  const lovelace = view?.lovelace;
  if (lovelace?.mode !== 'storage') return false;
  const path = findCard(lovelace.config.views[view.index] || {}, config);
  if (path) card.dispatchEvent(new CustomEvent('ll-edit-card', { detail: { path: ['views', view.index, ...path] }, bubbles: true, composed: true }));
  else lovelace.setEditMode(true);
  return true;
}
