import { DEFAULT_VARS } from '../core/maestro-core.js';

export const PLAYER_STYLE = `
.meta{margin-top:10px;min-width:0;position:relative;z-index:1}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:34px}
.source{position:relative;display:grid;place-items:center;width:34px;height:34px;padding:0;flex:none;
  border:0;border-radius:50%;background:none;color:inherit;cursor:pointer;transition:background .15s,transform .1s}
.source:hover{background:rgba(var(--mmp-fg-rgb),.12)}
.source:active{transform:scale(.92)}
.src-icon{width:20px;height:20px;display:grid;place-items:center}
.src-icon svg{width:20px;height:20px;fill:currentColor;display:block}
.top-right{display:flex;align-items:center;justify-content:flex-end;gap:2px;flex:1;min-width:0}
.slider{position:relative;height:22px;cursor:pointer;touch-action:pan-y}
.slider:hover .knob,.slider.drag .knob{transform:scale(1.3)}
#vol{flex:0 1 110px;min-width:36px}
.title{font-size:22px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px rgba(var(--mmp-shadow-rgb),.45),0 0 14px rgba(var(--mmp-shadow-rgb),.35)}
.artist,.times{text-shadow:0 1px 3px rgba(var(--mmp-shadow-rgb),.45)}
.theme-light .artist,.theme-light .times{text-shadow:0 1px 2px rgba(var(--mmp-light-rgb),.6)}
.artist{font-size:15px;line-height:20px;min-height:20px;opacity:.75;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.seek{margin:0 -8px;display:grid;grid-template-columns:100%}
.seek>.viz,.seek>#progress{grid-area:1/1;align-self:center}
.viz{position:relative;height:40px;margin:2px 0 4px;cursor:pointer;touch-action:pan-y}
.viz canvas{position:absolute;inset:0;width:100%;height:100%}
.seek:not(.wave) .viz{visibility:hidden;pointer-events:none}
.seek.wave #progress{visibility:hidden;pointer-events:none}
#progress{height:18px}
#progress .knob{width:15px;height:15px;margin:-7.5px 0 0 -7.5px}
#progress.live{pointer-events:none}
#progress.live .knob{display:none}
.times{display:flex;justify-content:space-between;font-size:13px;opacity:.9;font-variant-numeric:tabular-nums;padding:0 1px;line-height:16px}
.controls{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;margin-top:2px}
.na .top-left,.na .top-right,.na .seek,.na .controls{opacity:.35;pointer-events:none;transition:opacity .3s}
.cside{display:flex;align-items:center;gap:clamp(0px,1.4cqi,12px);min-width:0}
.cside.l{justify-content:flex-end}
.cside.r{justify-content:flex-start}
.mc{display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:4px;background:none;cursor:pointer;
  color:rgba(var(--mmp-fg-rgb),.62);transition:color .2s,opacity .2s;-webkit-tap-highlight-color:transparent}
.mc:hover,.mc:focus-visible{color:var(--mmp-fg);outline:none}
.mc svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mc.on,.mc.on:hover{color:var(--mmp-fg);position:relative}
.mc.on::after{content:'';position:absolute;left:50%;bottom:5px;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:currentColor}
.mc.fav.on::after{display:none}
.mc.fav.on{color:rgba(var(--mmp-fg-rgb),.62)}
.mc.fav.on:hover{color:var(--mmp-fg)}
.mc.fav.on svg{fill:currentColor}
.mplay{display:grid;place-items:center;flex:none;width:48px;height:48px;margin:0 clamp(4px,1.4cqi,12px);padding:0;border:0;border-radius:50%;cursor:pointer;
  background:var(--mmp-accent);color:var(--mmp-on-accent);transition:opacity .2s,transform .1s;-webkit-tap-highlight-color:transparent}
.mplay:hover{opacity:.9}
.mplay:active{transform:scale(.94)}
.mplay svg{width:24px;height:24px;fill:currentColor;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.pw-space{width:34px;height:34px;flex:none}
.dsp-inline{position:relative;display:flex;height:196px;border-top:1px solid rgba(var(--mmp-fg-rgb),.1);transition:filter .4s,opacity .4s}
.dsp-inline .eq{padding-bottom:10px}
.off .dsp-inline{filter:blur(7px) saturate(.6);opacity:.5;pointer-events:none}
.roomsoff,.roomsoff-div{position:absolute;z-index:6;display:none;margin:0}
.roomsoff{color:rgba(var(--mmp-fg-rgb),.9)}
.offclock{position:absolute;inset:0;z-index:5;display:none;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
.off .offclock{display:flex}
.panel.open~.offclock{display:none}
.oc-time{display:flex;align-items:baseline;gap:8px;font-size:clamp(56px,20cqw,104px);line-height:1;font-weight:200;font-variant-numeric:tabular-nums}
.oc-half{font-size:.22em;font-weight:400}
.oc-date{margin-top:8px;font-size:clamp(14px,3.6cqw,20px);opacity:.75}
.off .roomsoff.show,.off .roomsoff-div.show{display:grid}
.panel.open~.roomsoff,.panel.open~.roomsoff-div{opacity:0;pointer-events:none}
.roomsoff.playing{color:var(--mmp-on);filter:drop-shadow(0 0 5px rgba(var(--mmp-on-rgb),.7))}
.theme-light .roomsoff.playing{filter:none}
.roomsoff.playing::after{content:'';position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:50%;background:currentColor;animation:ro-pulse 1.6s ease-in-out infinite}
@keyframes ro-pulse{50%{transform:scale(.55);opacity:.45}}
.theme-light .title{text-shadow:0 1px 2px rgba(var(--mmp-light-rgb),.6)}
.top-left{display:flex;align-items:center;gap:4px;min-width:0}
.srcname{flex:0 1 auto;min-width:0;margin-left:4px;padding:2px 9px;border-radius:999px;font-size:12px;line-height:16px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.75;border:1px solid rgba(var(--mmp-fg-rgb),.25)}
.srcname[hidden]{display:none}
.infobtn{opacity:.85}
.info-wrap{flex:1;display:flex;gap:14px;padding:10px 12px 10px 10px;min-width:0}
.info-art{flex:none;height:100%;aspect-ratio:1;border-radius:14px;background:rgba(var(--mmp-fg-rgb),.1) center/cover no-repeat;box-shadow:0 8px 24px rgba(var(--mmp-shadow-rgb),.35)}
.info-col{flex:1;min-width:0;display:flex;flex-direction:column;position:relative;overflow-y:auto;padding-right:6px;
  scrollbar-width:thin;scrollbar-color:rgba(var(--mmp-fg-rgb),.3) transparent;
  -webkit-mask-image:linear-gradient(#000,#000 calc(100% - 14px),transparent);mask-image:linear-gradient(#000,#000 calc(100% - 14px),transparent)}
.info-head .i-title{font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.info-head .i-meta{font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.info-head{flex:none}
.info-tabs{display:flex;gap:6px;margin:6px 0;overflow-x:auto;scrollbar-width:none;flex:none}
.info-tabs::-webkit-scrollbar{display:none}
.info-body{flex:none;font-size:13px;line-height:1.5;padding-bottom:14px;white-space:pre-wrap;overflow-wrap:anywhere}
.info-none{opacity:.6;font-size:12.5px;padding-top:4px}
.ly{opacity:.42;padding:1px 0;cursor:pointer;transition:opacity .25s}
.ly.cur{opacity:1;font-weight:600}
.ly:hover{opacity:.8}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;white-space:normal}
.chip{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(var(--mmp-fg-rgb),.12)}
.links{margin-top:8px;font-size:12px;white-space:normal}
.links a{color:inherit;opacity:.75;margin-right:10px}
.radio #shuffleBtn,.radio #repeatBtn,.radio #prevBtn,.noskip #nextBtn{opacity:.5;pointer-events:none;cursor:not-allowed}
.toggle{opacity:.5}
.toggle.on{opacity:1}
.toggle.on::after{content:'';position:absolute;bottom:3px;left:50%;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:currentColor}
.tabs{flex:none;display:flex;align-items:center;gap:6px;padding:10px 4px 8px 14px;overflow-x:auto;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.room-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.libcol{flex:1;min-width:0;display:flex;flex-direction:column}
.libcol .tiles{flex:1;min-height:0}
.ltop{flex:none;display:flex;align-items:center;gap:6px;padding:12px 14px 4px;overflow-x:auto;scrollbar-width:none;
  -webkit-mask-image:linear-gradient(90deg,#000,#000 calc(100% - 18px),transparent);mask-image:linear-gradient(90deg,#000,#000 calc(100% - 18px),transparent)}
.ltop::-webkit-scrollbar{display:none}
.lbar{flex:none;display:flex;align-items:flex-start}
.lbar .ltop{flex:1;min-width:0}
.lx{flex:none;display:grid;place-items:center;width:32px;height:32px;margin:12px 12px 0 0;padding:0;border-radius:50%;cursor:pointer;color:inherit;
  border:1px solid rgba(var(--mmp-fg-rgb),.22);background:rgba(var(--mmp-fg-rgb),.06);transition:background .2s}
.lx:hover{background:rgba(var(--mmp-fg-rgb),.14)}
.lx svg{width:18px;height:18px;fill:currentColor}
.ltop .lsearch{flex:0 0 118px;transition:flex-basis .25s}
.ltop .lsearch:focus-within,.panel.searching .ltop .lsearch{flex-basis:calc(100% - 4px)}
.wtab{flex:none;height:32px;padding:0 13px;border-radius:999px;border:1px solid rgba(var(--mmp-fg-rgb),.22);background:rgba(var(--mmp-fg-rgb),.06);
  color:inherit;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;transition:background .2s,color .2s,border-color .2s}
.wtab:hover{background:rgba(var(--mmp-fg-rgb),.14)}
.wtab.on{background:var(--mmp-accent);color:var(--mmp-on-accent);border-color:var(--mmp-fg);font-weight:600}
.qopen{flex:none;display:flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:999px;cursor:pointer;
  border:1px solid rgba(var(--mmp-fg-rgb),.22);background:rgba(var(--mmp-fg-rgb),.06);color:inherit;font:inherit;font-size:13px;white-space:nowrap;
  transition:background .2s,color .2s,border-color .2s}
.qname{flex:none}
.crumb{flex:none;display:flex;align-items:center;gap:6px;padding:4px 16px 0;font-size:12px;min-width:0}
.crumb[hidden]{display:none}
.panel.searching .ltop .wtab,.panel.searching .ltop .qopen,.panel.searching .tiles,.panel.searching .crumb,.panel.searching .qlist{display:none}
.panel.queueing .wtab.on{background:rgba(var(--mmp-fg-rgb),.06);color:inherit;border-color:rgba(var(--mmp-fg-rgb),.22);font-weight:400}
.libcol .qlist{padding:6px 12px 12px 10px}
.tiles{flex:1;min-width:0;display:flex;align-items:center;gap:12px;overflow-x:auto;overflow-y:hidden;padding:10px 16px 10px 14px;
  scroll-snap-type:x proximity;scrollbar-width:none;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 14px,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,transparent,#000 14px,#000 calc(100% - 28px),transparent)}
.tiles::-webkit-scrollbar{display:none}
.crumb-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.8}
.crumb .btn{flex:none;border:1px solid rgba(var(--mmp-fg-rgb),.22);background:rgba(var(--mmp-fg-rgb),.08);border-radius:50%}
.lsearch{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:999px;cursor:text;
  border:1px solid rgba(var(--mmp-fg-rgb),.22);background:rgba(var(--mmp-fg-rgb),.06);transition:border-color .2s,background .2s}
.lsearch:focus-within{border-color:rgba(var(--mmp-fg-rgb),.5);background:rgba(var(--mmp-fg-rgb),.1)}
.lsearch svg{flex:none;width:16px;height:16px;fill:currentColor;opacity:.7}
.lsearch input{flex:1;min-width:0;height:100%;padding:0;border:0;outline:0;background:none;color:inherit;font:inherit;font-size:13px}
.lsearch input::placeholder{color:inherit;opacity:.55}
.lsearch input::-webkit-search-cancel-button{display:none}
.lclear{flex:none;display:grid;place-items:center;width:22px;height:22px;margin-right:-6px;padding:0;border:0;border-radius:50%;
  background:rgba(var(--mmp-fg-rgb),.12);color:inherit;cursor:pointer;transition:background .2s}
.lclear:hover{background:rgba(var(--mmp-fg-rgb),.24)}
.lclear[hidden]{display:none}
.lsearch .lclear svg{width:14px;height:14px;opacity:.9}
.qopen:hover{background:rgba(var(--mmp-fg-rgb),.14)}
.qopen svg{flex:none;width:17px;height:17px;fill:currentColor}
.qcount{flex:none;font-size:11px;opacity:.7;font-variant-numeric:tabular-nums}
.qcount:empty{display:none}
.qopen.on{background:var(--mmp-accent);color:var(--mmp-on-accent);border-color:var(--mmp-fg);font-weight:600}
.panel.queueing .tiles,.panel.queueing .crumb{display:none}
.qlist[hidden]{display:none}
.sres{flex:1;min-height:0;overflow-y:auto;padding:6px 10px 10px;scrollbar-width:thin;scrollbar-color:rgba(var(--mmp-fg-rgb),.3) transparent;
  -webkit-mask-image:linear-gradient(#000,#000 calc(100% - 12px),transparent);mask-image:linear-gradient(#000,#000 calc(100% - 12px),transparent)}
.sres[hidden]{display:none}
.sres .msg{padding:18px 6px;text-align:center;opacity:.7;font-size:13px}
.head{position:relative}
.panel.inline-sec{position:relative;inset:auto;z-index:auto;height:236px;opacity:1;pointer-events:auto;transform:none;
  background:none;-webkit-backdrop-filter:none;backdrop-filter:none;border-top:1px solid rgba(var(--mmp-fg-rgb),.1)}
.queue-inline{display:flex;flex-direction:column;border-top:1px solid rgba(var(--mmp-fg-rgb),.1)}
.queue-inline .qlist{flex:none;height:calc(5 * 49px + 16px);box-sizing:border-box;padding:4px 10px 12px}
.off .panel.inline-sec,.off .queue-inline{filter:blur(7px) saturate(.6);opacity:.5;pointer-events:none}
.qlist{flex:1;min-height:0;overflow-y:auto;padding:10px 10px 12px;scrollbar-width:thin;scrollbar-color:rgba(var(--mmp-fg-rgb),.3) transparent;
  -webkit-mask-image:linear-gradient(transparent,#000 10px,#000 calc(100% - 12px),transparent);mask-image:linear-gradient(transparent,#000 10px,#000 calc(100% - 12px),transparent)}
.qlist .msg{padding:24px 6px;text-align:center;opacity:.7;font-size:13px}
.qrow{position:relative;gap:8px;cursor:pointer;transition:background .15s,opacity .18s,transform .15s}
.qrow.past{opacity:.45}
.qrow.past:hover{opacity:.75}
.qrow.cur{background:rgba(var(--mmp-fg-rgb),.14);cursor:default}
.qrow.cur .s-name{font-weight:700}
.qrow.na{opacity:.3}
.qrow.drag{z-index:2;transition:none;background:rgba(var(--mmp-fg-rgb),.2);box-shadow:0 6px 18px rgba(var(--mmp-shadow-rgb),.35)}
.qrow.gone{opacity:0;transform:translateX(30px)}
.q-grip{flex:none;width:16px;height:30px;display:grid;place-items:center;cursor:grab;touch-action:none;opacity:.55}
.q-grip:hover{opacity:1}
.q-grip.off{cursor:default;opacity:0}
.q-grip svg{width:16px;height:16px;fill:currentColor}
.qrow.drag .q-grip{cursor:grabbing}
.q-btn{flex:none;display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer;opacity:.7;transition:opacity .15s,background .15s}
.q-btn:hover{opacity:1;background:rgba(var(--mmp-fg-rgb),.12)}
.q-btn.off{visibility:hidden}
.q-btn svg{width:17px;height:17px;fill:currentColor}
.q-fav.on{opacity:1;color:var(--mmp-bad)}
.sfilt{flex:none;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:8px 16px 2px;
  -webkit-mask-image:linear-gradient(90deg,#000,#000 calc(100% - 24px),transparent);mask-image:linear-gradient(90deg,#000,#000 calc(100% - 24px),transparent)}
.sfilt::-webkit-scrollbar{display:none}
.sfilt[hidden]{display:none}
.schip{flex:none;height:26px;padding:0 11px;border-radius:999px;border:1px solid rgba(var(--mmp-fg-rgb),.25);background:rgba(var(--mmp-fg-rgb),.06);
  color:inherit;font:inherit;font-size:12px;white-space:nowrap;cursor:pointer;transition:background .2s,color .2s,border-color .2s}
.schip:hover{background:rgba(var(--mmp-fg-rgb),.14)}
.schip.on{background:var(--mmp-accent);color:var(--mmp-on-accent);border-color:var(--mmp-fg);font-weight:600}
.srow.artist .s-art{border-radius:50%}
.srow{display:flex;align-items:center;gap:10px;padding:5px 6px;border-radius:12px;border-bottom:1px solid rgba(var(--mmp-fg-rgb),.08);transition:background .15s}
.srow:last-child{border-bottom:0}
.srow:hover{background:rgba(var(--mmp-fg-rgb),.08)}
.s-art{flex:none;width:38px;height:38px;border-radius:8px;background:rgba(var(--mmp-fg-rgb),.12) center/cover no-repeat;display:grid;place-items:center}
.s-art svg{width:18px;height:18px;opacity:.5;fill:var(--mmp-fg)}
.s-text{flex:1;min-width:0}
.s-name,.s-artist{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s-name{font-size:13.5px;font-weight:600;line-height:18px}
.s-artist{font-size:12px;opacity:.65;line-height:16px}
.s-src{flex:0 1 auto;max-width:110px;padding:2px 9px;border-radius:999px;font-size:11.5px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  border:1px solid rgba(var(--mmp-fg-rgb),.3);opacity:.85}
.s-src.none{visibility:hidden;padding:0;border:0}
.s-time{flex:none;width:38px;text-align:right;font-size:12.5px;opacity:.75;font-variant-numeric:tabular-nums}
.s-btn{flex:none;display:grid;place-items:center;width:30px;height:30px;padding:0;border-radius:50%;cursor:pointer;color:inherit;transition:transform .15s,background .2s}
.s-btn svg{width:18px;height:18px;fill:currentColor}
.s-btn:hover{transform:scale(1.08)}
.s-add{border:1.5px solid rgba(var(--mmp-fg-rgb),.75);background:transparent}
.s-add.added{border-color:transparent;background:rgba(var(--mmp-fg-rgb),.18);cursor:default;transform:none}
.s-play{border:0;background:var(--mmp-accent);color:var(--mmp-on-accent);box-shadow:0 3px 10px rgba(var(--mmp-shadow-rgb),.3)}
.s-play svg{margin-left:2px}
.tile.folder .cover{position:relative;background:rgba(var(--mmp-fg-rgb),.08);border:1px solid rgba(var(--mmp-fg-rgb),.16)}
.cover{position:relative}
.tacts{position:absolute;right:6px;bottom:6px;display:flex;gap:5px}
.tadd{width:30px;height:30px;padding:0;border-radius:50%;cursor:pointer;display:grid;place-items:center;color:var(--mmp-light);
  border:1.5px solid rgba(var(--mmp-light-rgb),.85);background:rgba(var(--mmp-shadow-rgb),.45);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);
  box-shadow:0 3px 10px rgba(var(--mmp-shadow-rgb),.35);transition:transform .15s,background .2s}
.tadd:hover{transform:scale(1.1)}
.tadd.added{border-color:transparent;background:rgba(var(--mmp-shadow-rgb),.6);cursor:default;transform:none}
.cover .tadd svg{width:17px;height:17px;opacity:1;fill:currentColor}
.cover .tmore svg{width:23px;height:23px;fill:none}
.tiles .msg{flex:1}
.tile{flex:none;width:96px;cursor:pointer;scroll-snap-align:start}
.cover{width:96px;height:96px;border-radius:12px;background:rgba(var(--mmp-fg-rgb),.12) center/cover no-repeat;display:grid;place-items:center;
  box-shadow:0 6px 16px rgba(var(--mmp-shadow-rgb),.3);transition:transform .15s}
.cover svg{width:30px;height:30px;opacity:.5;fill:var(--mmp-fg)}
.tile:hover .cover{transform:translateY(-2px) scale(1.03)}
.tile.artist .cover{border-radius:50%}
.t-name,.t-sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.t-name{font-size:12.5px;font-weight:600;margin-top:6px}
.t-sub{font-size:11px;opacity:.6}
.room{padding:0 12px 0 4px;border-radius:10px}
.rline{display:flex;align-items:center;gap:4px;min-height:36px}
.room+.room{border-top:1px solid rgba(var(--mmp-fg-rgb),.07)}
.rnow{display:flex;align-items:center;gap:2px;margin:-4px 0 4px 32px;padding:2px 8px 4px 2px;border-radius:12px;background:rgba(var(--mmp-fg-rgb),.07)}
.rnow .btn{width:26px;height:26px}
.rnow .btn svg{width:16px;height:16px}
.rtrack{flex:1;min-width:0;padding-left:4px}
.rt{font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85;line-height:15px}
.rseek{position:relative;height:9px;cursor:pointer;touch-action:pan-y}
.rseek .rail{height:2.5px;margin-top:-1.25px}
.rseek .knob{width:8px;height:8px;margin:-4px 0 0 -4px}
.rseek.live{pointer-events:none}
.rseek.live .knob{display:none}
.rpower{opacity:.8}
.rpower.on{color:var(--mmp-on);opacity:1;filter:drop-shadow(0 0 4px rgba(var(--mmp-on-rgb),.7))}
.room.poweroff .rline>*:not(.rpower):not(.room-name):not(.link),.room.poweroff .rnow{opacity:.3;pointer-events:none}
.room.poweroff .room-name{opacity:.45}
.room.waking .link{animation:pw-pulse 1s ease-in-out infinite}
.room-name{flex:0 0 30%;font-size:14px;font-weight:500;opacity:.75}
.room.active .room-name{opacity:1}
.room-name.pick{cursor:pointer;border-radius:6px;padding:2px 4px;margin:-2px -4px}
.room-name.pick:hover,.room-name.pick:focus-visible{opacity:1;background:rgba(var(--mmp-fg-rgb),.08);outline:none}
.room .slider{flex:1;margin:0 4px}
.pct{width:34px;text-align:right;font-size:12px;opacity:.75;font-variant-numeric:tabular-nums}
.btn.muted{color:var(--mmp-bad);opacity:1}
.link{opacity:.4}
.link.on{opacity:1;background:rgba(var(--mmp-fg-rgb),.2)}
.mainmark{opacity:.8;cursor:default}
.mainmark:hover{background:none}
.eq{flex:1;display:flex;flex-direction:column;padding:8px 12px 10px 12px;min-width:0;gap:4px}
.eq-bar{display:flex;align-items:center;gap:6px;min-width:0}
.pill{flex:none;height:28px;padding:0 12px;border-radius:999px;border:1px solid rgba(var(--mmp-fg-rgb),.25);background:none;color:inherit;font:inherit;font-size:12px;font-weight:600;cursor:pointer;letter-spacing:.04em}
.pill.on{background:var(--mmp-accent);color:var(--mmp-on-accent);border-color:var(--mmp-fg)}
.preset{flex:none;display:flex;align-items:center;gap:2px;background:rgba(var(--mmp-fg-rgb),.1);border-radius:999px;padding:0 2px}
.pname{text-align:center;font-size:13px;font-weight:600;white-space:nowrap}
.stack{display:inline-grid;justify-items:center}
.stack>span{grid-area:1/1;visibility:hidden;white-space:nowrap}
.stack>span.on{visibility:visible}
.eq-status{flex:0 1 auto;min-width:0;font-size:12px;opacity:.65;margin-left:auto;padding-right:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eq-bar .lx{margin:0}
.eq-bands{position:relative;display:flex;justify-content:space-between;gap:2px;flex:1;min-height:0;border-radius:12px;background:rgba(var(--mmp-shadow-rgb),.18);padding:2px 4px}
.eq-bands canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.band{position:relative;z-index:1;flex:1;display:flex;flex-direction:column;align-items:center;min-width:0}
.band.pre{margin-right:8px;padding-right:8px;border-right:1px solid rgba(var(--mmp-fg-rgb),.12)}
.bv,.bf{font-size:11px;opacity:.8;font-variant-numeric:tabular-nums;line-height:16px}
.bf{opacity:.6}
.vs{position:relative;flex:1;width:28px;cursor:pointer;touch-action:none}
.vrail{position:absolute;top:0;bottom:0;left:50%;width:4px;margin-left:-2px;border-radius:2px;background:rgba(var(--mmp-fg-rgb),.14)}
.vzero{position:absolute;left:50%;width:12px;margin-left:-6px;top:50%;height:1px;background:rgba(var(--mmp-fg-rgb),.35)}
.vfill{position:absolute;left:50%;width:4px;margin-left:-2px;border-radius:2px;background:var(--mmp-accent)}
.vknob{position:absolute;left:50%;width:22px;height:10px;margin:-5px 0 0 -11px;border-radius:4px;background:var(--mmp-accent);box-shadow:0 1px 4px rgba(var(--mmp-shadow-rgb),.4)}
.eq.disabled .eq-bands{opacity:.55}
.sec{border-top:1px solid rgba(var(--mmp-fg-rgb),.1);background:rgba(var(--mmp-shade-rgb),.55);-webkit-backdrop-filter:blur(18px) saturate(1.2);backdrop-filter:blur(18px) saturate(1.2)}
.off .sec{display:none}
.hide-volume #vol,.hide-mute #muteBtn,.hide-volume.hide-mute #roomsDiv,.hide-artist .artist,.hide-seek .seek,.hide-time .times,.hide-previous #prevBtn,.hide-next #nextBtn,.hide-shuffle #shuffleBtn,.hide-repeat #repeatBtn,.hide-favorite #favBtn{visibility:hidden!important;pointer-events:none!important}
.sec-toggle{display:flex;align-items:center;gap:6px;width:100%;height:26px;margin:0;padding:0 10px 0 14px;border:0;background:none;color:inherit;cursor:pointer;
  font:inherit;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;opacity:.6;transition:opacity .2s,background .2s}
.sec-toggle.fixed{cursor:default}
.sec-toggle:not(.fixed):hover{opacity:1;background:rgba(var(--mmp-fg-rgb),.06)}
.sec-name{flex:1;display:flex;align-items:center;gap:6px;text-align:left}
.sec-toggle svg{flex:none;width:18px;height:18px;fill:currentColor;transform:rotate(180deg);transition:transform .3s}
.sec.closed .sec-toggle svg{transform:none}
.sec-body{display:grid;grid-template-rows:1fr;transition:grid-template-rows .35s ease}
.sec.closed .sec-body{grid-template-rows:0fr}
.sec-in{min-height:0;overflow:hidden}
.sec-in>.dsp-inline,.sec-in>.queue-inline,.sec-in>.panel.inline-sec{border-top:0}
@container (max-width:300px){
  .top .btn.sm,.pw-space{width:30px;height:30px}
  .source{width:30px;height:30px}
}
@container (max-width:340px){
  .mc{width:38px;height:38px}
  .mplay{width:44px;height:44px;margin:0 4px}
}
@container (max-width:420px){
  .qrow .s-src{display:none}
  .s-src{max-width:72px}
  .srow{gap:7px}
  .title{font-size:18px}
  .artist{font-size:13px;line-height:18px;min-height:18px}
  .room-name{flex-basis:28%;font-size:13px}
  .info-art{width:56px;height:56px;align-self:flex-start;border-radius:10px}
  .info-wrap{gap:10px}
  .tile,.cover{width:84px}
  .cover{height:84px}
  .vs{width:22px}
  .bv,.bf{font-size:10px}
  .band.pre{margin-right:4px;padding-right:4px}
}
.amenu{position:absolute;z-index:30;min-width:190px;padding:6px;border-radius:14px;background:var(--mmp-panel-solid);color:var(--mmp-fg);
  border:1px solid rgba(var(--mmp-fg-rgb),.14);box-shadow:0 12px 32px rgba(var(--mmp-shadow-rgb),.35);animation:amenu-in .14s ease-out}
.amenu button{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:0;border-radius:10px;background:none;color:inherit;font:inherit;font-size:14px;text-align:left;cursor:pointer;white-space:nowrap}
.amenu button:hover,.amenu button:focus-visible{background:rgba(var(--mmp-fg-rgb),.1);outline:none}
.amenu svg{width:20px;height:20px;flex:none;fill:currentColor;opacity:.85}
@keyframes amenu-in{from{opacity:0;transform:translateY(-4px) scale(.97)}}
`;

