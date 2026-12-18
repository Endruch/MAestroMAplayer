import { image } from './assets.js';
import { u } from '../shared/units.js';
import { VOLUME } from './units.js';

const TAPE = 450;
const TOP = 475;

const RULES = `
.kiosk > * { --u: min(100cqw / 1000, 100cqh / 1250); --tape: ${u(TAPE)}; --left: ${u(TAPE + 48)}; --side: max(${u(15)}, (100cqw - 85cqh) / 2); --top: ${u(12)}; --bottom: ${u(18)}; --tile: clamp(${u(96)}, (100cqh - ${u(TOP + 485)}) / 2, ${u(158)}); }
.deck {
  grid-template: ${u(48)} auto minmax(0, var(--upper, 385fr)) minmax(0, var(--lower, 460fr)) / var(--left) minmax(0, 1fr);
}
.upper { grid-area: 3 / 2; } .lower { grid-area: 4 / 2; }
.left, .side:not(.big) { grid-area: 3 / 1 / 5 / 2; }
.side:not(.big) { margin-bottom: ${u(VOLUME + 11)}; }
.media.big { grid-area: 2 / 1 / 5 / -1; }
.center { grid-area: 2 / 1 / 3 / -1; border-image: none; display: grid; grid-template: auto auto auto auto / calc(var(--tape) - ${u(4)}) minmax(0, 1fr); column-gap: ${u(63)}; }
.center::before, .center::after {
  content: ''; box-sizing: border-box; position: absolute; inset: ${u(-26)} auto ${u(-26)} ${u(-26)}; z-index: -1; width: var(--left); margin: 0;
  border: ${u(26)} solid transparent; border-radius: 0; border-image: ${image('frame')} 96 / ${u(26)}; background: #fff2ce30 padding-box;
}
.center::after { left: calc(var(--left) - ${u(15)}); right: ${u(-26)}; width: auto; }
.window { grid-area: 1 / 1 / 3 / 2; }
.strip { grid-area: 3 / 1; }
.keys { grid-area: 4 / 1; margin-bottom: ${u(-12)}; }
.keys .key { height: ${u(56)}; }
.meters { grid-area: 1 / 2; margin-top: ${u(-12)}; gap: ${u(10)}; }
.vu { flex: 1 1 0; }
.dsp { grid-area: 2 / 2 / 5 / 3; contain: size; }
.eq-bar { flex-wrap: wrap; }
.eq-bar .pill { flex: 1; }
.preset { order: 1; flex-basis: 100%; }
`;

export const PORTRAIT = {
  auto: `@container (max-aspect-ratio: 1 / 1) {${RULES}}`,
  portrait: `.kiosk { aspect-ratio: 10 / 15; }${RULES}`,
  landscape: '',
};
