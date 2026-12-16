import { asset } from './assets.js';
import { html } from './template.js';
import { STYLE } from './styles.js';

const FONTS = { 'MAestro Hand': 'hand.ttf', 'MAestro Clock': 'clock.ttf' };

let loaded = false;

function load() {
  if (loaded) return;
  loaded = true;
  for (const [name, file] of Object.entries(FONTS)) {
    const font = new FontFace(name, `url("${asset(file)}")`, { display: 'swap' });
    document.fonts.add(font);
    font.load().catch(() => {});
  }
}

export const cassette = {
  load,
  html,
  style: STYLE,
  theme: { fg: '176,232,212', accent: '96,208,178', art: false, top: 0, bottom: 0 },
};
