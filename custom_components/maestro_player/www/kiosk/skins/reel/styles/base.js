import { image } from '../assets.js';
import { u } from '../units.js';

const SCREWS = ['left', 'right'].flatMap((x) => ['top', 'bottom'].map((y) => `${image('screw')} ${x} ${u(6.5)} ${y} ${u(5.5)} / ${u(14)} ${u(14)} no-repeat`)).join(', ');

const strip = (name, x, y, size, repeat) => `${image(name)} ${x} ${y} / ${size} ${repeat} border-box`;

const FRAME = [
  strip('plank', '0', '0', 'auto var(--frame)', 'repeat-x'),
  strip('plank', u(-420), '100%', 'auto var(--frame)', 'repeat-x'),
  strip('plank-v', '0', u(-180), 'var(--frame) auto', 'repeat-y'),
  strip('plank-v', '100%', u(-760), 'var(--frame) auto', 'repeat-y'),
].join(', ');

export const BASE = `
:host { display: block; height: 100%; }
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }
.kiosk {
  position: relative; width: 100%; min-height: 100%; aspect-ratio: 1680 / 945; container-type: size; overflow: hidden;
  border-radius: var(--ha-card-border-radius, 12px); user-select: none; -webkit-user-select: none; background: #2a1207;
}
:host([panel]) .kiosk { aspect-ratio: auto; border-radius: 0; height: calc(100vh - var(--header-height, 56px)); height: calc(100dvh - var(--header-height, 56px)); }
.kiosk > * {
  --u: min(100cqw / 1680, 100cqh / 945); --frame: ${u(34)}; --gap: ${u(20)}; --mid: ${u(690)};
  --ink: #2b1a0e; --cream: #f6e8c8; --amber: #ffc45e; --glow: #ff8a1e; --pen: #24357e;
}
.deck {
  position: absolute; inset: 0; display: grid; gap: var(--gap);
  grid-template: minmax(0, 1fr) / minmax(0, 1fr) var(--mid) minmax(0, 1.18fr);
  border: var(--frame) solid transparent; background: ${FRAME}, #2a1207;
  color: var(--ink); font: 600 ${u(18)} / 1.2 'Helvetica Neue', Arial, sans-serif;
}
.screw { position: absolute; z-index: 3; width: ${u(22)}; height: ${u(22)}; background: ${image('screw')} center / contain no-repeat; filter: drop-shadow(0 ${u(2)} ${u(2)} #0008); }
.tl { top: calc(var(--frame) * -.75); left: calc(var(--frame) * -.75); } .tr { top: calc(var(--frame) * -.75); right: calc(var(--frame) * -.75); rotate: 40deg; }
.bl { bottom: calc(var(--frame) * -.75); left: calc(var(--frame) * -.75); rotate: 70deg; } .br { bottom: calc(var(--frame) * -.75); right: calc(var(--frame) * -.75); rotate: 15deg; }
.left, .right, .center { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: var(--gap); }
.center { position: relative; gap: 0; }
.center::before, .center::after { content: ''; position: absolute; top: 0; bottom: 0; width: var(--gap); background: ${image('plank-v')} 0 ${u(-90)} / 100% auto repeat-y; }
.center::before { right: 100%; } .center::after { left: 100%; background-position-y: ${u(-430)}; }
.left > .plate + .plate::before, .right > .plate + .plate::before { content: ''; position: absolute; left: ${u(-22)}; right: ${u(-22)}; bottom: calc(100% + ${u(22)}); height: var(--gap); background: ${image('plank')} 0 0 / auto 100% repeat-x; }
.right > .plate + .plate::before { background-position-x: ${u(-250)}; }
.plate {
  position: relative; min-width: 0; min-height: 0; border: ${u(22)} solid transparent;
  border-image: ${image('plate')} 48 fill / ${u(22)} stretch;
}
.plate::after { content: ''; position: absolute; z-index: 2; inset: ${u(-22)}; pointer-events: none; background: ${SCREWS}; filter: drop-shadow(0 ${u(1)} ${u(1)} #0008); }
.plate > * { margin: ${u(-6)}; }
.plate > h2 { display: flex; align-items: center; gap: ${u(12)}; margin: ${u(-2)} ${u(14)} ${u(6)}; font: 800 ${u(22)} / 1 'Helvetica Neue', Arial, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #2a1a0e; text-shadow: 0 1px #fff7; }
button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
button svg { display: block; }
.slider { position: relative; height: ${u(30)}; cursor: pointer; touch-action: pan-y; }
.rail { position: absolute; left: 0; right: 0; top: 50%; translate: 0 -50%; }
.fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; }
.knob { position: absolute; top: 50%; left: 0; translate: -50% -50%; pointer-events: none; }
.msg { padding: ${u(24)}; text-align: center; opacity: .75; }
.na .tube-plate .seek, .na .keys, .na .eq-bands, .na .eq-bar > * { opacity: .4; pointer-events: none; }
.na .eq-bar .stack > span, .off .eq-bar .stack > span { pointer-events: none !important; }
@keyframes pulse { 50% { opacity: .4; } }
`;

export const OFF = `
.off .dial, .off .m-mute, .off #infoBtn, .off .keys, .off .tube-glass > *, .off .meters, .off .eq-bands, .off .eq-bar > *, .off .media > :not(.power) { opacity: .35; pointer-events: none; }
`;
