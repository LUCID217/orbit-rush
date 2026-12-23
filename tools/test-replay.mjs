#!/usr/bin/env node
// Replay determinism (2026-12-21, planets + shooters): the same run seed and the same taps
// give the same landings, scores, combos and SUPER triggers, build after build.
// Marketing clips are filmed from scripted seed + tap lists, so a look change must never
// move a single landing. The golden trace in tools/replay-golden.json was recorded on
// main 46d4348 (before planets + shooters); this test replays it on the current build.
//   · script A: fixed tap frames (taps land wherever they land, misses included)
//   · script C: lands every shot short of PERFECT (combo resets, GOOD landings)
//   · script B: a "perfect bot" that taps when the traffic light says PERFECT (SUPER triggers)
//   · each script runs with and without a painted planet + shooter worn (looks never change play)
// Usage: node tools/test-replay.mjs [--record]   (exit 1 on failure)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { boot } from "./boot-game.mjs";

const GOLD = path.join(path.dirname(fileURLToPath(import.meta.url)), "replay-golden.json");
const RECORD = process.argv.includes("--record");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

const SCRIPTS = [
  { name: "A-fixed-7", seed: 7, kind: "fixed", taps: [40, 95, 170, 230, 300, 370, 445, 520, 600, 690, 760, 850] },
  { name: "A-fixed-2026", seed: 2026, kind: "fixed", taps: [55, 120, 200, 260, 340, 400, 480, 545, 620, 700] },
  { name: "C-any-landing-11", seed: 11, kind: "land", landings: 25 },
  { name: "B-perfect-7", seed: 7, kind: "perfect", landings: 30 },
  { name: "B-perfect-99", seed: 99, kind: "perfect", landings: 30 },
];

function play(script, looks) {
  const g = boot(new Map(), { seed: 1, globals: { location: { protocol: "file:", search: "?classic=1" } } });
  if (g.error) throw g.error;
  const { Game, S, CONFIG } = g;
  if (looks) {
    // wear a painted planet and shooter when this build has them; an older build just ignores these fields
    S.looks.peak = 99; S.looks.skin = "ruby_fire"; S.looks.planet = "aurora"; S.looks.world = "deep_blue_amber";
  }
  CONFIG.SUPER_CHANCE = [1, 1];            // make SUPER triggers part of the trace
  Game.runSeed = script.seed;
  Game.startRun();
  const trace = [];
  let frame = 0, taps = 0, lastRings = 0, lastState = Game.state;
  const note = ev => trace.push([ev, frame, Game.rings, Game.score, Game.combo, Game.superLeft, Game.savesLeft, Math.round(Game.dot.x * 1000), Math.round(Game.dot.y * 1000)]);
  const MAX = 6000;
  for (; frame < MAX && Game.state === "playing"; frame++) {
    let tap = false;
    if (script.kind === "fixed") tap = script.taps.includes(frame);
    else if (Game.dot.mode === "orbit" && Game.rings < script.landings) {
      const p = Game.predictRelease();
      tap = script.kind === "perfect" ? p === "perfect" : p !== "miss" && p !== "perfect";   // C: every landing a non-PERFECT one
    }
    if (tap && Game.dot.mode === "orbit") { Game.onTap(); taps++; note("tap"); }
    Game.time += 1 / 60; Game.update(1 / 60); Game.fx.hitstop = 0;
    if (Game.rings !== lastRings) { lastRings = Game.rings; note("land"); }
    if (Game.state !== lastState) { lastState = Game.state; note("state:" + Game.state); }
    if (script.kind !== "fixed" && Game.rings >= script.landings && Game.dot.mode === "orbit") break;
  }
  note("end");
  return { trace, taps };
}

const results = {};
for (const sc of SCRIPTS) {
  const plain = play(sc, false), worn = play(sc, true);
  results[sc.name] = plain.trace;
  ok(JSON.stringify(plain.trace) === JSON.stringify(worn.trace), `${sc.name}: wearing a painted planet, shooter and world changes nothing in play (${plain.taps} taps, ${plain.trace.filter(e => e[0] === "land").length} landings)`);
  const replay = play(sc, false);
  ok(JSON.stringify(replay.trace) === JSON.stringify(plain.trace), `${sc.name}: the same seed and taps replay identically in one build`);
}
const supers = Object.values(results).flat().filter(e => e[0] === "land" && e[5] > 0).length;
ok(supers > 0, `the traces include SUPER landings (${supers})`);

if (RECORD) {
  fs.writeFileSync(GOLD, JSON.stringify(results) + "\n");
  console.log("recorded " + GOLD);
} else {
  const gold = JSON.parse(fs.readFileSync(GOLD, "utf8"));
  for (const sc of SCRIPTS) {
    const a = JSON.stringify(results[sc.name]), b = JSON.stringify(gold[sc.name]);
    let at = -1;
    if (a !== b) { const ga = gold[sc.name] || [], ra = results[sc.name]; for (let i = 0; i < Math.max(ga.length, ra.length); i++) if (JSON.stringify(ga[i]) !== JSON.stringify(ra[i])) { at = i; break; } }
    ok(a === b, `${sc.name}: matches the golden trace recorded on main 46d4348` + (at >= 0 ? ` (first difference at event ${at}: ${JSON.stringify(results[sc.name][at])} vs ${JSON.stringify(gold[sc.name][at])})` : ""));
  }
}
console.log(fails ? "REPLAY TEST: FAIL" : "REPLAY TEST: PASS");
process.exit(fails ? 1 : 0);
