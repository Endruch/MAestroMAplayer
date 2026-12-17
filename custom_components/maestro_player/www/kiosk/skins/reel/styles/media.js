import { image } from '../assets.js';
import { u } from '../units.js';

const BOXES = 6;
const SHELF = 7;
const GAP = 1;
const DARK = [1, 2, 4, 5, 6];
const BOLTS = ['left', 'right'].flatMap((x) => ['top', 'bottom'].map((y) => `${image('screw')} ${x} ${u(4)} ${y} ${u(4)} / ${u(11)} no-repeat`)).join(', ');

export const MEDIA = `
.upper { flex: 385 1 0; } .lower { flex: 460 1 0; }
.right.flip .upper { flex-grow: 460; } .right.flip .lower { flex-grow: 385; }
.right.even > * { flex-grow: 1; }
.media { display: flex; flex-direction: column; gap: ${u(10)}; }
.media nav { position: relative; z-index: 1; flex: none; display: flex; gap: ${u(6)}; }
.tab {
  flex: none; display: grid; place-items: center; height: ${u(40)}; padding: 0 ${u(14)}; border: 0 solid transparent; white-space: nowrap;
  border-image: ${image('key')} 30 fill / ${u(13)} stretch; font-size: ${u(17)}; font-weight: 800; letter-spacing: .02em;
}
.tab.on, .tab:active { border-image-source: ${image('key-down')}; color: var(--cream); }
.tab svg { width: ${u(22)}; height: ${u(22)}; fill: currentColor; }
.media nav .back { width: ${u(48)}; padding: 0; }
.media nav.solo { height: ${u(40)}; pointer-events: none; }
.solo .back { pointer-events: auto; }
.media[data-view="info"] .back, .media[data-view="library"]:not(:has(.opened, .searching)) .back { opacity: .4; pointer-events: none; }
.media:not(:has(.opened, .searching)) .solo .back { display: none; }
.pages { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.pages > * { grid-area: 1 / 1; min-height: 0; }
.media:not([data-view="library"]) .shelf, .media:not([data-view="library"]) .shelf *, .media:not([data-view="playlist"]) .clipboard, .media:not([data-view="playlist"]) .clipboard *, .media:not([data-view="info"]) .i-page { visibility: hidden; }
.cover { display: grid; place-items: center; align-self: center; justify-self: center; height: 100%; max-width: 100%; aspect-ratio: 1; border-radius: ${u(8)}; background: #6b4630 center / cover no-repeat; box-shadow: 0 ${u(6)} ${u(14)} #2a140899; color: #f6e8c899; }
.cover:not([data-pic=""]) { font-size: 0; }

.upper:has(> .power:not([hidden])) { --power: ${u(92)}; }
.upper > .power { position: absolute; z-index: 3; top: ${u(-9)}; right: ${u(2)}; width: ${u(46)}; height: ${u(46)}; margin: 0; }
.power::before { content: ''; position: absolute; inset: 0; background: ${image('power-off')} center / contain no-repeat; filter: drop-shadow(0 ${u(2)} ${u(3)} #0009); }
.power.on::before { background-image: ${image('power-on')}; }
.power.pending::before { animation: pulse 1s ease-in-out infinite; } .power:active::before { scale: .93; }
.upper[data-view="library"] > .power { top: ${u(-22)}; right: ${u(-22)}; width: ${u(72)}; height: ${u(72)}; background: ${BOLTS}, ${image('plate')} center / 100% 100% no-repeat; }
.upper[data-view="library"] > .power::before { inset: ${u(8)}; }
.upper[data-view="library"] > .power::after { content: ''; position: absolute; inset: 0 100% 0 auto; width: var(--gap); background: ${image('plank-v')} 0 ${u(-200)} / 100% auto repeat-y; }
.upper[data-view="info"]:not(:has(nav)) > .pages { margin-right: calc(var(--power, 0px) * .6); }
.big > .power { display: none; }

.media[data-view="library"]:not(.big) { border-image: none; }
.media[data-view="library"]:not(.big)::after { right: calc(var(--power, 0px) - ${u(22)}); bottom: auto; height: ${u(72)}; }
.media[data-view="library"]:not(.big) .pages::before { content: ''; position: absolute; box-sizing: border-box; inset: ${u(-22)} calc(var(--power, 0px) - ${u(22)}) auto ${u(-22)}; height: ${u(72)}; border: ${u(22)} solid transparent; border-image: ${image('plate')} 48 fill / ${u(22)} stretch; }
.media[data-view="library"]:not(.big) .pages::after { content: ''; position: absolute; inset: ${u(50)} ${u(-22)} auto; height: var(--gap); background: ${image('plank')} ${u(-500)} 0 / auto 100% repeat-x; }
.shelf { margin: ${u(38)} ${u(-16)} ${u(-16)}; }
.libcol { height: 100%; display: flex; flex-direction: column; overflow: hidden; color: var(--cream); background: linear-gradient(#0b0402d9, #1c0c04b3), ${image('wood')} center / cover; box-shadow: inset 0 ${u(5)} ${u(10)} #000d; }
.lbar { flex: 1; min-height: 0; display: flex; }
.ltop { flex: 1; min-width: 0; display: flex; align-items: flex-end; justify-content: safe center; gap: ${u(GAP)}; padding: ${u(5)} ${u(3)} 0; overflow-x: auto; scrollbar-width: none; }
.ltop::-webkit-scrollbar { display: none; }
.lsearch { position: absolute; top: ${u(-6)}; right: calc(var(--power, 0px) - ${u(2)}); width: calc(${u(190)} - var(--power, 0px) * .9); height: ${u(40)}; display: flex; align-items: center; gap: ${u(8)}; padding: 0 ${u(12)} 0 ${u(42)}; border: 0 solid transparent; border-image: ${image('search')} 44 44 44 150 fill / ${u(12)} ${u(12)} ${u(12)} ${u(41)} stretch; color: var(--amber); }
.solo ~ .pages .lsearch { left: ${u(-2)}; width: auto; }
.media:has(.opened, .searching) .solo ~ .pages .lsearch { left: ${u(56)}; }
.lsearch > svg { display: none; }
.lsearch input { flex: 1; min-width: 0; text-overflow: ellipsis; border: 0; outline: 0; background: none; color: inherit; font: ${u(19)} / 1.3 'MAestro Tube', Georgia, serif; text-shadow: 0 0 ${u(6)} #ff8a1ecc; user-select: text; -webkit-user-select: text; }
.lsearch input::placeholder { color: inherit; opacity: .6; }
.lsearch input::-webkit-search-cancel-button { display: none; }
.lclear { flex: none; } .lclear svg { width: ${u(22)}; height: ${u(22)}; fill: currentColor; }
.wtab {
  flex: none; width: calc((100% - ${u(GAP * (SHELF - 1))}) / ${SHELF}); height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; place-items: start center; gap: ${u(8)}; padding: ${u(34)} 0 ${u(20)}; color: var(--cream);
  font: 900 ${u(25)} / 1 'Arial Black', 'Helvetica Neue', Arial, sans-serif; letter-spacing: .02em; text-transform: uppercase;
  background: center / 100% 100% no-repeat; filter: drop-shadow(${u(3)} 0 ${u(3)} #000a); transition: translate .2s;
}
.wtab::after { content: 'OPEN\\A REEL\\A TAPE'; font: 700 ${u(11)} / 1.2 'Helvetica Neue', Arial, sans-serif; letter-spacing: .06em; text-align: center; white-space: pre; opacity: .85; }
.wtab span { writing-mode: vertical-rl; max-height: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 1px 1px #0006; }
.wtab:active { translate: 0 ${u(-10)}; }
${Array.from({ length: BOXES }, (_, i) => `.wtab:nth-of-type(${BOXES}n + ${i + 1}) { background-image: ${image(`box-${i + 1}`)};${DARK.includes(i + 1) ? '' : ' color: var(--ink);'} }`).join('\n')}
.crumb, .tiles { display: none; }
.opened .lbar { flex: 0 0 0; padding: 0; background: none; } .opened .ltop { padding: 0; } .opened .wtab { display: none; }
.opened .crumb { flex: none; display: flex; align-items: center; gap: ${u(10)}; padding: ${u(10)} ${u(14)} 0; font-size: ${u(18)}; font-weight: 700; }
.crumb-back { display: none; }
.crumb-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opened .tiles { flex: 1; min-height: 0; display: flex; align-items: center; gap: ${u(14)}; padding: ${u(8)} ${u(14)}; overflow-x: auto; scrollbar-width: none; }
.tiles::-webkit-scrollbar { display: none; }
.tiles .msg { flex: 1; }
.tile { flex: none; width: var(--tile, ${u(130)}); cursor: pointer; }
.tile .cover { position: relative; width: 100%; height: auto; border-radius: ${u(4)}; box-shadow: 0 ${u(4)} ${u(10)} #000b, inset 0 0 0 1px #ffe9c444; }
.cover > svg { width: ${u(44)}; height: ${u(44)}; fill: currentColor; opacity: .6; }
.tile.artist .cover { border-radius: 50%; }
.t-name, .t-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.t-name { margin-top: ${u(6)}; font-size: ${u(16)}; font-weight: 700; } .t-sub { font-size: ${u(13)}; opacity: .7; }
.tacts { position: absolute; right: ${u(6)}; bottom: ${u(6)}; }
.tadd, .s-btn { width: ${u(38)}; height: ${u(38)}; display: grid; place-items: center; border-radius: 50%; color: var(--cream); background: #2a150dcc; box-shadow: inset 0 0 0 1px #ffe9c488; }
.tadd svg, .s-btn svg { width: ${u(22)}; height: ${u(22)}; fill: currentColor; }
.tmore:not(.added) svg { fill: none; }
.searching .lbar { flex: 0 0 0; padding: 0; background: none; } .searching .ltop { padding: 0; } .searching .wtab, .searching .crumb, .searching .tiles { display: none !important; }
.sfilt { flex: none; display: flex; gap: ${u(8)}; padding: ${u(12)} ${u(14)} ${u(4)}; overflow-x: auto; scrollbar-width: none; }
.schip { flex: none; height: ${u(34)}; padding: 0 ${u(14)}; border-radius: ${u(17)}; font-size: ${u(15)}; font-weight: 600; box-shadow: inset 0 0 0 1px #ffe9c477; }
.schip.on { color: var(--ink); background: var(--amber); }
.sres { flex: 1; min-height: 0; overflow-y: auto; padding: 0 ${u(14)}; scrollbar-width: none; }
.srow { display: flex; align-items: center; gap: ${u(12)}; }
.sres .srow { display: grid; grid-template: ${u(25)} ${u(20)} / auto minmax(0, 1fr) auto auto auto; align-content: center; gap: 0 ${u(10)}; height: ${u(58)}; border-bottom: 1px solid #ffe9c42e; }
.s-art { flex: none; width: ${u(42)}; height: ${u(42)}; display: grid; place-items: center; border-radius: ${u(4)}; background: #6b4630 center / cover no-repeat; }
.s-art svg { width: ${u(22)}; height: ${u(22)}; fill: currentColor; opacity: .6; }
.s-text { flex: 1; min-width: 0; }
.s-name, .s-artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.s-name { font-size: ${u(18)}; font-weight: 600; } .s-artist { font-size: ${u(14)}; opacity: .7; }
.s-src { flex: 0 1 auto; max-width: ${u(90)}; padding: ${u(2)} ${u(8)}; border: 1px solid #ffe9c466; border-radius: ${u(10)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: ${u(13)}; opacity: .8; }
.s-src.none { display: none; }
.sres .srow > * { grid-row: 1 / 3; }
.sres .srow > .s-src { grid-area: 1 / 3; justify-self: end; }
.sres .srow > .s-time { grid-area: 2 / 3; justify-self: end; font-size: ${u(14)}; }
.sres .srow > .s-src.none + .s-time { grid-row: 1 / 3; }
.s-time { flex: none; font-size: ${u(16)}; font-variant-numeric: tabular-nums; }
.s-play { color: var(--ink); background: var(--amber); }
`;

