// Play through the actual orbit, launch and collision code. No forced captures.
import assert from "node:assert/strict";
import { boot } from "./boot-game.mjs";

function start(seed, best = 0, classic = false) {
  const g = boot(new Map(), { globals: { location: { protocol: "file:", search: classic ? "?classic=1" : "" } } });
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
  const { Game: G } = start(1, 0, true);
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

// Test a fixed delay from the first green frame, not a model of human behaviour.
const sample = start(1);
const G = sample.Game;
for (let seed = 1; seed <= 100; seed++) {
  G.runSeed = seed; G.startRun();
  assert.ok(G.guideEnd > G.guideStart);
  wait(G, () => G.guideReady);
  for (let i = 0; i < 15; i++) step(G);
  assert.equal(G.guideReady, true);
  assert.equal(fire(G), "perfect");
}
console.log("RUSH OK • 100/100 guided openings at 250 ms, charge, decay, score, flight, miss, revive, daily and seeded FX parity");
