// Play through the actual orbit, launch and collision code. No forced captures.
import assert from "node:assert/strict";
import { boot } from "./boot-game.mjs";

function start(seed, best = 0, search = "") {
  const g = boot(new Map(), { globals: { location: { protocol: "file:", search } } });
  if (g.error) throw g.error;
  g.S.best = best;
  const G = g.Game;
  G.runSeed = seed;
  G.startRun();
  return g;
}
// The comparison switches only answer in tests and on deploy previews: never on the live site or a portal.
for (const [hostname, on] of [["ets-orbit-rush.netlify.app", false], ["html-classic.itch.zone", false], ["evil-deploy-preview-1--x.example", false], ["deploy-preview-12--ets-orbit-rush.netlify.app", true], ["localhost", true]]) {
  const g = boot(new Map(), { globals: { location: { protocol: "https:", hostname, search: "?classic=1&lesson=1" } } });
  g.Game.runSeed = 1; g.S.best = 90; g.Game.startRun();
  assert.equal(g.Game.rushMode, !on, "classic switch on " + hostname);
}
function step(G, dt = 1/60) { G.time += dt; G.update(dt); G.fx.hitstop = 0; }
function wait(G, predicate, limit = 800) {
  for (let i = 0; i < limit; i++) {
    if (predicate()) return;
    step(G);
  }
  assert.fail("Did not reach expected state on ring " + G.rings);
}
function fire(G) {
  const rings = G.rings, p = G.runPerfects, expected = G.predictRelease();
  const locked = G.rushing;
  G.onTap();
  assert.equal(G.dot.home, locked, "only active RUSH shots home");
  wait(G, () => G.dot.mode === "orbit" || G.state !== "playing");
  const actual = G.rings === rings ? "miss" : G.runPerfects > p ? "perfect" : "hit";
  assert.equal(actual, expected, "light agrees with flight");
  return actual;
}
function land(G, quality = "perfect", lap = 1) {
  wait(G, () => G.lapAngle >= (lap - 1)*Math.PI*2 && G.predictRelease() === quality);
  assert.ok(G.lapAngle < lap*Math.PI*2);
  assert.equal(fire(G), quality);
}
function activate(G) {
  for (let i = 0; i < 3; i++) {
    land(G);
    assert.equal(G.momentum, (i+1)*3);
    assert.equal(G.rushing, i === 2);
    assert.equal(G.superLeft > 0, G.rushing);
  }
  assert.equal(G.score, 9, "trigger landing is not doubled");
  assert.equal(G.rushEntries, 1);
}

