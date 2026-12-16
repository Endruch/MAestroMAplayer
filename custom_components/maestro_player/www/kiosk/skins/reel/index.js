import { asset } from './assets.js';
import { html } from './template.js';
import { style } from './styles/index.js';
import { Reels } from './reels.js';

const FONTS = { 'MAestro Tube': 'tube.ttf', 'MAestro Notebook': 'notebook.ttf' };

let loaded = false;

function load() {
  if (loaded) return;
  loaded = true;
  for (const [family, file] of Object.entries(FONTS)) {
    const face = new FontFace(family, `url("${asset(file)}")`, { display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => {});
  }
}

export const reel = {
  load,
  html,
  style,
  motion: (root) => new Reels(root),
  theme: { fg: '255,190,96', accent: '255,150,48', art: false, top: 0, bottom: 0 },
};