export const BADGE_STYLE = `
:host{${DEFAULT_VARS}}

:host{display:inline-block;--b-h:36px;--b-w:254px}
.b{position:relative;display:flex;align-items:center;gap:4px;height:var(--b-h);padding:0 4px 0 3px;box-sizing:border-box;
  border-radius:calc(var(--b-h) / 2);overflow:hidden;isolation:isolate;color:var(--mmp-fg);width:var(--b-w);
  background:var(--mmp-card-bg);border:1px solid rgba(var(--mmp-fg-rgb),.18);box-shadow:var(--ha-card-box-shadow,none);
  font-family:var(--ha-font-family-body,inherit);user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.bg{position:absolute;inset:-6px;z-index:-2;background:var(--mmp-bg) center/cover no-repeat;filter:blur(3px) saturate(1.1)}
.b::before{content:'';position:absolute;inset:0;z-index:-1;background:rgba(var(--mmp-shade-rgb),calc(var(--mmp-shade-top) + .25))}
.art{position:relative;flex:none;width:30px;height:30px;cursor:pointer}
.seek{position:absolute;left:0;right:0;bottom:0;height:3px;pointer-events:none;z-index:2}
.seek .rail{position:absolute;left:0;right:0;bottom:0;height:2.5px;background:rgba(var(--mmp-fg-rgb),.2)}
.seek .fill{position:absolute;left:0;bottom:0;height:2.5px;width:0;background:var(--mmp-accent);transition:width 1s linear}
.seek.drag .fill{transition:none}
.seek.live{pointer-events:none}
.img{position:absolute;inset:1px;border-radius:50%;background:rgba(var(--mmp-fg-rgb),.15) center/cover no-repeat;display:grid;place-items:center}
.img svg{width:13px;height:13px;fill:var(--mmp-fg);opacity:.7}
.playing .img{animation:spin 12s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.txt{flex:1;min-width:0;padding:0 4px 0 2px;line-height:1.15;cursor:pointer}
.t,.a{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.t{font-size:12px;font-weight:600}
.t,.a{text-shadow:0 1px 3px rgba(var(--mmp-shadow-rgb),.5)}
.a{font-size:10.5px;opacity:.7}
.bb{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;border:0;padding:0;background:none;color:inherit;cursor:pointer;transition:background .15s,transform .1s}
.bb:hover{background:rgba(var(--mmp-fg-rgb),.15)}
.bb:active{transform:scale(.9)}
.bb svg{width:18px;height:18px;fill:currentColor}
.power.on{color:var(--mmp-on);filter:drop-shadow(0 0 4px rgba(var(--mmp-on-rgb),.7))}
.power.pending{animation:pw 1s ease-in-out infinite}
@keyframes pw{50%{opacity:.35}}
.off .art,.off #play,.off #next,.off .seek{display:none}
.off .txt{opacity:.6;padding-left:8px}
[hidden]{display:none!important}
`;