export const PLAYLIST = `
.clipboard { position: relative; margin-top: ${u(14)}; padding: ${u(40)} ${u(10)} ${u(10)} ${u(36)}; border: ${u(16)} solid transparent; border-image: ${image('page')} 34 110 150 100 fill / ${u(16)} ${u(53)} ${u(72)} ${u(48)} stretch; filter: drop-shadow(0 ${u(4)} ${u(5)} #2a1408aa); }
.clip { position: absolute; z-index: 2; left: 50%; top: ${u(-42)}; width: ${u(150)}; aspect-ratio: 220 / 135; translate: -50% 0; background: ${image('clip')} center / contain no-repeat; filter: drop-shadow(0 ${u(4)} ${u(3)} #0009); pointer-events: none; }
.media[data-view="playlist"]:not(:has(nav)) { border-image: none; background: ${image('board')} 0 0 / ${u(350)} auto border-box; }
.media[data-view="playlist"]:not(:has(nav))::after { z-index: 0; background: none; filter: none; box-shadow: inset 0 0 ${u(14)} #2a1004b0; }
.media[data-view="playlist"]:not(:has(nav)) .pages { position: relative; z-index: 1; margin: ${u(-12)} ${u(-15)}; }
.media[data-view="playlist"]:not(:has(nav)) .clipboard { margin-top: ${u(18)}; padding: ${u(10)} ${u(22)} ${u(10)} ${u(30)}; }
.upper[data-view="playlist"]:not(:has(nav)) .clipboard { margin-top: ${u(38)}; }
.media[data-view="playlist"]:not(:has(nav)) .clip { top: ${u(-85)}; width: ${u(160)}; }
.queue { --row: ${u(46)}; position: relative; height: 100%; color: var(--pen); font-family: 'MAestro Notebook', 'Segoe Print', cursive; }
.qlist { position: relative; height: 100%; height: round(down, 100%, var(--row)); overflow-y: auto; scrollbar-width: none; counter-reset: row; }
.qlist::-webkit-scrollbar { display: none; }
.qrow { position: relative; height: var(--row); padding: 0 ${u(4)}; cursor: pointer; counter-increment: row; transition: opacity .18s, transform .15s; }
.qrow .s-art { display: none; }
.qrow .s-text { display: flex; align-items: baseline; gap: ${u(10)}; }
.qrow .s-text::before { content: counter(row) '.'; flex: none; width: ${u(34)}; font-size: ${u(26)}; }
.qrow .s-name { font-size: ${u(26)}; font-weight: 400; line-height: var(--row); }
.qrow .s-artist { display: none; }
.qrow .s-time { font-size: ${u(22)}; }
.qrow.past { opacity: .5; } .qrow.na { opacity: .35; } .qrow.gone { opacity: 0; transform: translateX(${u(40)}); }
.qrow.cur { cursor: default; }
.qrow.cur .s-name { text-decoration: underline 1px; text-underline-offset: ${u(6)}; }
.qrow.drag { z-index: 2; transition: none; background: #fff4dc; box-shadow: 0 ${u(6)} ${u(16)} #5a321a66; }
.q-grip { flex: none; width: ${u(24)}; height: var(--row); display: grid; place-items: center; cursor: grab; touch-action: none; opacity: .45; }
.q-grip.off { cursor: default; } .q-grip svg { width: ${u(20)}; height: ${u(20)}; fill: currentColor; }
.qrow.cur .q-grip { opacity: 1; }
.qrow.cur .q-grip svg { display: none; }
.qrow.cur .q-grip::before { content: ''; width: ${u(18)}; height: ${u(21)}; background: ${image('mark')} center / contain no-repeat; }
.q-btn { flex: none; width: ${u(32)}; height: ${u(38)}; display: grid; place-items: center; }
.q-btn.off { visibility: hidden; } .q-btn svg { width: ${u(22)}; height: ${u(22)}; fill: currentColor; }
.q-fav svg { display: none; }
.q-fav::before { content: ''; width: ${u(26)}; height: ${u(24)}; background: ${image('heart')} center / contain no-repeat; }
.q-fav.on::before { background-image: ${image('heart-on')}; }
.q-del { opacity: .55; }
`;

