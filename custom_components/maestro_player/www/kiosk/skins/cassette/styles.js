import { image } from './assets.js';
import { PORTRAIT } from './portrait.js';
import { u, VOLUME } from './units.js';

const BASE = `
:host { display: block; height: 100%; }
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }
.kiosk {
  position: relative; width: 100%; min-height: 100%; aspect-ratio: 1680 / 945; container-type: size; overflow: hidden;
  border-radius: var(--ha-card-border-radius, 12px); user-select: none; -webkit-user-select: none;
}
:host([panel]) .kiosk { aspect-ratio: auto; border-radius: 0; height: calc(100vh - var(--header-height, 56px)); height: calc(100dvh - var(--header-height, 56px)); }
.kiosk > * {
  --u: min(100cqw / 1680, 100cqh / 945);
  --tape: clamp(${u(480)}, (100cqh - ${u(632)}) * 1532 / 896 + ${u(12)}, ${u(640)});
  --side: ${u(15)}; --top: max(${u(12)}, (100cqh - 80cqw) / 2); --bottom: max(${u(18)}, (100cqh - 80cqw) / 2);
  --ink: #351d12; --teal: #087563; --mint: #60d0b2; --coral: #e2552f; --cream: #f6e7cd;
}
.deck {
  position: absolute; inset: 0; display: grid; gap: ${u(11)}; padding: var(--top) var(--side) var(--bottom);
  grid-template: ${u(48)} minmax(0, var(--upper, 385fr)) minmax(0, var(--lower, 460fr)) / minmax(0, 500fr) calc(var(--tape) + ${u(36)}) minmax(0, 515fr);
  color: var(--ink); font-size: ${u(19)}; line-height: 1.2;
  background: linear-gradient(#fff3d366, #fffae00a 33%, #c7814212 66%, #fffbe520), ${image('metal')} 0 0 / ${u(560)};
}
.deck.even { --upper: 1fr; --lower: 1fr; }
.deck.flip { --upper: 460fr; --lower: 385fr; }
.upper { grid-area: 2 / 3; } .lower { grid-area: 3 / 3; }
button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
button svg { display: block; }
header { grid-column: 1 / -1; display: flex; align-items: center; gap: ${u(22)}; padding: 0 ${u(34)}; font-size: ${u(18)}; font-weight: 600; letter-spacing: .2em; white-space: nowrap; }
header hr { flex: 1; height: ${u(3)}; margin: 0; border: 0; background: linear-gradient(#815338 60%, #fff0d3 60%); }
.key.power svg { width: ${u(32)}; height: ${u(32)}; fill: currentColor; stroke: none; }
header .power { flex: none; width: ${u(92)}; height: ${u(58)}; color: #8a6a52; }
.power.on { padding-bottom: ${u(7)}; color: var(--teal); background-image: ${image('key')}; } header .power:active { padding-bottom: 0; background-image: ${image('key-down')}; } .power.pending svg { animation: pulse 1s ease-in-out infinite; }
.logo { display: flex; gap: ${u(5)}; font: italic 900 ${u(52)} / 1 Georgia, serif; letter-spacing: -.05em; }
.logo i { width: ${u(13)}; height: ${u(38)}; align-self: center; background: #683b24; transform: skewX(-24deg); }
.logo i:nth-of-type(1) { margin-left: ${u(16)}; }
.logo i:nth-of-type(2) { background: #ce502e; }
.logo i:nth-of-type(3) { background: #008472; }
.screw { position: absolute; width: ${u(22)}; height: ${u(24)}; background: ${image('screw')} center / contain no-repeat; }
.tl, .tr { top: calc(var(--top) - ${u(2)}); } .bl, .br { bottom: calc(var(--bottom) - ${u(15)}); }
.tl { left: calc(var(--side) - ${u(8)}); } .tr { right: calc(var(--side) - ${u(8)}); transform: rotate(35deg); }
.bl { left: calc(var(--side) - ${u(10)}); transform: rotate(20deg); } .br { right: calc(var(--side) - ${u(10)}); }
.plate { position: relative; min-width: 0; min-height: 0; border: ${u(26)} solid transparent; border-image: ${image('frame')} 96 / ${u(26)}; }
.plate::before { content: ''; position: absolute; inset: ${u(-20)}; z-index: -1; border-radius: ${u(20)}; background: #fff2ce30; }
.plate { z-index: 0; }
.plate > * { margin-left: ${u(-8)}; margin-right: ${u(-8)}; }
.slider { position: relative; height: ${u(30)}; cursor: pointer; touch-action: pan-y; }
.rail { position: absolute; left: 0; right: 0; top: 50%; height: ${u(8)}; margin-top: ${u(-4)}; border-radius: ${u(4)}; overflow: hidden; background: #b98d67; box-shadow: inset 0 1px 2px #5a321a99; }
.fill { height: 100%; width: 0; border-radius: inherit; background: linear-gradient(#0aa588, #067a66); }
.knob { position: absolute; top: 50%; left: 0; width: ${u(24)}; height: ${u(25)}; margin: ${u(-12)} 0 0 ${u(-12)}; background: ${image('thumb')} center / contain no-repeat; }
.msg { padding: ${u(24)}; text-align: center; opacity: .75; }
.na .strip, .na .keys, .na .dsp { opacity: .4; pointer-events: none; }
`;

