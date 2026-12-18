import { loadFonts } from '../../../core/fonts.js';
import { asset } from './assets.js';
import { html } from './template.js';
import { style } from './styles.js';

export const cassette = {
  load: () => loadFonts({ 'MAestro Hand': asset('hand.ttf') }),
  html,
  style,
  theme: { fg: '176,232,212', accent: '96,208,178', art: false, top: 0, bottom: 0 },
};
