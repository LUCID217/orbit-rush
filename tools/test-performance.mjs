// Deterministic regressions for canvas sizing, frame pacing and release timing.
// Synthetic timestamps check the meter, not the speed of the hardware.
import assert from "node:assert/strict";
import {boot} from "./boot-game.mjs";

let clock=0;
const g=boot(new Map(),{globals:{
  performance:{now:()=>clock,timeOrigin:1700000000000},
  location:{search:"?perf=1",protocol:"file:"}
}});
if(g.error) throw g.error;
const {Game,ctx,S,CONFIG}=g, Look=g.run("Look"), Perf=g.run("Perf");
assert.equal(boot().run("Perf.enabled"),false);
const size=()=>[Game.canvas.width,Game.canvas.height];
// ETSAO (review 3 E1): every canvas layer is at most the screen's own device
// pixels, FX: LO lowers the ratio, a tier change keeps the size unless its res changes.
const cases=[[320,568,1],[360,800,2],[390,844,3],[412,915,2.625],[360,780,3],[768,1024,2],
  [1363,936,1],[1920,1080,1],[3840,2160,2],[1024,1024,1],[360,800,4]];
const resOf=t=>CONFIG.LOOK_TIERS[t].res;
let combos=0;
for(const [width,height,dpr] of cases) for(const low of [false,true]) for(const rotate of [false,true]){
  S.lowFX=low; Look.setTier(0);
  ctx.innerWidth=rotate?height:width;
  ctx.innerHeight=rotate?width:height;
  ctx.devicePixelRatio=dpr;
  Game.resize();
  const pixels=size(), devW=Math.round(ctx.innerWidth*dpr), devH=Math.round(ctx.innerHeight*dpr);
  assert.deepEqual([Game.board.width,Game.board.height],pixels);
  assert.ok(pixels[0]<=devW&&pixels[1]<=devH,`layer ${pixels} above the screen's ${devW}x${devH}`);
  const b=Look.budget();
  assert.equal(b.device,devW*devH); assert.equal(b.total,2*pixels[0]*pixels[1]);
  assert.ok(b.game<=b.device&&b.board<=b.device);
  if(!low&&dpr<=CONFIG.DPR_CAP&&devW*devH<=CONFIG.RENDER_MAX_PIXELS) assert.deepEqual(pixels,[devW,devH],"FX high draws native");
  if(low){ S.lowFX=false; Game.resize(); const hi=size(), hiDpr=Game.dpr; S.lowFX=true; Game.resize();
    assert.ok(Game.dpr<=CONFIG.ETSAO_LOW_DPR+1e-9&&Game.dpr<=hiDpr+1e-9);
    if(hiDpr>CONFIG.ETSAO_LOW_DPR)
      assert.ok(pixels[0]*pixels[1]<hi[0]*hi[1]*0.8,`FX: LO lowers the resolution (${pixels} vs ${hi})`); }
  const stars2=Game.stars;
  for(const t of [0,1,2,3,4,1,0]){
    Look.setTier(t);
    if(resOf(t)===1){ assert.deepEqual(size(),pixels); }
    else{ const capped=pixels[0]*pixels[1]>=CONFIG.RENDER_MAX_PIXELS*0.99;   // a 4K monitor sits on the mobile canvas budget already
      assert.ok(size()[0]<=pixels[0]&&(capped||size()[0]<pixels[0])&&size()[0]>=Math.floor(pixels[0]*resOf(t))-1,`tier ${t} res ${resOf(t)}: ${size()} vs ${pixels}`); }
    assert.equal(Game.stars,stars2);
  }
  combos++;
}
S.lowFX=false; Look.setTier(0);
ctx.devicePixelRatio=3;
ctx.innerWidth=10; ctx.innerHeight=5000; Game.resize();
assert.ok(Math.max(...size())<=CONFIG.RENDER_MAX_EDGE);
// the reviewer's phones: a 720p budget phone (360x800 @2) is 720x1600, not 1080x2400; an S24 (360x780 @3) is unchanged at 1080x2340
ctx.devicePixelRatio=2; ctx.innerWidth=360; ctx.innerHeight=800; Game.resize();
assert.deepEqual(size(),[720,1600]);
S.lowFX=true; Game.resize(); assert.deepEqual(size(),[540,1200]); S.lowFX=false;
ctx.devicePixelRatio=3; ctx.innerWidth=360; ctx.innerHeight=780; Game.resize();
assert.deepEqual(size(),[1080,2340]);
ctx.innerWidth=360; ctx.innerHeight=800; Game.resize();
assert.deepEqual(size(),[1080,2400]);
ctx.innerWidth=0; Game.resize(); assert.deepEqual(size(),[1080,2400]);
ctx.innerWidth=360;