const LEFT = `
.left { grid-area: 2 / 1 / 4 / 2; display: flex; flex-direction: column; gap: ${u(10)}; }
.left.short { align-self: end; height: ${u(VOLUME)}; justify-content: center; }
.short .master { padding: 0; border: 0; box-shadow: none; }
.side:not(.big) { grid-area: 2 / 1 / 4 / 2; margin-bottom: ${u(VOLUME + 11)}; }
.cover { display: grid; place-items: center; align-self: center; aspect-ratio: 1; border-radius: ${u(14)}; background: #c9a27c center / cover no-repeat; box-shadow: 0 ${u(6)} ${u(16)} #5a321a80; color: #351d1299; }
.cover:not([data-pic=""]) { font-size: 0; }
.rooms { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: ${u(9)}; overflow-y: auto; scrollbar-width: none; }
.rooms::-webkit-scrollbar { display: none; }
.room {
  position: relative; flex: none; display: grid; grid-template: ${u(44)} auto / ${u(42)} ${u(128)} ${u(26)} minmax(0, 1fr) ${u(46)}; align-items: center;
  column-gap: ${u(10)}; padding: ${u(9)} ${u(18)} ${u(19)} ${u(16)}; border: 0 solid transparent;
  border-image: ${image('room')} 30 36 46 36 fill / ${u(18)} ${u(21)} ${u(27)} ${u(21)};
}
.r-link { width: ${u(42)}; height: ${u(42)}; background: center / contain no-repeat; transition: transform .1s; }
.r-link:active { transform: scale(.93); }
.r-link.main { background-image: ${image('room-main')}; }
.r-link.linked { background-image: ${image('room-linked')}; }
.r-link.join { background-image: ${image('room-join')}; }
.waking .r-link { animation: pulse 1s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .4; } }
.r-name { height: 100%; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: ${u(3)}; min-width: 0; font-size: ${u(20)}; font-weight: 700; text-align: left; }
.r-name:disabled { color: inherit; cursor: default; }
.r-pct { text-align: right; font-size: ${u(18)}; font-weight: 700; font-variant-numeric: tabular-nums; }
.r-name > span:first-child { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.r-bars { flex: none; display: none; align-items: flex-end; gap: ${u(3)}; height: ${u(12)}; }
.r-bars i { width: ${u(5)}; height: 100%; border-radius: ${u(2)}; background: var(--teal); transform-origin: 50% 100%; animation: bars .9s ease-in-out infinite alternate; }
.r-bars i:nth-child(2) { animation-duration: .6s; animation-delay: -.3s; } .r-bars i:nth-child(3) { animation-duration: .75s; animation-delay: -.5s; }
@keyframes bars { from { transform: scaleY(.25); } to { transform: scaleY(1); } }
.room.active { border-radius: ${u(16)}; box-shadow: inset 0 0 0 ${u(3)} #0a9a80, inset 0 0 ${u(22)} #0aa58866; }
.active .r-bars { display: flex; }
.active .r-name, .active .r-pct { color: var(--teal); }
.room.switched { grid-template-columns: ${u(42)} ${u(124)} ${u(26)} minmax(0, 1fr) ${u(44)} ${u(30)}; column-gap: ${u(9)}; }
.r-power { position: relative; display: grid; place-items: center; width: ${u(30)}; height: ${u(30)}; color: #8a6a52; }
.r-power::after { content: ''; position: absolute; inset: ${u(-7)} ${u(-6)}; }
.r-power.on { color: var(--teal); }
.r-power svg { width: ${u(25)}; height: ${u(25)}; fill: currentColor; }
.poweroff .r-mute, .poweroff .r-vol, .poweroff .r-pct, .poweroff .r-now { opacity: .3; pointer-events: none; }
.poweroff .r-name { opacity: .5; }
.r-mute svg { width: ${u(24)}; height: ${u(24)}; fill: currentColor; }
.r-mute[data-muted="true"], .m-mute.muted { color: var(--coral); }
.r-vol { margin: 0 ${u(10)}; }
.r-now { grid-column: 2 / -1; display: grid; grid-template-columns: auto auto minmax(0, 1fr); align-items: center; gap: ${u(11)}; margin-top: ${u(3)}; padding: ${u(5)} ${u(8)}; border-radius: ${u(14)}; background: #81533826; box-shadow: inset 0 1px 3px #5a321a40; }
.r-play, .r-next { position: relative; display: grid; place-items: center; width: ${u(33)}; height: ${u(33)}; border-radius: 50%; border: 1px solid #9b6b48; background: linear-gradient(#fff5db, #f0d1ad 50%, #dcb188); box-shadow: 0 1px 2px #5a321a77; }
.r-play::after, .r-next::after { content: ''; position: absolute; inset: ${u(-10)} ${u(-5)}; }
.r-play { color: var(--cream); border-color: #004a40; background: linear-gradient(#329881, #087563 50%, #005045); }
.r-play svg, .r-next svg { width: ${u(19)}; height: ${u(19)}; fill: currentColor; }
.r-play:active, .r-next:active { transform: scale(.93); }
.r-track { min-width: 0; }
.r-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: ${u(16)}; font-weight: 600; }
.r-seek { height: ${u(20)}; margin: 0 ${u(8)}; }
.master { flex: none; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: ${u(6)}; padding-top: ${u(10)}; border-top: 1px solid #8153388c; box-shadow: inset 0 1px #fff0d3; }
.m-keys { display: flex; flex-direction: column; gap: ${u(9)}; }
.m-keys #settingsBtn, #infoBtn:has(+ #settingsBtn[hidden]) { margin-top: auto; }
.m-keys .key svg { width: ${u(32)}; height: ${u(32)}; fill: currentColor; stroke: none; }
.m-mute.key.muted { padding-bottom: 0; background-image: ${image('key-down')}; }
.dial { position: relative; margin: 0 auto; width: ${u(262)}; height: ${u(250)}; }
.scale { position: absolute; left: 0; top: 0; width: ${u(262)}; height: ${u(262)}; overflow: visible; }
.scale path { fill: none; stroke: var(--ink); stroke-width: 1.4; }
.scale .arc { stroke: #0a8a74; stroke-width: 5; stroke-dasharray: calc(var(--level, 0) * 100) 200; }
.disc { position: absolute; left: ${u(30)}; top: ${u(30)}; width: ${u(202)}; height: ${u(202)}; border-radius: 50%; cursor: grab; touch-action: none; background: ${image('knob')} center / contain; box-shadow: 0 ${u(10)} ${u(18)} #3c1f0d80; outline: none; }
.disc:focus-visible { box-shadow: 0 0 0 ${u(4)} var(--teal); }
.disc i { position: absolute; inset: 0; transform: rotate(calc(-135deg + 270deg * var(--level, 0))); }
.disc i::before { content: ''; position: absolute; left: 50%; top: 11%; width: ${u(8)}; height: ${u(34)}; margin-left: ${u(-4)}; border-radius: ${u(4)}; background: linear-gradient(90deg, #1c0c05, #4a2a18); box-shadow: 0 1px #fff2d6aa; }
.step { position: absolute; bottom: ${u(-6)}; width: ${u(48)}; height: ${u(48)}; font-size: ${u(36)}; font-weight: 600; line-height: 1; }
.step.down { left: ${u(-22)}; } .step.up { right: ${u(-22)}; }
`;

