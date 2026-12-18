import { u } from './units.js';

export const SHARED = `
:host { display: block; height: 100%; }
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }
:host([panel]) .kiosk { aspect-ratio: auto; border-radius: 0; height: calc(100vh - var(--header-height, 56px)); height: calc(100dvh - var(--header-height, 56px)); }
button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
button svg { display: block; }
.slider { position: relative; height: ${u(30)}; cursor: pointer; touch-action: pan-y; }
.msg { padding: ${u(24)}; text-align: center; opacity: .75; }
.cover:not([data-pic=""]) { font-size: 0; }
.rooms::-webkit-scrollbar { display: none; }
.waking .r-link { animation: pulse 1s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .4; } }
.r-name:disabled { color: inherit; cursor: default; }
.r-bars { flex: none; display: none; align-items: flex-end; gap: ${u(3)}; height: ${u(12)}; }
.r-bars i:nth-child(2) { animation-duration: .6s; animation-delay: -.3s; } .r-bars i:nth-child(3) { animation-duration: .75s; animation-delay: -.5s; }
@keyframes bars { from { transform: scaleY(.25); } to { transform: scaleY(1); } }
.active .r-bars { display: flex; }
.poweroff .r-name { opacity: .5; }
.r-track { min-width: 0; }
.seek > .viz, .seek > .slider { grid-area: 1 / 1; }
.viz canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.seek:not(.wave) .viz, .seek.wave .slider { visibility: hidden; pointer-events: none; }
.slider.live { pointer-events: none; } .slider.live .knob { display: none; }
.radio #shuffleBtn, .radio #repeatBtn, .radio #prevBtn, .noskip #nextBtn { opacity: .45; pointer-events: none; }
.stack { display: inline-grid; justify-items: center; }
.stack > span { grid-area: 1 / 1; visibility: hidden; white-space: nowrap; }
.stack > span.on { visibility: visible; }
.eq-status { display: none; }
.media[data-view="info"] .back, .media[data-view="library"]:not(:has(.opened, .searching)) .back { opacity: .4; pointer-events: none; }
.pages > * { grid-area: 1 / 1; min-height: 0; }
.lbar { flex: 1; min-height: 0; display: flex; }
.ltop::-webkit-scrollbar { display: none; }
.lsearch input::-webkit-search-cancel-button { display: none; }
.crumb, .tiles { display: none; }
.crumb-back { display: none; }
.crumb-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tiles::-webkit-scrollbar { display: none; }
.tiles .msg { flex: 1; }
.t-name, .t-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tacts { position: absolute; right: ${u(6)}; bottom: ${u(6)}; }
.tmore:not(.added) svg { fill: none; }
.sfilt { flex: none; display: flex; gap: ${u(8)}; padding: ${u(12)} ${u(14)} ${u(4)}; overflow-x: auto; scrollbar-width: none; }
.sres { flex: 1; min-height: 0; overflow-y: auto; padding: 0 ${u(14)}; scrollbar-width: none; }
.srow { display: flex; align-items: center; gap: ${u(12)}; }
.s-text { flex: 1; min-width: 0; }
.s-name, .s-artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.s-src.none { display: none; }
.sres .srow > * { grid-row: 1 / 3; }
.sres .srow > .s-src { grid-area: 1 / 3; justify-self: end; }
.sres .srow > .s-src.none + .s-time { grid-row: 1 / 3; }
.qlist::-webkit-scrollbar { display: none; }
.qrow .s-art { display: none; }
.qrow.past { opacity: .5; } .qrow.na { opacity: .35; } .qrow.gone { opacity: 0; transform: translateX(${u(40)}); }
.qrow.cur .q-grip { opacity: 1; }
.qrow.cur .q-grip svg { display: none; }
.spare:not(.big) { display: none; }
.i-host, .info-wrap { height: 100%; }
.i-host:not([hidden]) ~ .i-empty { display: none; }
.i-empty { height: 100%; display: grid; place-items: center; opacity: .6; }
.i-close { display: none; }
.info-col::-webkit-scrollbar { display: none; }
.big .info-wrap { gap: ${u(40)}; padding: ${u(16)} ${u(60)} ${u(16)} ${u(16)}; }
.big .info-art { height: ${u(460)}; }
.info-tabs { display: flex; flex-wrap: wrap; gap: ${u(6)}; margin: ${u(12)} 0; }
.big .i-title { font-size: ${u(42)}; } .big .info-body { font-size: ${u(28)}; }
.amenu button:active, .amenu button:focus-visible { background: #b98d6744; outline: none; }
`;