{
  const { Game: G, S, CONFIG: C } = start(7);
  const keys = Object.keys(S);
  activate(G);
  assert.equal(G.dot.omega, G.orbitSpeed(3)*C.RUSH_SPEED);
  const count = G.superLeft;
  assert.ok(count >= C.SUPER_HITS_MIN && count <= C.SUPER_HITS_MAX);
  assert.equal(G.coaching(), false);
  for (let i = 0; i < count; i++) {
    if (!i) wait(G, () => G.lapAngle >= 4*Math.PI);
    assert.equal(G.superLeft, count-i, "waiting does not consume a shot");
    assert.ok(G.lockHint.includes(String(count-i)));
    assert.equal(fire(G), "perfect");
    assert.equal(G.rushLandings, i+1);
    assert.equal(G.superLeft, count-i-1);
    assert.equal(G.score, 9+4*C.SUPER_SCORE_MULT*(i+1));
    assert.equal(G.combo, 4);
    assert.equal(G.tierRun, 3);
    assert.equal(G.runPerfects, 4+i);
    assert.equal(G.savesLeft, 1);
  }
  assert.equal(G.rushing, false);
  assert.equal(G.momentum, 0);
  assert.equal(G.lockHint, "");
  assert.equal(G.dot.omega, G.orbitSpeed(G.rings));
  wait(G, () => G.predictRelease() === "miss");
  assert.equal(fire(G), "miss");
  assert.equal(G.savesLeft, 0);
  assert.equal(G.momentum, 0);
  assert.equal(G.rushing, false);
  assert.equal(G.lapAngle, 0);
  assert.equal(G.dot.omega, G.orbitSpeed(G.rings));
  assert.deepEqual(Object.keys(S), keys);
  G.startRun();
  assert.equal(G.rushEntries + G.rushLandings + G.momentum, 0);
}
{
  const { Game: G } = start(7, 100);
  assert.equal(G.coaching(), false);
  land(G, "hit"); assert.equal(G.momentum, 2);
  land(G, "perfect", 2); assert.equal(G.momentum, 3);
  land(G, "perfect", 3); assert.equal(G.momentum, 3);
  G.startRun(); activate(G);
  while (G.rushing) fire(G);
  const before = G.score;
  land(G, "perfect", 2);
  assert.equal(G.score, before+5, "manual scoring resumes after the final lock");
  assert.equal(G.momentum, 1);
  G.startRun(); activate(G);
  G.startRun();
  assert.equal(G.superLeft, 0, "restart clears locks");
  assert.equal(G.rushing, false);
  land(G);
  G.savesLeft = 0;
  wait(G, () => G.predictRelease() === "miss");
  assert.equal(fire(G), "miss");
  assert.equal(G.state, "dying");
  assert.equal(G.momentum, 0);
  wait(G, () => G.state === "over");
  G.revive(true);
  assert.equal(G.rushing, false);
  assert.equal(G.lapAngle, 0);
}
{
  const { Game: G } = start(1, 0, "?classic=1&lesson=1");
  assert.equal(G.rushMode, false);
  assert.equal(G.guided, false);
  G.startDaily(20600);
  assert.equal(G.rushMode, true);
  assert.equal(G.guided, false);
  activate(G);
  const locks = G.superLeft;
  while (G.rushing) assert.equal(fire(G), "perfect");
  G.startDaily(20600);
  activate(G);
  assert.equal(G.superLeft, locks, "Daily practice repeats the same reward");
}
function trace(seed, low) {
  const g = start(seed, 100), G = g.Game;
  g.S.lowFX = low;
  g.run("Look").still = low;
  const out = [];
  for (let i = 0; i < 35; i++) {
    wait(G, () => G.predictRelease() === "perfect");
    fire(G);
    assert.equal(G.superLeft > 0, G.rushing);
    out.push([G.rings,G.score,G.momentum,G.rushEntries,G.rushLandings,G.dot.dir]);
  }
  assert.ok(G.rushLandings > 0);
  return out;
}
assert.deepEqual(trace(7, true), trace(7, false), "FX cannot change RUSH outcomes");

{
  const { Game: G } = start(7, 8);
  assert.ok(G.lesson());
  for (let i = 0; i < 3; i++) {
    wait(G, () => G.predictRelease() === "hit");
    assert.equal(fire(G), "hit");
  }
  assert.equal(G.runPerfects, 0);
  assert.equal(G.score, 3);
  assert.ok(G.rushing && !G.lesson() && !G.coaching());
  for (let i = 0; i < 2; i++) {
    wait(G, () => G.predictRelease() === "perfect");
    fire(G);
  }
  assert.equal(G.coaching(), false);
  G.startRun();
  land(G); land(G);
  wait(G, () => G.predictRelease() === "miss");
  assert.equal(fire(G), "miss");
  assert.equal(G.momentum, 0);
  assert.ok(G.lesson());
  for (let i = 1; i <= 3; i++) {
    wait(G, () => G.predictRelease() === "perfect");
    fire(G);
    assert.equal(G.rushing, i === 3);
  }
}
{
  const { Game: G, S } = start(1, 90, "?lesson=1");
  assert.ok(G.lesson());
  assert.equal(S.best, 90);
  G.startDaily(20600);
  assert.equal(G.guided, false);
}
{
  const g = start(7, 9), G = g.Game, route = g.run("Route");
  assert.equal(G.guided, false);
  const gates = [0, 10, 25, 50, 75, 100];
  let wrongWay = 0, moving = 0;
  for (let n = 1; n <= 101; n++) {
    if (G.rushing) {
      // Release with the orbit tangent pointing away from the target.
      if (G.next.moveAmp > 0) moving++;
      wait(G, () => {
        const d = G.dot;
        return d.dir * ((G.next.y-d.y)*Math.cos(d.angle) - (G.next.x-d.x)*Math.sin(d.angle)) < 0;
      });
      wrongWay++;
    } else {
      wait(G, () => G.predictRelease() === "perfect");
    }
    assert.equal(fire(G), "perfect");
    assert.equal(G.savesLeft, 1);
    assert.equal(route.section, gates.filter(gate => gate <= n).length - 1);
    assert.ok(route.arrival && route.label);
  }
  assert.ok(wrongWay > 0 && moving > 0);
  console.log("Auto-lock landed", wrongWay, "wrong-way releases including", moving, "moving targets");
  G.startRun();
  assert.equal(route.section, 0);
  assert.equal(route.mix, 1);
}