const OFF = `
.off .dial, .off .m-mute, .off #infoBtn, .off .center > *, .off .media > * { opacity: .35; pointer-events: none; }
.off .reel, .off .r-bars i { animation-play-state: paused; }
`;

const CENTER = `
.center { grid-area: 2 / 2 / 4 / 3; display: flex; flex-direction: column; gap: ${u(9)}; }
.window { flex: none; margin-top: ${u(-12)}; padding: ${u(6)}; border-radius: ${u(26)}; background: linear-gradient(#1d0e07, #3a2216 50%, #29140c); box-shadow: inset 0 ${u(4)} ${u(14)} #000c, 0 1px #fff1d3; }
.tape { position: relative; width: 100%; aspect-ratio: 1532 / 896; container-type: size; background: ${image('tape')} center / 100% 100%; }
.label { position: absolute; left: 9.535%; top: 8.395%; width: 64.066%; height: 19.023%; display: flex; flex-direction: column; justify-content: center; font-family: 'MAestro Hand', cursive; color: #3a1a12; transform: rotate(-.6deg); }
.title, .artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 2cqw; }
.title { font-size: calc(10.871cqh * var(--fit, 1)); line-height: 1.22; }
.artist { font-size: 5.435cqh; line-height: 1.25; opacity: .85; }
.byline { display: flex; align-items: center; min-width: 0; }
.byline .artist { flex: 0 1 auto; min-width: 0; }
.srcname { flex: 0 1 auto; min-width: 0; max-width: 34cqw; padding: .35cqh 1.6cqw; border: 1px solid #3a1a1280; border-radius: 4cqh; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 3.5cqh / 1.25 Roboto, sans-serif; opacity: .85; }
.reel { position: absolute; top: 33.259%; width: 17.429%; aspect-ratio: 1; background: ${image('reel-l')} center / contain; animation: spin 5s linear infinite paused; }
.reel.l { left: 21.671%; } .reel.r { left: 61.031%; background-image: ${image('reel-r')}; }
.playing .reel { animation-play-state: running; }
.saving .reel, .saving .r-bars i { animation-play-state: paused; }
@keyframes spin { to { transform: rotate(-360deg); } }
.meters { flex: none; display: flex; justify-content: space-between; gap: ${u(16)}; }
.vu { position: relative; flex: 0 1 ${u(268)}; aspect-ratio: 720 / 342; background: ${image('vu-off')} center / 100% 100%; }
.vu::before { content: ''; position: absolute; inset: 0; background: ${image('vu-on')} center / 100% 100%; opacity: 0; transition: opacity .5s; }
.playing .vu::before { opacity: 1; }
.glass { position: absolute; inset: 10% 6% 17.5%; overflow: hidden; }
.needle { position: absolute; left: 50%; bottom: -49.8%; width: ${u(2.4)}; height: 115%; margin-left: ${u(-1.2)}; background: linear-gradient(90deg, #120a08, #3a2a24); transform-origin: 50% 100%; transform: rotate(calc(-55deg + 92deg * var(--level, 0))); }
.strip { flex: none; display: flex; align-items: center; gap: ${u(10)}; height: ${u(74)}; }
.counter { flex: none; width: ${u(120)}; height: ${u(56)}; display: grid; grid-template-columns: repeat(4, 1fr); align-items: center; padding: 0 ${u(12)}; background: ${image('counter')} center / 100% 100%; color: var(--cream); text-align: center; }
.counter b { font: 500 ${u(26)} / 1 ui-monospace, 'Roboto Mono', monospace; text-shadow: 0 ${u(2)} ${u(3)} #000; }
.seek { flex: 1; min-width: 0; height: 100%; display: grid; grid-template: minmax(0, 1fr) ${u(21)} / 100%; padding: ${u(10)} ${u(20)} ${u(8)}; color: var(--cream); background: ${image('display')} center / 100% 100%; }
.seek > .viz, .seek > .slider { grid-area: 1 / 1; }
.viz { position: relative; cursor: pointer; touch-action: pan-y; }
.viz canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.seek .slider { align-self: center; }
.seek .rail { background: #7d5a42; } .seek .fill { background: var(--mint); }
.seek:not(.wave) .viz, .seek.wave .slider { visibility: hidden; pointer-events: none; }
.slider.live { pointer-events: none; } .slider.live .knob { display: none; }
.times { display: flex; justify-content: space-between; font-size: ${u(17)}; line-height: ${u(21)}; font-variant-numeric: tabular-nums; }
.keys { flex: none; display: flex; align-items: center; justify-content: space-between; gap: ${u(5)}; height: ${u(74)}; }
.keys .key { flex: 0 1 ${u(82)}; width: auto; }
.key { display: grid; place-items: center; width: ${u(82)}; height: ${u(64)}; padding-bottom: ${u(7)}; background: ${image('key')} center / 100% 100%; }
.key:active, .key.on { padding-bottom: 0; background-image: ${image('key-down')}; }
.key svg { width: ${u(27)}; height: ${u(27)}; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.key.on { color: var(--teal); }
.key.fav.on { color: var(--coral); } .key.fav.on svg { fill: currentColor; }
.keys .key[hidden] { display: grid !important; opacity: .45; pointer-events: none; }
.radio #shuffleBtn, .radio #repeatBtn, .radio #prevBtn, .noskip #nextBtn { opacity: .45; pointer-events: none; }
.play { flex: none; display: grid; place-items: center; width: ${u(78)}; height: ${u(80)}; color: var(--cream); background: ${image('play')} center / 100% 100%; }
.play:active, .playing .play { background-image: ${image('play-down')}; }
.play svg { width: ${u(34)}; height: ${u(34)}; fill: currentColor; stroke: currentColor; stroke-width: 1; stroke-linejoin: round; }
.dsp { flex: 1 1 0; min-height: 0; margin-bottom: ${u(-12)}; }
.eq { position: relative; height: 100%; display: flex; flex-direction: column; gap: ${u(6)}; }
.eq-bar { flex: none; display: flex; align-items: center; gap: ${u(7)}; }
.pill, .tab, .preset { flex: none; white-space: nowrap; height: ${u(38)}; padding: 0 ${u(14)}; border: 1px solid #9b6b48; border-radius: ${u(19)}; background: linear-gradient(#fff5db, #f0d1ad 50%, #dcb188); font-size: ${u(17)}; font-weight: 700; box-shadow: 0 1px 2px #5a321a66; }
.pill.on, .tab.on { color: var(--cream); border-color: #004a40; background: linear-gradient(#329881, #087563 50%, #005045); }
.preset { flex: 1 1 0; min-width: 0; justify-content: space-between; display: flex; align-items: center; padding: 0 ${u(4)}; }
.preset .btn { width: ${u(34)}; height: ${u(34)}; display: grid; place-items: center; }
.preset svg { width: ${u(24)}; height: ${u(24)}; fill: currentColor; }
.stack { display: inline-grid; justify-items: center; }
.stack > span { grid-area: 1 / 1; visibility: hidden; white-space: nowrap; }
.stack > span.on { visibility: visible; }
.eq-status { display: none; }
.eq-status.failed { position: absolute; inset: auto 0 0; z-index: 1; display: block; padding: ${u(7)} ${u(14)}; border-radius: ${u(10)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; color: var(--cream); background: #a5371cf2; font-size: ${u(17)}; text-align: center; }
.eq-bands { position: relative; flex: 1; min-height: 0; display: flex; padding: ${u(8)} ${u(14)}; color: var(--cream); background: ${image('eq')} center / 100% 100%; }
.eq-bands canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.band { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; }
.bv, .bf { font-size: ${u(15)}; line-height: ${u(20)}; font-variant-numeric: tabular-nums; }
.bv { opacity: .7; }
.vs { position: relative; flex: 1; width: ${u(40)}; cursor: pointer; touch-action: none; }
.vrail, .vfill { position: absolute; left: 50%; width: ${u(6)}; margin-left: ${u(-3)}; border-radius: ${u(3)}; }
.vrail { top: 0; bottom: 0; background: #7d5f4a; }
.vfill { background: var(--mint); }
.vknob { position: absolute; left: 50%; width: ${u(32)}; height: ${u(13)}; margin: ${u(-6.5)} 0 0 ${u(-16)}; border-radius: ${u(5)}; background: linear-gradient(#7fe0c6, #35a488); box-shadow: 0 1px 3px #000a; }
.eq.disabled .eq-bands { filter: saturate(.3) brightness(.85); }
`;

