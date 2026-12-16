import { image } from '../assets.js';
import { u } from '../units.js';

const RULES = `
.kiosk > * { --u: min(100cqw / 1000, 100cqh / 1500); }
.deck {
  gap: 0;
  grid-template: ${u(466)} ${u(160)} ${u(150)} var(--gap) minmax(0, var(--upper, 425fr)) var(--gap) minmax(0, var(--lower, 420fr)) / minmax(0, 1fr) var(--gap) ${u(380)};
  grid-template-areas: 'deck post eq' 'tube tube tube' 'ctrl ctrl ctrl' 'beam beam beam' 'upper stud rooms' '. stud rooms' 'lower stud rooms';
}
.deck:has(.right.flip) { --upper: 460fr; --lower: 385fr; }
.deck:has(.right.even) { --upper: 1fr; --lower: 1fr; }
.left, .center, .right { display: contents; }
.deck-plate { grid-area: deck; } .eq-plate { grid-area: eq; }
.eq { flex: 1; justify-content: space-between; }
.preset .pname { font-size: ${u(17)}; }
.wtab { padding: ${u(14)} 0; font-size: ${u(17)}; } .wtab::after { display: none; }
.tube-plate { grid-area: tube; } .controls { grid-area: ctrl; height: auto; }
.rooms-plate, .side { grid-area: rooms; } .upper { grid-area: upper; } .lower { grid-area: lower; }
.controls { padding: 0 ${u(20)}; }
.center::before { position: static; grid-area: post; width: auto; } .center::after { position: static; grid-area: stud; width: auto; }
.deck::before { content: ''; grid-area: beam; background: ${image('plank')} 0 0 / auto 100% repeat-x; }
.left > .plate + .plate::before { display: none; }
`;

export const PORTRAIT = {
  auto: `@container (max-aspect-ratio: 1 / 1) {${RULES}}`,
  portrait: `.kiosk { aspect-ratio: 10 / 15; }${RULES}`,
  landscape: '',
};
