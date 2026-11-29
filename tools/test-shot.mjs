#!/usr/bin/env node
// Brief 006: the traffic light never lies. Deterministic; no browser needed.
// For thousands of shots (static and moving rings, random and razor-edge
// release moments) it asks Game.predictRelease() what a release now scores,
// releases, then plays the flight with jittery frame times (30–144 fps plus
// lag spikes) and asserts the real outcome (perfect / hit / miss) is the one
// the light showed. Also asserts capture() scores through classifyShot().
// Usage: node tools/test-shot.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

const r = boot(new Map(), { seed: 777 });
if (r.error) { console.log("FAIL: game didn't boot: " + r.error.message); process.exit(1); }
const { Game: G, CONFIG } = r;

let s = 99;
const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; };
const frameDt = () => (rnd() < 0.03 ? 0.1 : 1 / (30 + rnd() * 114)); // 30–144 fps, occasional spike

function step(dt) { G.time += dt; G.update(dt); }  // what Game.frame() does

// Plays one shot from the current orbit; returns [predicted, actual].
function shoot() {
  const pred = G.predictRelease();
  const rings = G.rings, perfects = G.runPerfects;
  G.onTap();
  for (let i = 0; i < 5000 && G.state === "playing" && G.dot.mode === "fly"; i++) step(frameDt());
  const actual = G.rings > rings ? (G.runPerfects > perfects ? "perfect" : "hit") : "miss";
  return [pred, actual];
}

// New run with the next ring as ring number n (n ≥ MOVE_START_N moves).
function setUp(n) {
  G.startRun();
  G.savesLeft = 0;
  G.rings = n; G.spawnNext();
  G.dot.omega = G.orbitSpeed(n);
  step(1 / 60);
}

let fails = 0, trials = 0;
const seen = { static: {}, moving: {} };
const mismatches = [];
function record(kind, [pred, actual], how) {
  trials++;
  seen[kind][actual] = (seen[kind][actual] || 0) + 1;
  if (pred !== actual) { fails++; if (mismatches.length < 5) mismatches.push(`${kind} ${how}: light said ${pred}, shot was ${actual}`); }
}

// 1. Random release moments.
for (let i = 0; i < 1500; i++) {
  const n = i % 3 === 0 ? Math.floor(rnd() * CONFIG.MOVE_START_N) : CONFIG.MOVE_START_N + Math.floor(rnd() * 60);
  setUp(n);
  const orbitT = rnd() * 3;
  for (let t = 0; t < orbitT; t += 1 / 60) step(1 / 60);
  record(n >= CONFIG.MOVE_START_N ? "moving" : "static", shoot(), "random release");
}

// 2. Razor-edge releases: step the orbit in tiny increments and release
//    exactly when the light changes colour (the hardest cases to get right).
let edges = 0;
for (let i = 0; i < 400 && edges < 600; i++) {
  const n = CONFIG.MOVE_START_N + Math.floor(rnd() * 60);
  setUp(n);
  let prev = G.predictRelease();
  for (let k = 0; k < 4000; k++) {
    step(1 / 1000);
    const now = G.predictRelease();
    if (now !== prev) { edges++; record("moving", shoot(), `edge ${prev}→${now}`); break; }
    prev = now;
  }
}

for (const m of mismatches) console.log("      " + m);
const cov = k => Object.entries(seen[k]).map(([a, c]) => `${a} ${c}`).join(", ");
console.log(`      ${trials} shots; static: ${cov("static")}; moving: ${cov("moving")}; ${edges} edge releases`);
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
ok(fails === 0, `the traffic light matched every shot's outcome (${trials - fails}/${trials})`);
ok(["perfect", "hit", "miss"].every(a => seen.moving[a] > 20 && seen.static[a] > 5), "covered perfect, hit and miss on static and moving rings");
ok(edges > 100, `tested ${edges} releases at the exact moment the light changes`);

// The off-screen bounds end flights in Game.update but aren't simulated by the
// light (review 011 #3): they must stay outside every ring, or green could lie.
{
  const edge = CONFIG.SPAWN_MARGIN_PX - CONFIG.MOVE_AMP_MAX - CONFIG.TARGET_R_BASE;
  ok(edge > -CONFIG.FLIGHT_OFF_SIDE_PX, `a ring's outer edge (x ≥ ${edge}) stays inside the side bound (−${CONFIG.FLIGHT_OFF_SIDE_PX})`);
}

// capture() scores through classifyShot(): at the perfect threshold exactly.
setUp(0);
const ring = G.next, before = G.runPerfects;
G.capture(ring.r * ring.pf);
ok(G.runPerfects === before + 1, "a capture exactly on the perfect threshold scores perfect (classifyShot)");

console.log(fails ? "SHOT TEST: FAIL" : "SHOT TEST: OK");
process.exit(fails ? 1 : 0);