const LIBRARY = `
.media { display: flex; flex-direction: column; gap: ${u(12)}; }
.media nav { flex: none; display: flex; gap: ${u(6)}; margin-top: ${u(-8)}; }
.media nav .pill, .tab { height: ${u(46)}; padding: 0 ${u(11)}; border-radius: ${u(23)}; font-size: ${u(20)}; }
.media nav .back { width: ${u(54)}; padding: 0; display: grid; place-items: center; }
.back svg { width: ${u(26)}; height: ${u(26)}; fill: currentColor; }
.media[data-view="info"] .back, .media[data-view="library"]:not(:has(.opened, .searching)) .back { opacity: .4; pointer-events: none; }
.pages { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); margin-bottom: ${u(-12)}; }
.pages > * { grid-area: 1 / 1; min-height: 0; }
.media:not([data-view="library"]) .shelf, .media:not([data-view="library"]) .shelf *, .media:not([data-view="playlist"]) .queue, .media:not([data-view="playlist"]) .queue *, .media:not([data-view="info"]) .i-page { visibility: hidden; }
.libcol { height: 100%; display: flex; flex-direction: column; border-radius: ${u(14)}; overflow: hidden; color: var(--cream); background: linear-gradient(#1d0e07, #482c1d 50%, #29140c); box-shadow: inset 0 ${u(4)} ${u(14)} #000c, 0 1px #fff1d3; }
.lbar { flex: 1; min-height: 0; display: flex; }
.ltop { flex: 1; min-width: 0; display: flex; gap: ${u(7)}; padding: ${u(12)} ${u(14)}; overflow-x: auto; scrollbar-width: none; }
.ltop::-webkit-scrollbar { display: none; }
.lsearch { position: absolute; top: ${u(-8)}; right: 0; width: ${u(148)}; height: ${u(46)}; display: flex; align-items: center; gap: ${u(10)}; padding: 0 ${u(16)}; border-radius: ${u(23)}; border: 1px solid #9b6b48; color: var(--ink); background: #fff3da; box-shadow: inset 0 ${u(2)} ${u(5)} #5a321a55; }
.media nav.solo { height: ${u(46)}; }
.solo ~ .pages .lsearch { left: ${u(-8)}; right: ${u(-8)}; width: auto; }
.media:not(:has(.opened, .searching)) .solo .back { display: none; } .media:has(.opened, .searching) .solo ~ .pages .lsearch { left: ${u(54)}; }
.lsearch svg { flex: none; width: ${u(22)}; height: ${u(22)}; fill: currentColor; }
.lsearch input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: inherit; font: inherit; user-select: text; -webkit-user-select: text; }
.lsearch input::placeholder { color: inherit; opacity: .55; }
.lsearch input::-webkit-search-cancel-button { display: none; }
.wtab { flex: 1 0 ${u(54)}; max-width: ${u(64)}; min-height: 0; display: grid; place-items: center; padding: ${u(26)} 0; color: var(--ink); font-size: ${u(21)}; font-weight: 700; background: center / 100% 100% no-repeat; transition: transform .2s; }
.wtab span { writing-mode: vertical-rl; transform: rotate(180deg); max-height: 80%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wtab:active { transform: translateY(${u(-8)}); }
${[1, 2, 3, 4, 5].map((n) => `.wtab:nth-of-type(5n + ${n}) { background-image: ${image(`spine-${n}`)}; }`).join('\n')}
.wtab:nth-of-type(5n + 4) { color: var(--cream); }
.crumb, .tiles { display: none; }
.opened .lbar { flex: 0 0 0; } .opened .ltop { padding: 0; } .opened .wtab { display: none; }
.opened .crumb { flex: none; display: flex; align-items: center; gap: ${u(10)}; padding: ${u(10)} ${u(14)} 0; font-size: ${u(20)}; font-weight: 700; }
.crumb-back { display: none; }
.crumb-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opened .tiles { flex: 1; min-height: 0; display: flex; align-items: center; gap: ${u(16)}; padding: ${u(8)} ${u(16)}; overflow-x: auto; scrollbar-width: none; }
.tiles::-webkit-scrollbar { display: none; }
.tiles .msg { flex: 1; }
.tile { flex: none; width: var(--tile, ${u(158)}); cursor: pointer; }
.cover { position: relative; width: 100%; aspect-ratio: 1; display: grid; place-items: center; border-radius: ${u(8)}; background: #6b4630 center / cover no-repeat; box-shadow: 0 ${u(4)} ${u(10)} #0009, inset 0 0 0 1px #ffe9c455; }
.cover > svg { width: ${u(48)}; height: ${u(48)}; fill: currentColor; opacity: .6; }
.artist .cover { border-radius: 50%; }
.t-name, .t-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.t-name { margin-top: ${u(8)}; font-size: ${u(18)}; font-weight: 700; } .t-sub { font-size: ${u(15)}; opacity: .7; }
.tacts { position: absolute; right: ${u(6)}; bottom: ${u(6)}; }
.tadd, .s-btn { width: ${u(42)}; height: ${u(42)}; display: grid; place-items: center; border-radius: 50%; color: var(--cream); background: #2a150dcc; box-shadow: inset 0 0 0 1px #ffe9c488; }
.tadd svg, .s-btn svg { width: ${u(25)}; height: ${u(25)}; fill: currentColor; }
.tmore:not(.added) svg { fill: none; }
.searching .lbar { flex: 0 0 0; } .searching .ltop { padding: 0; } .searching .wtab, .searching .crumb, .searching .tiles { display: none !important; }
.sfilt { flex: none; display: flex; gap: ${u(8)}; padding: ${u(12)} ${u(14)} ${u(4)}; overflow-x: auto; scrollbar-width: none; }
.schip { flex: none; height: ${u(36)}; padding: 0 ${u(16)}; border-radius: ${u(18)}; font-size: ${u(16)}; font-weight: 600; box-shadow: inset 0 0 0 1px #ffe9c477; }
.schip.on { background: var(--teal); }
.sres { flex: 1; min-height: 0; overflow-y: auto; padding: 0 ${u(14)}; scrollbar-width: none; }
.srow { display: flex; align-items: center; gap: ${u(12)}; }
.sres .srow { display: grid; grid-template: ${u(27)} ${u(22)} / auto minmax(0, 1fr) auto auto auto; align-content: center; gap: 0 ${u(10)}; height: ${u(62)}; border-bottom: 1px solid #ffe9c42e; }
.s-art { flex: none; width: ${u(46)}; height: ${u(46)}; display: grid; place-items: center; border-radius: ${u(6)}; background: #6b4630 center / cover no-repeat; }
.s-art svg { width: ${u(24)}; height: ${u(24)}; fill: currentColor; opacity: .6; }
.s-text { flex: 1; min-width: 0; }
.s-name, .s-artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.s-name { font-size: ${u(20)}; font-weight: 600; } .s-artist { font-size: ${u(15)}; opacity: .7; }
.s-src { flex: 0 1 auto; max-width: ${u(96)}; padding: ${u(2)} ${u(9)}; border: 1px solid #ffe9c466; border-radius: ${u(12)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: ${u(14)}; opacity: .8; }
.s-src.none { display: none; }
.sres .srow > * { grid-row: 1 / 3; }
.sres .srow > .s-src { grid-area: 1 / 3; justify-self: end; }
.sres .srow > .s-time { grid-area: 2 / 3; justify-self: end; font-size: ${u(16)}; }
.sres .srow > .s-src.none + .s-time { grid-row: 1 / 3; }
.s-time { flex: none; font-size: ${u(18)}; font-variant-numeric: tabular-nums; }
.s-play { background: var(--teal); }
`;

