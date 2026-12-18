import { loadFonts } from '../../../core/fonts.js';
import { asset } from './assets.js';
import { html } from './template.js';
import { style } from './styles/index.js';
import { Reels } from './reels.js';

export const reel = {
  load: () => loadFonts({ 'MAestro Tube': asset('tube.ttf'), 'MAestro Notebook': asset('notebook.ttf') }),
  html,
  style,
  motion: (root) => new Reels(root),
  theme: { fg: '255,190,96', accent: '255,150,48', art: false, top: 0, bottom: 0 },
};
