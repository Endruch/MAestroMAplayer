import { image } from '../assets.js';
import { u } from '../units.js';
import { GEOMETRY } from '../reels.js';
import { DIAL, dialScale } from '../scales.js';

const { width: W, height: H, radius: R, guide: G } = GEOMETRY;

const b = (n) => `calc(var(--b) * ${n})`;

export const CENTER = `
.deck-plate { flex: 1 1 0; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: ${u(8)}; }
.mech { align-self: stretch; flex: 1 1 0; min-height: 0; margin-top: ${u(-24)}; container-type: size; }
.bed { --b: calc(min(100cqw, 100cqh * ${W} / ${H}) / ${W}); position: relative; width: ${b(W)}; height: ${b(H)}; margin: 0 auto; }
.path { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.tape { fill: none; stroke: #9c4f1e; stroke-width: 3.4; stroke-linejoin: round; filter: drop-shadow(0 1.5px 1px #2a1207aa); }
.guide { position: absolute; width: ${((G * 2) / W) * 100}%; aspect-ratio: 1; translate: -50% -50%; background: ${image('guide')} center / contain no-repeat; filter: drop-shadow(0 ${b(3)} ${b(3)} #0009); }
.reel { position: absolute; z-index: 2; width: ${((R * 2) / W) * 100}%; aspect-ratio: 1; translate: -50% -50%; }
.reel::before { content: ''; position: absolute; inset: 1% -2% -5% 2%; border-radius: 50%; background: radial-gradient(closest-side, #1a0802a0 82%, #1a080200); }
.r::before { inset: 0 -2% -4% 2%; background: radial-gradient(closest-side, #0000 88%, #1a080280 91%, #1a080200); }
.spin { position: absolute; inset: 0; will-change: rotate; }
.mount, .pack, .flange { position: absolute; inset: 0; background: center / contain no-repeat; }
.mount { inset: 31%; background-image: ${image('mount')}; filter: drop-shadow(0 ${b(3)} ${b(4)} #000a); }
.pack { background-image: ${image('pack')}; scale: .4; }
.l .flange { background-image: ${image('flange-l')}; }
.r .flange { background-image: ${image('flange-r')}; opacity: .72; }
.head { position: absolute; z-index: 1; width: ${(384 / W) * 100}%; aspect-ratio: 1645 / 625; translate: -50% -50%; display: grid; grid-template-columns: 1fr auto 1fr; align-content: start; align-items: center; padding: 5.2% 4.8% 0; background: ${image('head')} center / 100% 100% no-repeat; filter: drop-shadow(0 ${b(4)} ${b(5)} #0009); }
.logo { grid-column: 2; touch-action: none; -webkit-touch-callout: none; }
.counter { flex: none; display: flex; gap: ${b(2)}; padding: ${b(6)} ${b(10)}; background: ${image('window')} center / 100% 100% no-repeat; }
.counter b { width: ${b(20)}; padding: ${b(3)} 0; border-radius: ${b(2)}; background: linear-gradient(#000, #2a2a2a 45%, #111); color: var(--cream); font: 600 ${b(21)} / 1 ui-monospace, 'Roboto Mono', monospace; text-align: center; box-shadow: inset 0 ${b(3)} ${b(3)} #000c; }
.lamp { grid-column: 3; justify-self: center; width: ${b(28)}; height: ${b(28)}; border-radius: 50%; background: ${image('red-off')} center / contain no-repeat; }
.power.on { background-image: ${image('red-on')}; } .power.pending { animation: pulse 1s ease-in-out infinite; }
.power:active { scale: .93; }
.meters { position: relative; flex: none; display: flex; width: min(100%, ${u(560)}); aspect-ratio: 1000 / 177; padding: 1.6% 1.4%; gap: 2.8%; background: ${image('vu-off')} center / 100% 100% no-repeat; }
.meters::before { content: ''; position: absolute; inset: 0; background: ${image('vu-on')} center / 100% 100% no-repeat; opacity: 0; transition: opacity .6s; }
.playing .meters::before { opacity: 1; }
.vu { position: relative; flex: 1; }
.glass { position: absolute; inset: 6% 3% 7%; overflow: hidden; border-radius: ${u(4)}; }
.needle { position: absolute; left: 50%; bottom: -16%; width: 38%; aspect-ratio: 320 / 22; translate: -6.3% 50%; transform-origin: 6.3% 50%; rotate: calc(-152deg + 124deg * var(--level, 0)); background: ${image('needle')} center / 100% 100% no-repeat; }
.saving .spin { will-change: auto; }

.tube-plate { position: relative; flex: none; height: ${u(160)}; padding: 0 ${u(139)}; }
.tube-plate::before, .tube-plate::after { content: ''; position: absolute; inset: 0; border: solid transparent; border-width: 0 ${u(139)}; border-image: ${image('screen-off')} 0 208 fill / 0 ${u(139)} stretch; }
.tube-plate::after { border-image-source: ${image('screen-on')}; opacity: 0; transition: opacity 1.2s; }
.playing .tube-plate::after { opacity: 1; }
.tube-glass { position: relative; z-index: 1; height: 100%; display: flex; align-items: center; gap: ${u(6)}; color: var(--amber); }
.readout { flex: 1; min-width: 0; display: grid; grid-template-rows: ${u(48)} ${u(28)} ${u(30)}; align-content: center; padding: 0 ${u(8)}; text-shadow: 0 0 ${u(6)} #ff8a1ecc, 0 0 ${u(16)} #ff6a0066; }
.title, .artist { margin: ${u(-8)} ${u(-14)}; padding: ${u(8)} ${u(14)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.title::before { content: ''; display: inline-block; height: ${u(38)}; }
.title { align-self: start; font: ${u(40)} / 1 'MAestro Tube', Georgia, serif; font-size: calc(${u(40)} * var(--fit, 1)); color: #ffd47e; }
.byline { display: flex; align-items: center; gap: ${u(12)}; min-width: 0; }
.artist { flex: 0 1 auto; min-width: 0; font: ${u(22)} / 1.25 'MAestro Tube', Georgia, serif; }
.srcname { flex: 0 1 auto; min-width: 0; max-width: 40%; padding: 0 ${u(8)}; border: 1px solid #ffb64888; border-radius: ${u(10)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: ${u(13)}; opacity: .85; }
.seek { display: grid; grid-template: ${u(26)} / minmax(0, 1fr) ${u(124)}; align-items: center; gap: ${u(14)}; }
.seek > .viz, .seek > .slider { grid-area: 1 / 1; }
.viz { position: relative; height: 100%; cursor: pointer; touch-action: pan-y; }
.viz canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.seek:not(.wave) .viz, .seek.wave .slider { visibility: hidden; pointer-events: none; }
.seek .slider { height: ${u(26)}; }
.seek .rail { height: ${u(10)}; container-type: inline-size; background: ${image('track')} center / 100% 100% no-repeat; }
.seek .fill { overflow: hidden; }
.seek .fill::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 100cqw; background: ${image('progress')} left center / 100% 100% no-repeat; }
.seek .knob { width: ${u(24)}; height: ${u(24)}; background: ${image('thumb')} center / contain no-repeat; filter: drop-shadow(0 0 ${u(5)} #ff8a1e); }
.times { display: flex; justify-content: flex-end; gap: ${u(6)}; font: ${u(20)} / 1 'MAestro Tube', Georgia, serif; font-variant-numeric: tabular-nums; white-space: nowrap; }
.times i { font-style: normal; opacity: .7; }
.fav { display: none !important; }

.controls { flex: none; height: ${u(150)}; display: flex; align-items: center; justify-content: space-between; gap: ${u(12)}; }
.keys { flex: none; display: flex; align-items: center; gap: ${u(5)}; }
.round { position: relative; flex: none; display: grid; place-items: center; width: ${u(74)}; aspect-ratio: 170 / 173; background: ${image('round')} center / contain no-repeat; filter: drop-shadow(0 ${u(4)} ${u(4)} #0008); }
.round.small { width: ${u(48)}; }
.round svg { width: 40%; height: 40%; fill: none; stroke: var(--ink); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.round:active, .round.small.on { background-image: ${image('round-down')}; }
.round.small.on svg, .round.small:active svg { stroke: var(--cream); }
.prev { background-image: ${image('prev')}; } .prev:active { background-image: ${image('prev-down')}; }
.next { background-image: ${image('next')}; } .next:active { background-image: ${image('next-down')}; }
.play { background-image: ${image('play')}; } .play:active { background-image: ${image('play-down')}; }
.playing .play { background-image: ${image('pause-down')}; }
.prev svg, .next svg, .play svg { display: none; }
.keys [hidden] { display: grid !important; opacity: .45; pointer-events: none; }
.radio #shuffleBtn, .radio #repeatBtn, .radio #prevBtn, .noskip #nextBtn { opacity: .45; pointer-events: none; }
.dial { flex: none; display: grid; grid-template: 100% / auto ${u(DIAL.width)}; align-items: center; gap: ${u(6)}; height: ${u(DIAL.height)}; padding-left: ${u(16)}; border-left: 1px solid #4a2e1a; --level: 0; }
.dial-label { width: min-content; font-size: ${u(17)}; font-weight: 700; letter-spacing: .02em; line-height: 1.2; text-align: left; text-transform: uppercase; }
.scale { grid-area: 1 / 2; height: 100%; background: ${dialScale()} center / 100% 100% no-repeat; }
.disc { position: relative; grid-area: 1 / 2; place-self: start center; width: ${u(DIAL.knob)}; height: ${u(DIAL.knob)}; margin-top: ${u(DIAL.y - DIAL.knob / 2)}; border-radius: 50%; cursor: grab; touch-action: none; outline: none; background: ${image('volume')} center / contain no-repeat; box-shadow: 0 ${u(4)} ${u(8)} ${u(1)} #1a0802b0; }
.disc:focus-visible { box-shadow: 0 0 0 ${u(3)} var(--glow); }
.disc i { position: absolute; inset: 0; rotate: calc(${DIAL.sweep}deg * (var(--level, 0) - .5)); }
.disc i::before { content: ''; position: absolute; left: calc(50% - ${u(1.5)}); top: 5%; width: ${u(3)}; height: 36%; border-radius: ${u(1.5)}; background: #e0140c; box-shadow: 0 0 ${u(1)} #5a0000; }
.m-keys { flex: none; display: flex; flex-direction: column; gap: ${u(6)}; }
.key { display: grid; place-items: center; width: ${u(46)}; height: ${u(34)}; border: 0 solid transparent; border-image: ${image('key')} 30 fill / ${u(12)} stretch; }
.key:active, .key.on, .m-mute.muted { border-image-source: ${image('key-down')}; color: var(--cream); }
.m-mute.muted { color: #ff8a6a; }
.key svg { width: ${u(20)}; height: ${u(20)}; fill: currentColor; }
.m-keys [hidden] { display: grid !important; visibility: hidden; }
`;