const QUEUE = `
.media[data-view="playlist"]:not(:has(nav)) .pages { margin-top: ${u(-12)}; }
.queue { --row: ${u(56)}; position: relative; }
.queue::after { content: ''; position: absolute; left: ${u(44)}; top: 0; bottom: 0; width: 1px; background: #d8573f99; pointer-events: none; }
.qlist { position: relative; height: 100%; overflow-y: auto; scrollbar-width: none; counter-reset: row; background: repeating-linear-gradient(transparent 0 calc(var(--row) - 1px), #8a6a528c calc(var(--row) - 1px) var(--row)) local; }
.qlist::-webkit-scrollbar { display: none; }
.qrow { position: relative; height: var(--row); padding: 0 ${u(8)} 0 ${u(10)}; cursor: pointer; counter-increment: row; transition: opacity .18s, transform .15s; }
.qrow .s-art { display: none; }
.qrow .s-text::before { content: counter(row) '.'; float: left; width: ${u(36)}; font-size: ${u(20)}; line-height: ${u(24)}; font-variant-numeric: tabular-nums; }
.qrow .s-text { margin-left: ${u(14)}; }
.qrow.past { opacity: .5; } .qrow.na { opacity: .35; } .qrow.gone { opacity: 0; transform: translateX(${u(40)}); }
.qrow.cur { cursor: default; background: #4fb397a6; } .qrow.cur .s-name { font-weight: 800; }
.qrow.drag { z-index: 2; transition: none; background: #ffeccb; box-shadow: 0 ${u(6)} ${u(16)} #5a321a66; }
.q-grip { flex: none; width: ${u(28)}; height: var(--row); display: grid; place-items: center; cursor: grab; touch-action: none; opacity: .5; }
.q-grip.off { cursor: default; } .q-grip svg { width: ${u(24)}; height: ${u(24)}; fill: currentColor; }
.qrow.cur .q-grip { opacity: 1; }
.qrow.cur .q-grip svg { display: none; }
.qrow.cur .q-grip::before { content: ''; width: ${u(22)}; height: ${u(22)}; background: linear-gradient(var(--ink) 0 0) 0 100% / 22% 60% no-repeat, linear-gradient(var(--ink) 0 0) 50% 100% / 22% 100% no-repeat, linear-gradient(var(--ink) 0 0) 100% 100% / 22% 40% no-repeat; }
.q-btn { flex: none; width: ${u(42)}; height: ${u(42)}; display: grid; place-items: center; }
.q-btn.off { visibility: hidden; } .q-btn svg { width: ${u(25)}; height: ${u(25)}; fill: currentColor; }
.q-del { opacity: .6; } .q-fav.on { color: var(--coral); }
`;

