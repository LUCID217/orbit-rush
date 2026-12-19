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
const cases=[[320,568,1],[360,800,2],[390,844,3],[412,915,2.625],[768,1024,2],
  [1363,936,1],[1920,1080,1],[3840,2160,2],[1024,1024,1]];
for(const [width,height,dpr] of cases) for(const low of [false,true]) for(const rotate of [false,true]){
  S.lowFX=low;
  ctx.innerWidth=rotate?height:width;
  ctx.innerHeight=rotate?width:height;
  ctx.devicePixelRatio=dpr;
  Game.resize();
  const pixels=size(), stars=Game.stars;
  assert.deepEqual([Game.board.width,Game.board.height],pixels);
  assert.ok(Math.min(...pixels)>=1080&&Math.max(...pixels)>=1920);
  for(const t of [0,1,2,0]){
    Look.setTier(t);
    assert.deepEqual(size(),pixels);
    assert.equal(Game.stars,stars);
  }
}
ctx.innerWidth=10; ctx.innerHeight=5000; Game.resize();
assert.ok(Math.max(...size())<=CONFIG.RENDER_MAX_EDGE);
ctx.innerWidth=360; ctx.innerHeight=800; S.lowFX=false; Game.resize();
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
for(let i=0;i<CONFIG.LOOK_WINDOW*CONFIG.LOOK_STEP_DOWN_WINDOWS;i++) Look.sample(22);
assert.equal(Look.tier,1);
assert.deepEqual(size(),[1080,2400]);

// Count expensive full-screen draws. A tier change must not repaint the board.
let painted=0;
Look.worldArt={width:1080,height:1920};
Look.drawWorld=()=>{painted++;};
Game.render(); Game.render(); Look.setTier(2); Game.render();
assert.equal(painted,1);
Look.worldArt={width:1080,height:1920};
Game.render(); Game.render();
assert.equal(painted,2);
console.log("PERFORMANCE TEST: OK (36 viewport / FX combinations, adaptive tiers, board cache, synthetic timing)");
