import { TAG } from './const.js?v=2026.12.0-e2ce1e8b';
import { MaestroPlayerCard } from './card.js?v=2026.12.0-e2ce1e8b';
import { MaestroPlayerBadge } from './badge.js?v=2026.12.0-e2ce1e8b';
import { MaestroPlayerEditor } from './editor.js?v=2026.12.0-e2ce1e8b';

window.customBadges = window.customBadges || [];
window.customCards = window.customCards || [];
if (!customElements.get(TAG)) customElements.define(TAG, MaestroPlayerCard);
if (!customElements.get('maestro-player-badge')) customElements.define('maestro-player-badge', MaestroPlayerBadge);
if (!window.customBadges.some((b) => b.type === 'maestro-player-badge')) {
  window.customBadges.push({ type: 'maestro-player-badge', name: 'MAestro Player (badge)', description: 'Tiny pill player. Requires Music Assistant.', preview: true });
}
if (!customElements.get(`${TAG}-editor`)) customElements.define(`${TAG}-editor`, MaestroPlayerEditor);
if (!window.customCards.some((c) => c.type === TAG)) {
  window.customCards.push({
    type: TAG,
    name: 'MAestro Player',
    description: 'Glass player: library, multiroom, spectrum, DSP, lyrics. Requires Music Assistant.',
    preview: true,
  });
}