const INFO = `
.spare:not(.big) { display: none; }
.media.big { position: absolute; inset: 0; grid-area: 2 / 1 / 4 / -1; z-index: 5; }
.big nav { display: none; } .media.big .i-page { visibility: visible; } .media.big .shelf, .media.big .shelf *, .media.big .queue, .media.big .queue * { visibility: hidden; }
.media.big::before { background: ${image('metal')} 0 0 / ${u(560)}; }
.i-host, .info-wrap { height: 100%; }
.i-host:not([hidden]) ~ .i-empty { display: none; }
.i-empty { height: 100%; display: grid; place-items: center; opacity: .6; }
.i-close { display: none; }
.big .i-close { position: absolute; top: ${u(-6)}; right: 0; width: ${u(60)}; height: ${u(60)}; display: grid; place-items: center; }
.i-close svg { width: ${u(34)}; height: ${u(34)}; fill: currentColor; }
.info-wrap { display: flex; gap: ${u(22)}; }
.info-art { flex: none; align-self: flex-start; height: min(${u(210)}, 100%); aspect-ratio: 1; border-radius: ${u(12)}; background: #c9a27c center / cover no-repeat; box-shadow: 0 ${u(5)} ${u(14)} #5a321a80; }
.info-col { position: relative; flex: 1; padding-bottom: ${u(24)}; -webkit-mask-image: linear-gradient(#000 calc(100% - ${u(36)}), transparent); mask-image: linear-gradient(#000 calc(100% - ${u(36)}), transparent); min-width: 0; overflow-y: auto; scrollbar-width: none; }
.info-col::-webkit-scrollbar { display: none; }
.big .info-wrap { gap: ${u(40)}; padding: ${u(16)} ${u(60)} ${u(16)} ${u(16)}; }
.big .info-art { height: ${u(460)}; }
.i-title { font-size: ${u(27)}; font-weight: 800; } .i-meta { margin-top: ${u(4)}; opacity: .7; }
.info-tabs { display: flex; flex-wrap: wrap; gap: ${u(6)}; margin: ${u(12)} 0; }
.big .i-title { font-size: ${u(42)}; } .big .info-body { font-size: ${u(28)}; }
.info-body { font-size: ${u(20)}; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.ly { opacity: .45; cursor: pointer; transition: opacity .25s; } .ly.cur { opacity: 1; font-weight: 700; }
.chips { display: flex; flex-wrap: wrap; gap: ${u(6)}; margin-top: ${u(12)}; } .chip { padding: ${u(3)} ${u(12)}; border-radius: 99px; font-size: ${u(16)}; background: #b98d6755; }
.links { margin-top: ${u(12)}; } .links a { margin-right: ${u(14)}; color: var(--teal); }
.amenu { position: absolute; z-index: 30; min-width: ${u(260)}; padding: ${u(8)}; border-radius: ${u(14)}; color: var(--ink); background: #f8e6c8; border: 1px solid #9b6b48; box-shadow: 0 ${u(12)} ${u(32)} #2a150d99; font-size: ${u(20)}; }
.amenu button { display: flex; align-items: center; gap: ${u(12)}; width: 100%; padding: ${u(13)} ${u(14)}; border-radius: ${u(9)}; text-align: left; white-space: nowrap; }
.amenu button:active, .amenu button:focus-visible { background: #b98d6744; outline: none; }
.amenu svg { width: ${u(26)}; height: ${u(26)}; fill: currentColor; }
`;

const STYLE = BASE + LEFT + CENTER + LIBRARY + QUEUE + INFO + OFF;

export const style = (orientation) => STYLE + PORTRAIT[orientation];
