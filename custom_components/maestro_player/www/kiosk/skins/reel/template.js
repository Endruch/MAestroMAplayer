import { P, svg, esc } from '../../../core/maestro-core.js';
import { TEXT, maSvg } from '../../../player/const.js';
import { COUNTER, DSP, ROOMS, SCREWS, SETTINGS, TRACK, VU, balance, mediaSection, seek, spare } from '../shared/template.js';
import { GEOMETRY } from './reels.js';

const VOLUME = 'Master volume';

const section = mediaSection({
  tab: 'tab',
  pages: { playlist: '<div class="clipboard"><i class="clip"></i><div class="queue" id="queueInline"></div></div>' },
});

const POWER = `<button class="power" id="powerBtn" aria-label="${esc(TEXT.power)}"></button>`;

const rooms = `
    <section class="plate rooms-plate">
      ${ROOMS}
    </section>`;

const { width: W, height: H, reels, guides, head } = GEOMETRY;

const reel = (side, [x, y]) => `<div class="reel ${side}" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%"><div class="spin"><i class="pack"></i><i class="flange"></i></div><i class="mount"></i></div>`;

const guide = ([x, y]) => `<i class="guide" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%"></i>`;

const mech = `
      <div class="mech"><div class="bed">
        <svg class="path" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="tape" d=""/></svg>
        ${guide(guides[0])}${guide(guides[1])}
        <div class="head" style="left:${(head[0] / W) * 100}%;top:${(head[1] / H) * 100}%">
          <div class="logo" id="logo">${COUNTER}</div>
        </div>
        ${reel('l', reels[0])}${reel('r', reels[1])}
      </div></div>`;

const center = `
    <div class="center">
      <section class="plate deck-plate">${mech}<div class="meters">${VU}${VU}</div></section>
      <section class="tube-plate">
        <div class="tube-glass">
          <div class="readout">
            ${TRACK}${seek('<i>/</i>')}
          </div>
        </div>
      </section>
      <section class="plate controls">
        <div class="keys">
          <button class="round small" id="shuffleBtn"></button>
          <button class="round prev" id="prevBtn">${maSvg('prev')}</button>
          <button class="round play" id="playBtn"></button>
          <button class="round next" id="nextBtn">${maSvg('next')}</button>
          <button class="round small" id="repeatBtn"></button>
        </div>
        <div class="dial">
          <span class="dial-label">${VOLUME}</span>
          <i class="scale"></i>
          <div class="disc" id="vol"><i></i></div>
        </div>
        <div class="m-keys">
          <button class="key m-mute" id="muteBtn"></button>
          <button class="key" id="infoBtn">${svg(P.info)}</button>
          ${SETTINGS}
        </div>
      </section>
    </div>`;

const eq = `
    <section class="plate eq-plate">
      ${DSP}
    </section>`;

export const html = (card) => {
  const { left, right } = card._layout;
  return `
  <div class="kiosk" id="card"><div class="deck">
    ${SCREWS}
    <div class="left">${left ? section([left], 'side') : rooms}${eq}</div>
    ${center}
    <div class="right ${balance(right)}">${right.map((names, i) => (i ? section(names, 'lower') : section(names, 'upper', POWER))).join('')}</div>
    ${spare(section, card._layout, card._kiosk.info)}
    <div id="panel" hidden></div>
  </div></div>`;
};
