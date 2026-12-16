import { asset } from './assets.js';
import { html } from './template.js';
import { STYLE } from './styles.js';

const FONT = 'MAestro Hand';

let font = null;

function load() {
  if (font) return;
  font = new FontFace(FONT, `url("${asset('hand.ttf')}")`, { display: 'swap' });
  document.fonts.add(font);
  font.load().catch(() => {});
}

export const cassette = {
  load,
  html,
  style: STYLE,
  theme: { fg: '176,232,212', accent: '96,208,178', art: false, top: 0, bottom: 0 },
};
