import { P, svg } from '../../../core/maestro-core.js';
import { maSvg } from '../../../player/const.js';
import { u } from './units.js';

export const saverHtml = `
  <div class="saver" id="saver">
    <div class="sv-time"><div class="sv-clock"></div><span class="sv-half"></span></div>
    <div class="sv-date"></div>
    <div class="sv-weather" hidden><ha-state-icon class="sv-icon"></ha-state-icon><div><div class="sv-temp"></div><div class="sv-sky"></div></div></div>
    <div class="sv-now" hidden>
      <div class="sv-art"></div>
      <div class="sv-text"><div class="sv-title"></div><div class="sv-sub"></div></div>
      <div class="sv-keys">
        <button class="sv-prev">${maSvg('prev')}</button><button class="sv-play"></button><button class="sv-next">${maSvg('next')}</button>
        <hr><button class="sv-mute">${svg(P.volume)}</button>
      </div>
      <div class="sv-more"></div>
      <div class="sv-bar"><span class="sv-pos"></span><div class="slider sv-line"><div class="rail"><div class="fill"></div></div><div class="knob"></div></div><span class="sv-dur"></span></div>
    </div>
  </div>`;

export const SAVER = `
.saver {
  grid-area: 2 / 1 / 4 / -1; position: absolute; inset: 0; z-index: 4; overflow: hidden; border-radius: ${u(22)}; cursor: pointer; color: #17110c;
  font-family: 'Noto Serif', 'Iowan Old Style', 'Times New Roman', serif; font-variant-numeric: lining-nums; background: linear-gradient(#f9e9d2b8, #f3d9b8a8);
  -webkit-backdrop-filter: blur(${u(34)}) saturate(1.15); backdrop-filter: blur(${u(34)}) saturate(1.15);
  box-shadow: inset 0 0 0 ${u(2)} #815338, inset 0 0 0 ${u(5)} #fff0d3, inset 0 0 0 ${u(7)} #81533899;
  visibility: hidden; opacity: 0; transition: opacity .4s, visibility 0s .4s;
}
.saving .saver { visibility: visible; opacity: 1; transition: opacity .4s; }
.saving .reel, .saving .r-bars i { animation-play-state: paused; }
.sv-time { position: absolute; left: ${u(62)}; top: ${u(44)}; display: flex; align-items: baseline; gap: ${u(18)}; }
.sv-clock { font: ${u(300)} / 1 'MAestro Clock', Georgia, serif; white-space: nowrap; }
.sv-half { font-size: ${u(40)}; }
.sv-date { position: absolute; left: ${u(78)}; top: ${u(352)}; font-size: ${u(42)}; line-height: 1.2; }
.sv-weather { position: absolute; right: ${u(74)}; top: ${u(84)}; display: flex; align-items: center; gap: ${u(30)}; }
.sv-icon { --mdc-icon-size: ${u(150)}; color: var(--coral); }
.sv-temp { font: ${u(150)} / 1 'MAestro Clock', Georgia, serif; white-space: nowrap; }
.sv-sky { margin-top: ${u(8)}; padding-left: ${u(8)}; font-size: ${u(34)}; }
.sv-now { position: absolute; left: ${u(62)}; right: ${u(62)}; bottom: ${u(36)}; display: grid; grid-template: auto auto auto / ${u(176)} minmax(0, 1fr) auto; column-gap: ${u(26)}; align-items: center; cursor: default; }
.sv-art { grid-row: 1 / 3; width: ${u(176)}; height: ${u(176)}; display: grid; place-items: center; border-radius: ${u(12)}; background: #c9a27c center / cover no-repeat; box-shadow: 0 ${u(5)} ${u(14)} #5a321a66; }
.sv-art svg { width: ${u(64)}; height: ${u(64)}; fill: currentColor; opacity: .5; }
.sv-text { grid-column: 2 / 4; min-width: 0; }
.sv-title, .sv-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.25; }
.sv-title { font-size: ${u(44)}; } .sv-sub { font-size: ${u(27)}; opacity: .62; }
.sv-keys { display: flex; align-items: center; gap: ${u(22)}; }
.sv-keys button { flex: none; display: grid; place-items: center; width: ${u(76)}; height: ${u(76)}; }
.sv-keys svg { width: ${u(36)}; height: ${u(36)}; fill: currentColor; stroke: currentColor; stroke-width: 1.4; stroke-linejoin: round; stroke-linecap: round; }
.sv-keys .sv-play { width: ${u(86)}; height: ${u(86)}; border-radius: 50%; color: #fff6e6; background: var(--coral); }
.sv-keys .sv-mute svg { width: ${u(46)}; height: ${u(46)}; stroke: none; } .sv-keys .sv-mute.muted { color: var(--coral); }
.sv-keys hr { width: 1px; height: ${u(46)}; margin: 0; border: 0; background: currentColor; opacity: .35; }
.sv-keys button:active { transform: scale(.93); }
.sv-more { display: flex; justify-content: flex-end; gap: ${u(14)}; }
.sv-more button { display: flex; align-items: center; gap: ${u(12)}; height: ${u(62)}; padding: 0 ${u(26)}; border-radius: ${u(31)}; font-size: ${u(25)}; background: #fbe9cfcc; box-shadow: 0 ${u(3)} ${u(8)} #5a321a55; }
.sv-more i { width: ${u(13)}; height: ${u(13)}; border-radius: 50%; background: var(--coral); }
.sv-bar { grid-column: 1 / -1; display: flex; align-items: center; gap: ${u(20)}; margin-top: ${u(26)}; font-size: ${u(22)}; font-variant-numeric: lining-nums tabular-nums; }
.sv-line { flex: 1; height: ${u(44)}; }
.sv-line .rail { height: ${u(4)}; margin-top: ${u(-2)}; background: #17110c55; box-shadow: none; }
.sv-line .fill { background: var(--coral); }
.sv-line .knob { width: ${u(24)}; height: ${u(24)}; border-radius: 50%; background: var(--coral); }
`;