Game.startRun();
const frame=t=>{clock=t;Game.frame(t);};
for(let i=1;i<=62;i++)frame(i*1000/60);
assert.equal(Math.round(Perf.fps),60);
assert.equal(Perf.count,0);
Game.fx.hitstop=0.072;
const start=Game.time;
clock=1040;
g.fire("keydown",{code:"Space",preventDefault(){},timeStamp:1035});
assert.equal(Game.fx.hitstop,0);
assert.equal(Game.dot.mode,"fly");
Game.onTap(1039); // ignored while flying, cannot overwrite first input
frame(1060);
assert.ok(Game.dot.simT>start);
assert.equal(Perf.maxTap,25);
assert.equal(Perf.late,0);
assert.equal(Perf.count,1);
Game.dot.mode="orbit";
clock=1065; Game.onTap(ctx.performance.timeOrigin+1061);
frame(1090);
assert.equal(Perf.late,1);
assert.equal(Perf.maxTap,29);
assert.equal(Perf.count,2);
g.run("UI.pause()"); frame(3090); g.run("UI.resume()"); frame(3106);
assert.equal(Perf.maxGap,30);
Game.startRun();
assert.equal(Perf.count,0);
assert.equal(Perf.maxTap,0);
assert.equal(Perf.maxGap,0);
// Point directly down with no shield. A miss on step one still counts.
frame(3123);
Game.savesLeft=0;
Game.dot.angle=0;
Game.dot.dir=1;
Game.onTap(3120);
frame(3149);
assert.equal(Game.state,"dying");
assert.equal(Perf.count,1);
assert.equal(Perf.maxTap,29);
assert.equal(Perf.late,1);
Game.startRun();
const W=CONFIG.LOOK_WINDOW, DOWN=CONFIG.LOOK_STEP_DOWN_WINDOWS, UP=CONFIG.LOOK_STEP_UP_WINDOWS;
for(let i=0;i<W*DOWN;i++) Look.sample(22);
assert.equal(Look.tier,1);
assert.deepEqual(size(),[1080,2400]);              // first step sheds decorations only
// governor: keeps stepping down, through render resolution, to the floor of the ladder…
for(let i=0;i<W*DOWN;i++) Look.sample(22);
assert.equal(Look.tier,2); assert.deepEqual(size(),[918,2040]);   // res 0.85: both layers smaller, run not paused
assert.equal(Game.state,"playing"); assert.deepEqual([Game.board.width,Game.board.height],size());
for(let k=0;k<6;k++) for(let i=0;i<W*DOWN;i++) Look.sample(22);
assert.equal(Look.tier,CONFIG.LOOK_TIERS.length-1); assert.deepEqual(size(),[756,1680]);
// …one hitch per window never steps; a borderline window resets both counters
for(let k=0;k<UP;k++){ for(let i=0;i<W-1;i++) Look.sample(16.7); Look.sample(60); }
assert.equal(Look.tier,CONFIG.LOOK_TIERS.length-2);   // calm windows (a single hitch each) step back up, but only after UP of them
// hysteresis: fewer than UP calm windows never step up
const t0=Look.tier;
for(let i=0;i<W*(UP-1);i++) Look.sample(16.7);
assert.equal(Look.tier,t0);
for(let i=0;i<W;i++) Look.sample(16.7);
assert.equal(Look.tier,t0-1);
for(let k=0;k<UP*6;k++) for(let i=0;i<W;i++) Look.sample(16.7);
assert.equal(Look.tier,0); assert.deepEqual(size(),[1080,2400]);
// 120 Hz: headroom keeps 120; a phone that can't hold 120 paces to a steady 60 before shedding anything
Look.hz=60; Game.startRun();
for(let i=0;i<W;i++) Look.sample(8.33);
assert.equal(Look.hz,120); assert.equal(Look.pace60,false);
for(let i=0;i<W*DOWN;i++) Look.sample(i%2?8.33:12.5);
assert.equal(Look.pace60,true); assert.equal(Look.tier,0);
// paced: raw vsyncs at 8.33 ms draw every other frame (the governor reads raw rAF, not its own skips)
let drawn=0; const rnd=Look.capped.bind(Look);
for(let i=1;i<=120;i++) if(!rnd(10000+i*1000/120)) drawn++;
assert.ok(drawn>=59&&drawn<=61,`paced 60 draws ${drawn}/120`);
// …but a tap is drawn on the very next refresh, once, and the steady 60 carries on after it (2027-01-01)
Look.lastInput=0; Look.lastDraw=20000;
assert.equal(rnd(20008.3),true);                            // no tap: this refresh is skipped
Look.lastInput=20009; assert.equal(rnd(20016.6),false);     // due anyway
Look.lastInput=20018; assert.equal(rnd(20025),false);       // tapped: the refresh that would have been skipped is drawn
assert.equal(rnd(20033.3),true); assert.equal(rnd(20041.6),false);
Look.lastInput=0;
for(let i=0;i<W*UP;i++) Look.sample(8.33);
assert.equal(Look.tier,0); assert.equal(Look.pace60,true);   // sticky for this run (no 60/120 flip-flop)…
Game.startRun(); assert.equal(Look.pace60,false);           // …a new run tries 120 again
Look.hz=60;

// Count expensive full-screen draws. A decorations-only tier change must not repaint the board;
// a resolution step repaints it exactly once.
let painted=0;
Look.worldArt={width:1080,height:1920};
Look.drawWorld=()=>{painted++;};
Game.render(); Game.render(); Look.setTier(1); Game.render();
assert.equal(painted,1);
Look.setTier(2); Game.render(); Game.render();
assert.equal(painted,2);
Look.setTier(0);
Look.worldArt={width:1080,height:1920};
Game.render(); Game.render();
assert.equal(painted,3);
console.log(`PERFORMANCE TEST: OK (${combos} viewport / FX combinations, layers never above device pixels, LO lowers res, governor res steps down/up with hysteresis, 120→60 pacing, board cache, synthetic timing)`);
