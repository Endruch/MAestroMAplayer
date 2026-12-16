const INK = '#24170c';
const FONT = "font-family='Helvetica Neue,Arial,sans-serif' font-weight='600' text-anchor='middle'";
const LEVELS = ['−40', '−30', '−20', '−10', '−6', '−3', '0', '+3', '+6'];
const SWEEP = 270;
const DOTS = 20;

const uri = (width, height, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}' fill='${INK}'>${body}</svg>`)}")`;

const spot = (frac, radius) => {
  const a = ((frac - 0.5) * SWEEP * Math.PI) / 180;
  return [DIAL.x + radius * Math.sin(a), DIAL.y - radius * Math.cos(a)].map((n) => n.toFixed(2));
};

export const DIAL = { width: 172, height: 140, x: 86, y: 80, knob: 112, sweep: SWEEP };

export const FADER = { step: 22, left: 12, right: 30, height: 24 };

export const FADER_WIDTH = FADER.left + FADER.step * (LEVELS.length - 1) + FADER.right;

export const dialScale = () => uri(DIAL.width, DIAL.height, [
  ...Array.from({ length: DOTS + 1 }, (_, i) => { const [x, y] = spot(i / DOTS, 64); return `<circle cx='${x}' cy='${y}' r='${i % 4 ? 1.4 : 1.9}'/>`; }),
  ...Array.from({ length: 6 }, (_, i) => { const [x, y] = spot(i / 5, 77); return `<text x='${x}' y='${+y + 5}' font-size='15' ${FONT}>${i * 2}</text>`; }),
].join(''));

export const faderScale = () => uri(FADER_WIDTH, FADER.height, [
  ...LEVELS.map((label, i) => { const x = FADER.left + i * FADER.step; return `<rect x='${x - 0.7}' y='0' width='1.4' height='7'/><text x='${x}' y='20' font-size='10.5' ${FONT}>${label}</text>`; }),
  `<text x='${FADER_WIDTH - 9}' y='20' font-size='10.5' ${FONT}>dB</text>`,
].join(''));
