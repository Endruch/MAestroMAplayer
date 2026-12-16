import { P, svg, esc } from '../../../core/maestro-core.js';
import { TEXT, BACK_P, CLOSE_P, maSvg } from '../../../player/const.js';
import { TEXT as KIOSK, SETTINGS_P } from '../../const.js';
import { KNOB_SWEEP } from '../../knob.js';

const TICKS = 45;
const ARC = 'M 22.2 177.8 A 110 110 0 1 1 177.8 177.8';

const ticks = Array.from({ length: TICKS }, (_, i) => {
  const a = ((i / (TICKS - 1)) * KNOB_SWEEP - KNOB_SWEEP / 2 - 90) * (Math.PI / 180);
  const at = (r) => `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
  return `M${at(96)}L${at(103)}`;
}).join('');

const key = (id, icon = '', cls = '') => `<button class="key ${cls}" id="${id}">${icon}</button>`;

const METER = '<div class="vu"><div class="glass"><i class="needle"></i></div></div>';

const TABS = { info: esc(KIOSK.info), library: esc(TEXT.library), playlist: esc(TEXT.queue) };

const PAGES = {
  cover: `<div class="cover" id="cover">${esc(TEXT.nothing)}</div>`,
  info: `<div class="i-page"><div class="i-host" id="infoInline" hidden></div><div class="i-empty">${esc(TEXT.nothing)}</div></div>`,
  library: '<div class="shelf" id="libInline"></div>',
  playlist: '<div class="queue" id="queueInline"></div>',
};

const BACK = `<button class="pill back" aria-label="${esc(TEXT.back)}">${svg(BACK_P)}</button>`;

const onlyInfo = (names) => String(names) === 'info';

const tabs = (names) => {
  const back = names.includes('library') ? BACK : '';
  if (names.length === 1) return back && `<nav class="solo">${back}</nav>`;
  return `<nav>${back}${names.map((name) => `<button class="pill" data-show="${name}">${TABS[name]}</button>`).join('')}</nav>`;
};

const section = (names, cls) => `
    <section class="plate media ${cls}" data-view="${names[0]}"${names.includes('info') ? ' id="infoBox"' : ''}>
      ${tabs(names)}
      <div class="pages">${names.map((name) => PAGES[name]).join('')}</div>${names.includes('info') ? `
      <button class="i-close" id="infoClose" aria-label="${esc(TEXT.close)}">${svg(CLOSE_P)}</button>` : ''}
    </section>`;

const sections = ({ left, right }, info) => {
  const side = left ? section([left], 'side') : '';
  const spare = info && left !== 'info' && !right.flat().includes('info') ? section(['info'], 'spare') : '';
  return side + right.map((names, i) => section(names, i ? 'lower' : 'upper')).join('') + spare;
};

const layout = (slots) => {
  if (onlyInfo(slots[0])) return '';
  return onlyInfo(slots[1]) ? 'flip' : 'even';
};

export const html = (card) => `
  <div class="kiosk" id="card"><div class="deck ${layout(card._layout.right)}">
    <i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>
    <header>
      <div class="logo" id="logo">MAestro<i></i><i></i><i></i></div><hr><span>CASSETTE PLAYER</span><hr>${key('powerBtn', svg(P.power), 'power')}
    </header>

    <section class="plate left${card._layout.left ? ' short' : ''}">
      ${card._layout.left ? '' : '<div class="rooms" id="roomList"></div>'}
      <div class="master">
        <div class="m-keys">
          ${key('muteBtn', '', 'm-mute')}${key('infoBtn', svg(P.info))}
          <button class="key" id="settingsBtn" aria-label="${esc(KIOSK.settings)}" title="${esc(KIOSK.settings)}">${svg(SETTINGS_P)}</button>
        </div>
        <div class="dial">
          <svg class="scale" viewBox="-16 -16 232 232"><path class="ticks" d="${ticks}"/><path class="arc" pathLength="100" d="${ARC}"/></svg>
          <div class="disc" id="vol"><i></i></div>
          <button class="step down" id="volDown" aria-label="${esc(KIOSK.volumeDown)}">−</button>
          <button class="step up" id="volUp" aria-label="${esc(KIOSK.volumeUp)}">+</button>
        </div>
      </div>
    </section>

    <section class="plate center">
      <div class="window"><div class="tape">
        <div class="label"><div class="title" id="title"></div><div class="byline"><div class="artist" id="artist"></div><span class="srcname" id="srcName" hidden></span></div></div>
        <i class="reel l"></i><i class="reel r"></i>
      </div></div>
      <div class="meters">${METER}${METER}</div>
      <div class="strip">
        <div class="counter" id="counter"><b>0</b><b>0</b><b>0</b><b>0</b></div>
        <div class="seek" id="seek">
          <div class="viz" id="wave"><canvas id="viz"></canvas></div>
          <div class="slider" id="progress"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
          <div class="times"><span id="pos">0:00</span><span id="dur">0:00</span></div>
        </div>
      </div>
      <div class="keys">
        ${key('favBtn', maSvg('heart'), 'fav')}${key('shuffleBtn')}${key('prevBtn', maSvg('prev'))}
        <button class="play" id="playBtn"></button>
        ${key('nextBtn', maSvg('next'))}${key('repeatBtn')}
      </div>
      <div class="dsp" id="dspInline"></div>
    </section>

    ${sections(card._layout, card._kiosk.info)}
    <div id="panel" hidden></div>
  </div></div>`;