export const INFO = `
.spare:not(.big) { display: none; }
.media.big { position: absolute; grid-area: auto; inset: 0; z-index: 5; }
.deck:has(.media.big) .bed { visibility: hidden; }
.big nav { display: none; } .media.big .i-page { visibility: visible; } .media.big .shelf, .media.big .shelf *, .media.big .clipboard, .media.big .clipboard * { visibility: hidden; }
.i-host, .info-wrap { height: 100%; }
.i-host:not([hidden]) ~ .i-empty { display: none; }
.i-empty { height: 100%; display: grid; place-items: center; opacity: .6; }
.i-close { display: none; }
.big .i-close { position: absolute; top: 0; right: 0; width: ${u(56)}; height: ${u(56)}; display: grid; place-items: center; }
.i-close svg { width: ${u(32)}; height: ${u(32)}; fill: currentColor; }
.info-wrap { display: flex; gap: ${u(18)}; }
.info-art { flex: none; align-self: flex-start; height: min(${u(190)}, 100%); aspect-ratio: 1; border-radius: ${u(6)}; background: #6b4630 center / cover no-repeat; box-shadow: 0 ${u(5)} ${u(12)} #2a140899; }
.info-col { position: relative; flex: 1; min-width: 0; padding-bottom: ${u(24)}; overflow-y: auto; scrollbar-width: none; -webkit-mask-image: linear-gradient(#000 calc(100% - ${u(36)}), transparent); mask-image: linear-gradient(#000 calc(100% - ${u(36)}), transparent); }
.info-col::-webkit-scrollbar { display: none; }
.big .info-wrap { gap: ${u(40)}; padding: ${u(16)} ${u(60)} ${u(16)} ${u(16)}; }
.big .info-art { height: ${u(460)}; }
.i-title { font-size: ${u(25)}; font-weight: 800; } .i-meta { margin-top: ${u(4)}; opacity: .7; }
.info-tabs { display: flex; flex-wrap: wrap; gap: ${u(6)}; margin: ${u(12)} 0; }
.info-tabs .tab { height: ${u(34)}; font-size: ${u(15)}; }
.big .i-title { font-size: ${u(42)}; } .big .info-body { font-size: ${u(28)}; }
.info-body { font-size: ${u(18)}; font-weight: 500; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.ly { opacity: .45; cursor: pointer; transition: opacity .25s; } .ly.cur { opacity: 1; font-weight: 800; }
.chips { display: flex; flex-wrap: wrap; gap: ${u(6)}; margin-top: ${u(12)}; } .chip { padding: ${u(3)} ${u(12)}; border-radius: 99px; font-size: ${u(15)}; background: #2a140822; }
.links { margin-top: ${u(12)}; } .links a { margin-right: ${u(14)}; color: #7a2e10; }
.amenu { position: absolute; z-index: 30; min-width: ${u(250)}; padding: ${u(8)}; border-radius: ${u(10)}; color: var(--ink); background: #f3e4c4; border: 1px solid #9b6b48; box-shadow: 0 ${u(12)} ${u(32)} #2a150d99; font-size: ${u(18)}; }
.amenu button { display: flex; align-items: center; gap: ${u(12)}; width: 100%; padding: ${u(12)} ${u(14)}; border-radius: ${u(8)}; text-align: left; white-space: nowrap; }
.amenu button:active, .amenu button:focus-visible { background: #b98d6744; outline: none; }
.amenu svg { width: ${u(24)}; height: ${u(24)}; fill: currentColor; }
`;
