import { P, svg, esc } from '../../../core/maestro-core.js';
import { maSvg } from '../../../player/const.js';
import { TEXT } from '../../const.js';
import { KNOB_SWEEP } from '../../knob.js';
import { COUNTER, DSP, ROOMS, SCREWS, SETTINGS, TRACK, VU, balance, mediaSection, seek, spare } from '../shared/template.js';

const TICKS = 45;
const ARC = 'M 22.2 177.8 A 110 110 0 1 1 177.8 177.8';

const ticks = Array.from({ length: TICKS }, (_, i) => {
  const a = ((i / (TICKS - 1)) * KNOB_SWEEP - KNOB_SWEEP / 2 - 90) * (Math.PI / 180);
  const at = (r) => `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
  return `M${at(96)}L${at(103)}`;
}).join('');

const key = (id, icon = '', cls = '') => `<button class="key ${cls}" id="${id}">${icon}</button>`;

const section = mediaSection({ tab: 'pill' });

export const html = (card) => {
  const { left, right } = card._layout;
  return `
  <div class="kiosk" id="card"><div class="deck ${balance(right)}">
    ${SCREWS}
    <header>
      <div class="logo" id="logo">MAestro<i></i><i></i><i></i></div><hr><span>CASSETTE PLAYER</span><hr>${key('powerBtn', svg(P.power), 'power')}
    </header>

    <section class="plate left${left ? ' short' : ''}">
      ${left ? '' : ROOMS}
      <div class="master">
        <div class="m-keys">
          ${key('muteBtn', '', 'm-mute')}${key('infoBtn', svg(P.info))}
          ${SETTINGS}
        </div>
        <div class="dial">
          <svg class="scale" viewBox="-16 -16 232 232"><path class="ticks" d="${ticks}"/><path class="arc" pathLength="100" d="${ARC}"/></svg>
          <div class="disc" id="vol"><i></i></div>
          <button class="step down" id="volDown" aria-label="${esc(TEXT.volumeDown)}">−</button>
          <button class="step up" id="volUp" aria-label="${esc(TEXT.volumeUp)}">+</button>
        </div>
      </div>
    </section>

    <section class="plate center">
      <div class="window"><div class="tape">
        <div class="label">${TRACK}</div>
        <i class="reel l"></i><i class="reel r"></i>
      </div></div>
      <div class="meters">${VU}${VU}</div>
      <div class="strip">
        ${COUNTER}${seek()}
      </div>
      <div class="keys">
        ${key('favBtn', maSvg('heart'), 'fav')}${key('shuffleBtn')}${key('prevBtn', maSvg('prev'))}
        <button class="play" id="playBtn"></button>
        ${key('nextBtn', maSvg('next'))}${key('repeatBtn')}
      </div>
      ${DSP}
    </section>

    ${left ? section([left], 'side') : ''}${right.map((names, i) => section(names, i ? 'lower' : 'upper')).join('')}${spare(section, card._layout, card._kiosk.info)}
    <div id="panel" hidden></div>
  </div></div>`;
};