// Cruise is unranked. Even repeatedly missing the same planet cannot spend
// a shield, change the target or open the score/revive screen.
{
  const g=start(7, 90), { Game: G, S, CONFIG: C }=g, route=g.run("Route");
  const records=()=>JSON.stringify([S.best,S.lastRun,S.coins,S.lifetimeXP,S.runsPlayed,S.daily,S.missions,S.deaths]);
  const before=records();
  G.startRun(true);
  assert.ok(G.cruise && G.practice() && G.lesson());
  assert.equal(G.orbitSpeed(35), C.CRUISE_ORBIT_CAP);
  assert.equal(G.moveSpeed(100), C.CRUISE_MOVE_CAP);
  assert.equal(G.targetR(100), C.CRUISE_RADIUS_MIN);
  const miss=()=>{
    const cur=G.cur, next=G.next, n=G.rings, score=G.score;
    wait(G,()=>G.predictRelease()==="miss");
    assert.equal(fire(G),"miss");
    assert.equal(G.state,"playing");
    assert.equal(G.cur,cur); assert.equal(G.next,next);
    assert.equal(G.rings,n); assert.equal(G.score,score);
    assert.equal(G.savesLeft,C.FREE_SAVES_PER_RUN);
    assert.equal(G.momentum,0);
  };
  land(G); miss(); miss(); miss();
  const names=g.run('tr("route_names")');
  let movingMiss=false;
  for (let n=2;n<=101;n++){
    if(!movingMiss && G.next.moveAmp>0 && !G.rushing){
      miss(); miss(); movingMiss=true;
    }
    wait(G,()=>G.predictRelease()==="perfect");
    assert.equal(fire(G),"perfect");
    if(C.ROUTE_GATES.includes(n)){
      assert.equal(route.titleLeft,C.ROUTE_TITLE_S);
      assert.equal(route.arrival,names[C.ROUTE_GATES.indexOf(n)]);
      assert.equal(route.mix,0);
    }
    if(n===35){
      assert.equal(route.arrival,"Crimson Nebula");
      assert.equal(route.label,"15 to Frozen Expanse");
    }
  }
  assert.ok(movingMiss);
  wait(G,()=>route.titleLeft===0);
  assert.equal(route.mix,1);
  assert.equal(route.arrival,"Event Horizon");
  assert.ok(G.score>S.best);
  G.bankRun(); G.leaveRun();
  assert.equal(records(),before,"Cruise never banks or changes progression");
  G.replay(); assert.ok(G.cruise && !G.rings && !route.titleLeft && !route.section);
  G.startRun();
  assert.ok(!G.cruise && !G.practice() && !G.guided);
  assert.equal(G.orbitSpeed(35),3.2);
  G.startRun(true); G.startDaily(20600);
  assert.ok(!G.cruise && !G.guided && G.daily);
  assert.equal(G.orbitSpeed(35),3.2);
  const classic=start(7,90,"?classic=1");
  classic.Game.startRun(true);
  assert.ok(!classic.Game.cruise && !classic.Game.rushMode);
  console.log("Cruise OK • static and moving retries, six arrivals, unranked, restart, Play, Classic and Daily isolation");
}

// Delays from the first green frame of each orbit, not a model of human behaviour.
const { Game: G } = start(1);
for (const frames of [15, 21, 27]) {
  for (let seed = 1; seed <= 100; seed++) {
    G.runSeed = seed; G.startRun();
    assert.ok(G.guideEnd > G.guideStart);
    for (let tap = 1; tap <= 3; tap++) {
      wait(G, () => G.guideReady);
      for (let i = 0; i < frames; i++) step(G);
      if (tap === 1 && frames === 15) assert.equal(G.guideReady, true);
      const result = fire(G);
      assert.notEqual(result, "miss");
      if (tap === 1 && frames === 15) assert.equal(result, "perfect");
      assert.equal(G.rushing, tap === 3);
    }
  }
}
console.log("RUSH OK • 100 seeds × 3 delays through tap three, lesson exit, route, charge, lock countdown, score, flight, miss, revive, daily and FX parity");
