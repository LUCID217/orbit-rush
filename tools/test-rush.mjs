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
  G.onTap();
  assert.equal(G.dot.home, false, "RUSH never steers a shot");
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
    assert.equal(G.superLeft, 0);
  }
  assert.equal(G.score, 9, "trigger landing is not doubled");
  assert.equal(G.rushEntries, 1);
}

{
  const { Game: G, S, CONFIG: C } = start(7);
  const keys = Object.keys(S);
  activate(G);
  assert.equal(G.dot.omega, G.orbitSpeed(3)*C.RUSH_SPEED);
  land(G);
  assert.equal(G.score, 19);
  assert.equal(G.runPerfects, 4);
  assert.equal(G.rushLandings, 1);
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
  wait(G, () => !G.rushing);
  assert.ok(G.lapAngle >= 2*Math.PI);
  assert.equal(G.momentum, 0);
  assert.equal(G.dot.omega, G.orbitSpeed(G.rings));
  assert.equal(G.state, "playing");
  assert.equal(G.savesLeft, 1);
  land(G, "perfect", 2);
  assert.equal(G.score, 14, "second lap is not doubled");
  G.startRun(); activate(G);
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
}
function trace(seed, low) {
  const g = start(seed, 100), G = g.Game;
  g.S.lowFX = low;
  g.run("Look").still = low;
  const out = [];
  for (let i = 0; i < 35; i++) {
    wait(G, () => G.predictRelease() === "perfect");
    fire(G);
    assert.equal(G.superLeft, 0);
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
  assert.ok(G.rushing && !G.lesson() && G.coaching());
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
  for (let n = 1; n <= 101; n++) {
    wait(G, () => G.predictRelease() === "perfect");
    fire(G);
    assert.equal(route.section, gates.filter(gate => gate <= n).length - 1);
    assert.ok(route.arrival && route.label);
  }
  G.startRun();
  assert.equal(route.section, 0);
  assert.equal(route.mix, 1);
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
console.log("RUSH OK • 100 seeds × 3 delays through tap three, lesson exit, route, charge, decay, score, flight, miss, revive, daily and FX parity");
