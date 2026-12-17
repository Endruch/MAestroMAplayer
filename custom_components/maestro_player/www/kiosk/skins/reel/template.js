import { P, svg, esc } from '../../../core/maestro-core.js';
import { TEXT, BACK_P, CLOSE_P, maSvg } from '../../../player/const.js';
import { TEXT as KIOSK, SETTINGS_P } from '../../const.js';
import { GEOMETRY } from './reels.js';

const VOLUME = 'Master volume';

const TABS = { info: esc(KIOSK.info), library: esc(TEXT.library), playlist: esc(TEXT.queue) };

const PAGES = {
  cover: `<div class="cover" id="cover">${esc(TEXT.nothing)}</div>`,
  info: `<div class="i-page"><div class="i-host" id="infoInline" hidden></div><div class="i-empty">${esc(TEXT.nothing)}</div></div>`,
  library: '<div class="shelf" id="libInline"></div>',
  playlist: '<div class="clipboard"><i class="clip"></i><div class="queue" id="queueInline"></div></div>',
};

const BACK = `<button class="tab back" aria-label="${esc(TEXT.back)}">${svg(BACK_P)}</button>`;

const SCREWS = '<i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>';

const tabs = (names) => {
  const back = names.includes('library') ? BACK : '';
  if (names.length === 1) return back && `<nav class="solo">${back}</nav>`;
  return `<nav>${back}${names.map((name) => `<button class="tab" data-show="${name}">${TABS[name]}</button>`).join('')}</nav>`;
};

const POWER = `<button class="power" id="powerBtn" aria-label="${esc(TEXT.power)}"></button>`;

const section = (names, cls, extra = '') => `
    <section class="plate media ${cls}" data-view="${names[0]}"${names.includes('info') ? ' id="infoBox"' : ''}>
      ${tabs(names)}
      <div class="pages">${names.map((name) => PAGES[name]).join('')}</div>${names.includes('info') ? `
      <button class="i-close" id="infoClose" aria-label="${esc(TEXT.close)}">${svg(CLOSE_P)}</button>` : ''}${extra}
    </section>`;

const onlyInfo = (names) => String(names) === 'info';

const balance = (right) => (onlyInfo(right[0]) ? '' : onlyInfo(right[1]) ? ' flip' : ' even');

const spare = ({ left, right }, info) => (info && left !== 'info' && !right.flat().includes('info') ? section(['info'], 'spare') : '');

const rooms = `
    <section class="plate rooms-plate">
      <div class="rooms" id="roomList"></div>
    </section>`;

const { width: W, height: H, reels, guides, head } = GEOMETRY;

const reel = (side, [x, y]) => `<div class="reel ${side}" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%"><div class="spin"><i class="pack"></i><i class="flange"></i></div><i class="mount"></i></div>`;

const guide = ([x, y]) => `<i class="guide" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%"></i>`;

const mech = `
      <div class="mech"><div class="bed">
        <svg class="path" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="tape" d=""/></svg>
        ${guide(guides[0])}${guide(guides[1])}
        <div class="head" style="left:${(head[0] / W) * 100}%;top:${(head[1] / H) * 100}%">
          <div class="logo" id="logo"><div class="counter" id="counter"><b>0</b><b>0</b><b>0</b><b>0</b></div></div>
        </div>
        ${reel('l', reels[0])}${reel('r', reels[1])}
      </div></div>`;

const METERS = '<div class="meters"><div class="vu"><div class="glass"><i class="needle"></i></div></div><div class="vu"><div class="glass"><i class="needle"></i></div></div></div>';

const center = `
    <div class="center">
      <section class="plate deck-plate">${mech}${METERS}</section>
      <section class="tube-plate">
        <div class="tube-glass">
          <div class="readout">
            <div class="title" id="title"></div>
            <div class="byline"><div class="artist" id="artist"></div><span class="srcname" id="srcName" hidden></span></div>
            <div class="seek" id="seek">
              <div class="viz" id="wave"><canvas id="viz"></canvas></div>
              <div class="slider" id="progress"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
              <div class="times"><span id="pos">0:00</span><i>/</i><span id="dur">0:00</span></div>
            </div>
          </div>
          <button class="fav" id="favBtn">${maSvg('heart')}</button>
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
          <button class="key" id="settingsBtn" aria-label="${esc(KIOSK.settings)}" title="${esc(KIOSK.settings)}">${svg(SETTINGS_P)}</button>
        </div>
      </section>
    </div>`;

const eq = `
    <section class="plate eq-plate">
      <div class="dsp" id="dspInline"></div>
    </section>`;

export const html = (card) => {
  const { left, right } = card._layout;
  return `
  <div class="kiosk" id="card"><div class="deck">
    ${SCREWS}
    <div class="left">${left ? section([left], 'side') : rooms}${eq}</div>
    ${center}
    <div class="right${balance(right)}">${right.map((names, i) => (i ? section(names, 'lower') : section(names, 'upper', POWER))).join('')}</div>
    ${spare(card._layout, card._kiosk.info)}
    <div id="panel" hidden></div>
  </div></div>`;
};
