import { svg, esc } from '../../../core/maestro-core.js';
import { TEXT, BACK_P, CLOSE_P } from '../../../player/const.js';
import { TEXT as KIOSK, SETTINGS_P } from '../../const.js';

const TABS = { info: esc(KIOSK.info), library: esc(TEXT.library), playlist: esc(TEXT.queue) };

const PAGES = {
  cover: `<div class="cover" id="cover">${esc(TEXT.nothing)}</div>`,
  info: `<div class="i-page"><div class="i-host" id="infoInline" hidden></div><div class="i-empty">${esc(TEXT.nothing)}</div></div>`,
  library: '<div class="shelf" id="libInline"></div>',
  playlist: '<div class="queue" id="queueInline"></div>',
};

const onlyInfo = (names) => String(names) === 'info';

export const SCREWS = '<i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>';

export const VU = '<div class="vu"><div class="glass"><i class="needle"></i></div></div>';

export const COUNTER = '<div class="counter" id="counter"><b>0</b><b>0</b><b>0</b><b>0</b></div>';

export const ROOMS = '<div class="rooms" id="roomList"></div>';

export const DSP = '<div class="dsp" id="dspInline"></div>';

export const TRACK = `<div class="title" id="title"></div>
        <div class="byline"><div class="artist" id="artist"></div><span class="srcname" id="srcName" hidden></span></div>`;

export const SETTINGS = `<button class="key" id="settingsBtn" aria-label="${esc(KIOSK.settings)}" title="${esc(KIOSK.settings)}">${svg(SETTINGS_P)}</button>`;

export const seek = (divider = '') => `
        <div class="seek" id="seek">
          <div class="viz" id="wave"><canvas id="viz"></canvas></div>
          <div class="slider" id="progress"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div>
          <div class="times"><span id="pos">0:00</span>${divider}<span id="dur">0:00</span></div>
        </div>`;

export const balance = ([top, bottom]) => {
  if (onlyInfo(top)) return '';
  return onlyInfo(bottom) ? 'flip' : 'even';
};

export const mediaSection = ({ tab, pages = {} }) => {
  const views = { ...PAGES, ...pages };
  const back = `<button class="${tab} back" aria-label="${esc(TEXT.back)}">${svg(BACK_P)}</button>`;
  const nav = (names) => {
    const lead = names.includes('library') ? back : '';
    if (names.length === 1) return lead && `<nav class="solo">${lead}</nav>`;
    return `<nav>${lead}${names.map((name) => `<button class="${tab}" data-show="${name}">${TABS[name]}</button>`).join('')}</nav>`;
  };
  return (names, cls, extra = '') => {
    const info = names.includes('info');
    return `
    <section class="plate media ${cls}" data-view="${names[0]}"${info ? ' id="infoBox"' : ''}>
      ${nav(names)}
      <div class="pages">${names.map((name) => views[name]).join('')}</div>${info ? `
      <button class="i-close" id="infoClose" aria-label="${esc(TEXT.close)}">${svg(CLOSE_P)}</button>` : ''}${extra}
    </section>`;
  };
};

export const spare = (section, { left, right }, info) => (info && left !== 'info' && !right.flat().includes('info') ? section(['info'], 'spare') : '');
