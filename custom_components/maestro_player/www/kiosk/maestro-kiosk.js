import { TAG, TEXT } from './const.js';
import { MaestroKioskCard } from './card.js';
import { MaestroKioskEditor } from './editor.js';

window.customCards = window.customCards || [];
if (!customElements.get(TAG)) customElements.define(TAG, MaestroKioskCard);
if (!customElements.get(`${TAG}-editor`)) customElements.define(`${TAG}-editor`, MaestroKioskEditor);
if (!window.customCards.some((c) => c.type === TAG)) {
  window.customCards.push({
    type: TAG,
    name: TEXT.title,
    description: 'Full-screen kiosk card for MAestro Player',
    preview: false,
  });
}
