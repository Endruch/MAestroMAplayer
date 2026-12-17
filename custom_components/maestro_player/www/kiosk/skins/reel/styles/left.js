import { image } from '../assets.js';
import { u } from '../units.js';
import { FADER, FADER_WIDTH, faderScale } from '../scales.js';

const SPAN = FADER_WIDTH - FADER.left - FADER.right;
const part = (n) => `${((n / SPAN) * 100).toFixed(3)}%`;

export const LEFT = `
.rooms-plate, .side { flex: 1 1 0; display: flex; flex-direction: column; }
.eq-plate { flex: none; display: flex; flex-direction: column; }
.rooms { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: none; }
.rooms::-webkit-scrollbar { display: none; }
.room {
  position: relative; flex: none; display: grid; grid-template-columns: ${u(30)} ${u(72)} minmax(0, 1fr) auto ${u(30)}; grid-template-rows: ${u(64)}; grid-auto-rows: ${u(40)};
  align-items: center; align-content: center; gap: ${u(8)} ${u(6)}; padding: ${u(8)} 0; border-bottom: 1px solid #5a3a2266; box-shadow: 0 1px #fff4;
}
.room:last-child { border-bottom: 0; box-shadow: none; }
.r-name { grid-area: 1 / 1 / 2 / 3; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: ${u(4)}; min-width: 0; height: 100%; font-size: ${u(16)}; font-weight: 700; line-height: 1.1; text-align: left; }
.room:not(:has(.r-now:not([hidden]))) .r-name { grid-column: 2 / 3; }
.r-name:disabled { color: inherit; cursor: default; }
.r-name > span:first-child { max-width: 100%; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.r-pct { display: none; }
.r-power { grid-area: 1 / 4; position: relative; display: grid; place-items: center; width: ${u(30)}; height: ${u(30)}; color: #7a5a40; }
.r-power.on { color: var(--red); }
.r-power svg { width: ${u(22)}; height: ${u(22)}; fill: currentColor; }
.r-link { grid-area: 1 / 5; justify-self: center; width: ${u(32)}; height: ${u(32)}; border-radius: 50%; background: ${image('amber-off')} center / contain no-repeat; transition: transform .1s; }
.r-link.linked, .r-link.main { background-image: ${image('amber-on')}; }
.r-link.main { filter: saturate(.6) brightness(.9); cursor: default; }
.r-link:active { transform: scale(.92); }
.waking .r-link { animation: pulse 1s ease-in-out infinite; }
.r-mute, .r-play, .r-next { position: relative; width: ${u(32)}; height: ${u(32)}; display: grid; place-items: center; background: ${image('round')} center / contain no-repeat; }
.r-mute { grid-area: 1 / 1; justify-self: center; }
.room:has(.r-now:not([hidden])) .r-mute { grid-area: 2 / 1; }
.r-mute svg, .r-play svg, .r-next svg { width: ${u(16)}; height: ${u(16)}; fill: currentColor; }
.r-mute:active, .r-play:active, .r-next:active, .r-mute[data-muted="true"] { background-image: ${image('round-down')}; color: var(--cream); }
.r-mute[data-muted="true"], .m-mute.muted { color: #ff8a6a; }
.r-vol { grid-area: 1 / 3 / 2 / 4; height: ${u(56)}; margin: 0 ${u(16)}; }
.r-vol::before { content: ''; position: absolute; top: ${u(35)}; left: -${part(FADER.left)}; right: -${part(FADER.right)}; aspect-ratio: ${FADER_WIDTH} / ${FADER.height}; background: ${faderScale()} 0 0 / 100% 100% no-repeat; }
.r-vol .rail { top: ${u(19)}; left: ${u(-14)}; right: ${u(-14)}; height: ${u(9)}; border-radius: ${u(5)}; background: linear-gradient(#080301, #3a2110 60%, #160a04); box-shadow: 0 0 0 ${u(1)} #e9d8b8, 0 0 0 ${u(1.6)} #6b4c30, inset 0 ${u(2)} ${u(2)} #000; }
.r-vol .fill { display: none; }
.r-vol .knob { top: ${u(19)}; width: ${u(26)}; height: ${u(38)}; background: ${image('cap-wide')} center / 100% 100% no-repeat; filter: drop-shadow(0 ${u(2)} ${u(2)} #0007); }
.r-bars { flex: none; display: none; align-items: flex-end; gap: ${u(3)}; height: ${u(12)}; }
.r-bars i { width: ${u(4)}; height: 100%; border-radius: ${u(2)}; background: #d06a12; transform-origin: 50% 100%; animation: bars .9s ease-in-out infinite alternate; }
.r-bars i:nth-child(2) { animation-duration: .6s; animation-delay: -.3s; } .r-bars i:nth-child(3) { animation-duration: .75s; animation-delay: -.5s; }
@keyframes bars { from { transform: scaleY(.25); } to { transform: scaleY(1); } }
.active .r-bars { display: flex; }
.saving .r-bars i, .off .r-bars i { animation-play-state: paused; }
.poweroff .r-mute, .poweroff .r-vol, .poweroff .r-now { opacity: .3; pointer-events: none; }
.poweroff .r-name { opacity: .5; }
.r-now { grid-area: 2 / 2 / 3 / -1; display: grid; grid-template-columns: auto auto minmax(0, 1fr); align-items: center; gap: ${u(8)}; }
.r-track { min-width: 0; }
.r-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: ${u(15)}; }
.r-seek { height: ${u(18)}; }
.r-seek .rail { height: ${u(5)}; border-radius: ${u(3)}; background: #4a2c1855; }
.r-seek .fill { border-radius: inherit; background: #d06a12; }
.r-seek .knob { width: ${u(10)}; height: ${u(10)}; border-radius: 50%; background: #8a4a14; }
.slider.live { pointer-events: none; } .slider.live .knob { display: none; }

.dsp { flex: 1; display: flex; flex-direction: column; }
.eq { position: relative; display: grid; grid-template-columns: 1fr 1fr; row-gap: ${u(10)}; }
.eq::after { content: ''; grid-area: 3 / 1 / auto / -1; height: 1px; background: #5a3a2280; box-shadow: 0 1px #fff5; }
.eq-bands { --step: ${u(21)}; position: relative; grid-area: 2 / 1 / auto / -1; height: calc(var(--step) * 8 + ${u(80)}); display: flex; padding: 0 ${u(32)}; }
.eq-bands::before, .eq-bands::after { content: '+12\\A+9\\A+6\\A+3\\A 0\\A−3\\A−6\\A−9\\A−12'; position: absolute; top: calc(${u(50)} - var(--step) / 2); width: ${u(28)}; font-size: ${u(14)}; font-weight: 600; line-height: var(--step); white-space: pre; text-align: center; }
.eq-bands::before { left: 0; } .eq-bands::after { right: 0; }
.eq-bands canvas { display: none; }
.band { position: relative; --line: #3b2413a6; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; }
.bf { order: -1; height: ${u(20)}; font-size: ${u(12)}; font-weight: 800; line-height: ${u(20)}; white-space: nowrap; }
.bv { display: none; }
.vs { position: relative; flex: 1; width: 100%; margin: ${u(30)} 0; cursor: pointer; touch-action: none; }
.vs::before { content: ''; position: absolute; z-index: 1; inset: ${u(-24)} calc(50% - ${u(3.5)}); border-radius: ${u(4)}; background: linear-gradient(90deg, #080301, #3a2110 60%, #160a04); box-shadow: 0 0 0 ${u(1)} #e9d8b8, 0 0 0 ${u(1.6)} #6b4c30, inset 0 ${u(3)} ${u(3)} #000; }
.vs::after { content: ''; position: absolute; inset: 0 0 -1px; background: repeating-linear-gradient(var(--line) 0 1px, #0000 1px var(--step)); -webkit-mask: linear-gradient(90deg, #000 calc(50% - ${u(7)}), #0000 0 calc(50% + ${u(7)}), #000 0); mask: linear-gradient(90deg, #000 calc(50% - ${u(7)}), #0000 0 calc(50% + ${u(7)}), #000 0); }
.vrail, .vzero, .vfill { display: none; }
.vknob { position: absolute; z-index: 2; left: 50%; width: ${u(21)}; height: ${u(36)}; translate: -50% -50%; background: ${image('cap')} center / 100% 100% no-repeat; filter: drop-shadow(0 ${u(2)} ${u(2)} #0008); }
.eq-bar { display: contents; }
#eqPower, #eqAuto { grid-row: 4; justify-self: center; display: grid; grid-template: ${u(22)} ${u(74)} ${u(22)} / ${u(142)}; gap: ${u(3)}; font-size: ${u(16)}; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; }
#eqPower::before, #eqAuto::before { content: ''; grid-row: 2; background: ${image('toggle-down')} center / contain no-repeat; }
#eqPower.on::before, #eqAuto.on::before { background-image: ${image('toggle-up')}; }
#eqPower .stack, #eqAuto .stack { display: contents; }
#eqPower .stack > span, #eqAuto .stack > span { position: relative; grid-area: 3 / 1; visibility: visible; line-height: ${u(22)}; text-align: center; }
#eqPower .stack > span:first-child, #eqAuto .stack > span:first-child { grid-row: 1; }
#eqPower .stack > span::before, #eqAuto .stack > span::before { content: ''; position: absolute; inset: 0 auto 0 0; width: ${u(22)}; background: ${image('amber-off')} center / contain no-repeat; }
#eqAuto .stack > span::before { inset: 0 0 0 auto; }
#eqPower .stack > span.on::before, #eqAuto .stack > span.on::before { background-image: ${image('amber-on')}; filter: drop-shadow(0 0 ${u(5)} #ff9a1ecc); }
.stack { display: inline-grid; justify-items: center; }
.stack > span { grid-area: 1 / 1; visibility: hidden; white-space: nowrap; }
.stack > span.on { visibility: visible; }
.preset { grid-area: 1 / 1 / auto / -1; min-width: 0; padding: 0 ${u(14)}; display: flex; align-items: center; gap: ${u(8)}; }
#eqReset { display: none; }
.preset .btn { flex: none; display: grid; place-items: center; width: ${u(58)}; height: ${u(38)}; border: 0 solid transparent; border-image: ${image('key')} 30 fill / ${u(12)} stretch; }
.preset .btn:active { border-image-source: ${image('key-down')}; color: var(--cream); }
.preset .btn svg { width: ${u(24)}; height: ${u(24)}; fill: currentColor; }
.preset .pname { flex: 1; min-width: 0; height: ${u(38)}; place-items: center stretch; justify-items: center; align-items: center; border-radius: ${u(6)}; background: linear-gradient(#140802, #2a1408); box-shadow: inset 0 ${u(2)} ${u(6)} #000c, 0 1px #fff6; color: var(--amber); font: ${u(20)} / 1 'MAestro Tube', Georgia, serif; text-shadow: 0 0 ${u(6)} #ff8a1ecc; }
.preset .pname > span { max-width: 100%; padding: 0 ${u(10)}; overflow: hidden; text-overflow: ellipsis; }
.eq-status { display: none; }
.eq-status.failed { position: absolute; inset: auto 0 0; z-index: 1; display: block; padding: ${u(7)} ${u(14)}; border-radius: ${u(10)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; color: var(--cream); background: #a5371cf2; font-size: ${u(15)}; text-align: center; }
`;
