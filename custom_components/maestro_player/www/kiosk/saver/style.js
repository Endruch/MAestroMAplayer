const u = (n) => `calc(var(--su) * ${n})`;

export const SAVER_STYLE = `
.saver { position: absolute; inset: 0; z-index: 40; display: none; container-type: size; background: #000; color: #b8b8b8; cursor: none; user-select: none; -webkit-user-select: none; }
.saver.open { display: block; }
.sv-grid {
  --su: min(100cqw / 1680, 100cqh / 945); height: 100%; padding: ${u(70)} ${u(90)}; overflow: hidden; display: grid;
  grid-template-columns: minmax(0, 1fr); align-items: center; gap: ${u(80)};
  line-height: 1.25; font-family: var(--ha-font-family-body, Roboto, sans-serif); font-weight: 300;
}
.busy .sv-grid { grid-template-columns: minmax(0, 1fr) minmax(0, ${u(560)}); }
.saver:not(.busy) .sv-main { justify-self: center; }
.sv-time { display: flex; align-items: baseline; gap: ${u(20)}; margin-left: ${u(-14)}; }
.sv-clock { font: ${u(330)} / 1 'MAestro Clock', sans-serif; white-space: nowrap; }
.sv-period { font-size: ${u(44)}; }
.sv-date { margin-top: ${u(14)}; font-size: ${u(44)}; }
.sv-date:empty { display: none; }
.sv-weather { margin-top: ${u(56)}; }
.sv-now { display: flex; align-items: center; gap: ${u(26)}; }
.sv-icon { --mdc-icon-size: ${u(96)}; }
.sv-temp { font: ${u(104)} / 1 'MAestro Clock', sans-serif; white-space: nowrap; }
.sv-facts { font-size: ${u(28)}; }
.sv-sky { font-size: ${u(34)}; }
.sv-days { display: flex; gap: ${u(44)}; margin-top: ${u(34)}; font-size: ${u(26)}; text-align: center; }
.sv-days ha-state-icon { display: block; margin: ${u(8)} auto; --mdc-icon-size: ${u(46)}; }
.sv-low, .sv-room, .sv-artist { opacity: .75; }
.sv-rooms { display: flex; flex-direction: column; gap: ${u(44)}; max-height: 100%; overflow: hidden; }
.sv-room { font-size: ${u(26)}; }
.sv-title { font-size: ${u(42)}; }
.sv-artist { font-size: ${u(28)}; }
.sv-room, .sv-title, .sv-artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@container (orientation: portrait) {
  .sv-grid { --su: min(100cqw / 1000, 100cqh / 1300); align-content: center; }
  .busy .sv-grid { grid-template-columns: fit-content(100%); justify-content: center; }
}
`;
