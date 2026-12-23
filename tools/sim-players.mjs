#!/usr/bin/env node
// Balance simulator (2026-12-20): automated players drive the REAL game logic
// from www/index.html (booted headless by boot-game.mjs, no browser): the same
// Game.startRun / spawnNext (seeded GRng gameplay stream), orbit integration as
// Game.update, Game.launch + the shared flightStep() / classifyShot(), the real
// capture() (combo, SUPER, flips, score, live XP, missions, level-ups, looks peak),
// freeSave / die and bankRun (coins). Nothing in www/ is changed.
//
// A player model = reaction time (mean/sd, s) + release timing error (sd, ms) + a
// lapse chance (a hurried/late tap with 4x the error). On every ring the player
// finds the IDEAL release (the frame whose real flight passes closest to the
// target's centre) in the first orbit pass at least one reaction time after
// landing, then taps at ideal + N(0, sd), quantised to the 60 Hz frame.
//
// Usage: nice -n 10 node tools/sim-players.mjs [--quick] [--out path.json]
//   modes run: fixed-level runs per profile (L1/L10/L25/L50), spacing 170 vs 195,
//   and careers (fresh save, play until 10 h of play or level 56).
import fs from "node:fs";
import { boot } from "./boot-game.mjs";

const args = process.argv.slice(2);
const QUICK = args.includes("--quick");
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;

export const PROFILES = {
  Beginner: { rtMean: 0.55, rtSd: 0.15, errMs: 85, lapse: 0.05 },
  Casual:   { rtMean: 0.42, rtSd: 0.10, errMs: 60, lapse: 0.03 },
  Good:     { rtMean: 0.34, rtSd: 0.07, errMs: 40, lapse: 0.015 },
  Expert:   { rtMean: 0.28, rtSd: 0.05, errMs: 25, lapse: 0.005 },
  Bot:      { rtMean: 0.25, rtSd: 0,    errMs: 0,  lapse: 0 },
};
const FRAME = 1 / 60;
const RUN_OVERHEAD_S = 4;      // death slow-mo + game over + tap to retry (not simulated; added for "minutes of play")
const RING_CAP = 600;          // a run reaching this many rings is counted "endless" and stopped

// This simulator advances its own constant-speed orbit. Keep it on the
// classic control until it models RUSH expiry and the opening coach.
const g = boot(new Map(), { seed: 4242, globals: { location: { protocol: "file:", search: "?classic=1" } } });
console.error("Classic rules only. For the momentum preview use tools/test-rush.mjs.");
if (g.error) { console.error("game didn't boot: " + g.error.message); process.exit(1); }
const { Game: G, CONFIG, S } = g;
const flightStep = g.run("flightStep"), ringXAt = g.run("ringXAt");
const FL_CAP = g.run("FLIGHT_CAPTURE"), FL_MISS = g.run("FLIGHT_MISS");
const C0 = JSON.parse(JSON.stringify(CONFIG, (k, v) => (typeof v === "function" ? undefined : v)));
G.vw = 480; G.vh = 853; G.cssW = 0;      // a 9:16 phone in virtual units (480 wide)

// our own PRNG for the player model (never touches the game's streams)
let ps = 1;
const prand = () => { ps = (ps + 0x6D2B79F5) >>> 0; let t = Math.imul(ps ^ (ps >>> 15), ps | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = () => { let u = 0; while (!u) u = prand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * prand()); };

// one frame of the orbit, as Game.update does it
function orbitFrame(d, cur, t, dt) {
  d.orbR += (d.orbRT - d.orbR) * (1 - Math.exp(-dt * 10));
  d.angle += d.dir * d.omega * dt;
  const cx = ringXAt(cur, t);
  d.x = cx + Math.cos(d.angle) * d.orbR;
  d.y = cur.y + Math.sin(d.angle) * d.orbR;
}
// exact outcome of a release from dot state `st` at game time t (real launch + flightStep)
const sim = {};
function flyFrom(st, t) {
  const d = G.dot, keep = [d.x, d.y, d.angle, d.dir];
  d.x = st.x; d.y = st.y; d.angle = st.angle; d.dir = st.dir;
  G.launch(sim);
  d.x = keep[0]; d.y = keep[1]; d.angle = keep[2]; d.dir = keep[3];
  const h = CONFIG.FLIGHT_STEP_S, ring = G.next, n = Math.ceil(CONFIG.FLIGHT_PREDICT_MAX_S / h);
  for (let i = 0; i < n; i++) {
    t += h;
    const r = flightStep(sim, ring, t, h);
    if (r === FL_CAP) return { cap: true, perp: sim.perp, t };
    if (r === FL_MISS) return { cap: false, miss: Math.max(0, sim.minDist - ring.r), t };
  }
  return { cap: false, miss: Math.max(0, sim.minDist - ring.r), t };
}
// cheap closest-approach estimate (straight line, ring x at the arrival time)
function approxPerp(st, t) {
  const vx = -Math.sin(st.angle) * st.dir, vy = Math.cos(st.angle) * st.dir, ring = G.next;
  let cx = ringXAt(ring, t);
  for (let k = 0; k < 2; k++) {
    const s = (cx - st.x) * vx + (ring.y - st.y) * vy;
    if (s <= 0) return 1e9;
    cx = ringXAt(ring, t + s / CONFIG.FLY_SPEED);
  }
  const s = (cx - st.x) * vx + (ring.y - st.y) * vy;
  if (s <= 0) return 1e9;
  return Math.abs((cx - st.x) * vy - (ring.y - st.y) * vx);
}

// plays one ring: returns "land" | "save" | "die", advancing game time
function playRing(P, stats) {
  const d = G.dot, cur = G.cur, omega = d.omega;
  const period = 2 * Math.PI / omega;
  const rt = Math.max(0.12, P.rtMean + gauss() * P.rtSd);
  const kRT = Math.ceil(rt / FRAME), kEnd = kRT + Math.ceil(period / FRAME) + 2;
  // look ahead frame by frame (copy of the dot), find the ideal frame in the first pass after RT
  const st = { x: d.x, y: d.y, angle: d.angle, dir: d.dir, orbR: d.orbR, orbRT: d.orbRT, omega };
  const states = [];
  let t = G.time, best = 1e9, kBest = -1;
  for (let k = 1; k <= kEnd + 30; k++) {
    t += FRAME; orbitFrame(st, cur, t, FRAME);
    states.push({ x: st.x, y: st.y, angle: st.angle, dir: st.dir, t });
    if (k >= kRT && k <= kEnd) { const p = approxPerp(st, t); if (p < best) { best = p; kBest = k; } }
  }
  // refine on the real flight around the estimate
  let kIdeal = kBest, bestPerp = 1e9;
  for (let k = Math.max(1, kBest - 3); k <= Math.min(states.length, kBest + 3); k++) {
    const o = flyFrom(states[k - 1], states[k - 1].t);
    if (o.cap && o.perp < bestPerp) { bestPerp = o.perp; kIdeal = k; }
  }
  let errS = gauss() * P.errMs / 1000;
  if (prand() < P.lapse) errS *= 4;
  let k = Math.max(1, Math.round(kIdeal + errS / FRAME));
  while (k > states.length) { // beyond the look-ahead: extend
    const s0 = states[states.length - 1]; const s1 = { ...s0, orbR: st.orbR, orbRT: st.orbRT, omega };
    let tt = s0.t + FRAME; orbitFrame(s1, cur, tt, FRAME); st.orbR = s1.orbR;
    states.push({ x: s1.x, y: s1.y, angle: s1.angle, dir: s1.dir, t: tt });
  }
  // advance the real dot k frames (same integration), then release through the real code
  for (let i = 0; i < k; i++) { G.time += FRAME; orbitFrame(d, cur, G.time, FRAME); }
  const ring = G.next;
  const shot = { ring: G.rings, r: ring.r, moving: ring.moveAmp > 0, dirChanged: stats.flipPending, omega, superOn: G.superLeft > 0 };
  G.onTap();
  d.simT = G.time;
  const h = CONFIG.FLIGHT_STEP_S, n = Math.ceil(CONFIG.FLIGHT_PREDICT_MAX_S / h);
  let res = FL_MISS;
  for (let i = 0; i < n; i++) {
    d.simT += h;
    res = flightStep(d, ring, d.simT, h);
    if (res !== 0) break;
  }
  G.time = d.simT;
  const dirBefore = d.dir;
  if (res === FL_CAP) {
    const rp0 = G.runPerfects;   // the game's own PERFECT counter (SUPER landings hold the combo, review 2 F2)
    G.capture(d.perp); G.fx.hitstop = 0;
    stats.flipPending = d.dir !== dirBefore;
    shot.out = G.runPerfects > rp0 ? "perfect" : "hit";
    return shot;
  }
  const margin = Math.max(0, d.minDist - ring.r);
  shot.out = "miss"; shot.margin = margin;
  if (G.savesLeft > 0) { G.freeSave(margin); stats.flipPending = false; shot.saved = true; }
  else { G.die(margin); shot.dead = true; }
  return shot;
}

let HZ = null; // hazard accumulator for the current batch (per-shot miss rate by condition)
function hzAdd(H, s) {
  const add = (k, miss) => { const b = (H[k] ||= { shots: 0, miss: 0 }); b.shots++; if (miss) b.miss++; };
  const miss = s.out === "miss";
  const k = s.ring < 5 ? "a 0-4 (warm-up)" : s.ring < 8 ? "b 5-7" : s.ring < 11 ? "c 8-10 (moving starts)" : s.ring < 15 ? "d 11-14" : s.ring < 25 ? "e 15-24" : s.ring < 40 ? "f 25-39" : s.ring < 60 ? "g 40-59" : "h 60+";
  add("ring " + k, miss);
  if (s.ring >= CONFIG.FLIP_START_N) add(s.dirChanged ? "z after a flip" : "z no flip", miss);
  if (s.ring >= 15 && s.ring < 40) add(s.dirChanged ? "x rings 15-39, after a flip" : "x rings 15-39, no flip", miss);
  if (s.ring >= CONFIG.MOVE_START_N) add("y r " + (s.r < 34 ? "<34" : s.r < 40 ? "34-40" : s.r < 46 ? "40-46" : "46+"), miss);
}
// one run from the current save; returns a summary (and per-ring shot list for death stats)
function playRun(P, { level } = {}) {
  if (level != null) { S.level = level; S.xpInLevel = 0; }
  G.runSeed = (prand() * 4294967296) >>> 0;
  G.startRun();
  G.time = 0; // game time per run (SUPER cooldown uses it)
  const stats = { flipPending: false };
  const t0 = G.time, coins0 = S.coins, xp0 = S.lifetimeXP;
  let supers = 0, wasSuper = false, legendary = 0, shots = [], deathShot = null, saveShot = null, endless = false;
  for (;;) {
    const sh = playRing(P, stats);
    if (G.superLeft > 0 && !wasSuper) supers++;
    wasSuper = G.superLeft > 0;
    const tierNow = G.tierRank();   // celebration tier (real-PERFECT streak; LEGENDARY at LEGENDARY_STREAK)
    if (tierNow === CONFIG.COMBO_MAX && (!shots.length || shots[shots.length - 1].tier < CONFIG.COMBO_MAX)) legendary++;
    sh.combo = G.combo; sh.tier = tierNow;
    shots.push(sh);
    if (HZ) hzAdd(HZ, sh);
    if (sh.saved) saveShot = sh;
    if (sh.dead) { deathShot = sh; break; }
    if (G.rings >= RING_CAP) { endless = true; break; }
  }
  G.bankRun(); G.state = "over";
  if (level != null) { S.level = level; S.xpInLevel = 0; }
  const perfects = shots.filter(s => s.out === "perfect").length;
  return { score: G.score, rings: G.rings, secs: G.time - t0, supers, legendary, peakCombo: G.peakCombo,
    coins: S.coins - coins0, xp: S.lifetimeXP - xp0, perfects, shots: shots.length, deathShot, saveShot, endless, flips: G.flipsSeen };
}

function freshSave() {
  const D = JSON.parse(JSON.stringify(g.DEFAULT_SAVE));
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, D);
  S.looks.peak = Math.max(1, S.level | 0); S.missions = []; g.run("Missions.ensure()");
}
function setConfig(over) { Object.assign(CONFIG, JSON.parse(JSON.stringify(C0)), over || {}); }

const q = (arr, p) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);

function batch(P, n, level, cfg) {
  setConfig(cfg);
  freshSave();
  const runs = [];
  for (let i = 0; i < n; i++) { G.flipsSeen = 0; runs.push(playRun(P, { level })); }
  return runs;
}
function summarise(runs) {
  const sc = runs.map(r => r.score), rg = runs.map(r => r.rings), sec = runs.map(r => r.secs);
  const tot = mean(sec) + RUN_OVERHEAD_S;
  const deaths = runs.map(r => r.deathShot).filter(Boolean);
  return {
    runs: runs.length, scoreMed: q(sc, 0.5), scoreP90: q(sc, 0.9), scoreMean: +mean(sc).toFixed(1),
    ringsMed: q(rg, 0.5), ringsP90: q(rg, 0.9), secsMed: +q(sec, 0.5).toFixed(1), secsP90: +q(sec, 0.9).toFixed(1),
    superPerRun: +mean(runs.map(r => r.supers)).toFixed(3), runsWithSuper: +(runs.filter(r => r.supers > 0).length / runs.length).toFixed(3),
    legendaryPerRun: +mean(runs.map(r => r.legendary)).toFixed(3), runsWithLegendary: +(runs.filter(r => r.legendary > 0).length / runs.length).toFixed(3),
    perfectRate: +(mean(runs.map(r => r.perfects)) / mean(runs.map(r => r.shots))).toFixed(3),
    coinsPerMin: +(mean(runs.map(r => r.coins)) / tot * 60).toFixed(1), xpPerMin: +(mean(runs.map(r => r.xp)) / tot * 60).toFixed(0),
    endless: +(runs.filter(r => r.endless).length / runs.length).toFixed(4),
    death: deathStats(deaths),
  };
}
// where deaths cluster: hazard = deaths at a ring index / runs that reached it
function deathStats(deaths) {
  const by = (f) => { const m = {}; for (const d of deaths) { const k = f(d); m[k] = (m[k] || 0) + 1; } return m; };
  return {
    byRing: by(d => d.ring < 5 ? "0-4 easy" : d.ring < 8 ? "5-7" : d.ring < 15 ? "8-14" : d.ring < 25 ? "15-24" : d.ring < 40 ? "25-39" : d.ring < 60 ? "40-59" : "60+"),
    afterFlip: deaths.filter(d => d.dirChanged).length / (deaths.length || 1),
    moving: deaths.filter(d => d.moving).length / (deaths.length || 1),
    ringR: q(deaths.map(d => d.r), 0.5),
    nearMiss: deaths.filter(d => d.margin <= CONFIG.NEAR_MISS_SHOW_PX).length / (deaths.length || 1),
  };
}
// career: fresh save, keep playing; record play-minutes at each level and coins
function career(P, maxMin, cfg) {
  setConfig(cfg); freshSave();
  let tPlay = 0, runs = 0; const atLevel = { 1: 0 }; const coinsAt = []; let coinTotal = 0;
  const lvlSkin = CONFIG.LOOK_LVL_SKIN, lvlWorld = CONFIG.LOOK_LVL_WORLD;
  const scoreByLevel = {};
  while (tPlay < maxMin * 60 && S.level < 56) {
    const L0 = S.level; G.flipsSeen = 0;
    const r = playRun(P, {});
    runs++; tPlay += r.secs + RUN_OVERHEAD_S; coinTotal += r.coins;
    (scoreByLevel[L0] ||= []).push(r.score);
    for (let L = L0 + 1; L <= S.level; L++) if (atLevel[L] == null) atLevel[L] = tPlay / 60;
    coinsAt.push([tPlay / 60, coinTotal]);
  }
  return { atLevel, runs, minutes: tPlay / 60, coins: coinTotal, level: S.level, coinsAt, scoreByLevel };
}

// ───────────────────────────────── main
const t00 = Date.now();
const lap = m => process.stderr.write(`${m}  [${((Date.now() - t00) / 1000).toFixed(0)} s]\n`);
const out = { rules: "classic", profiles: PROFILES, ringCap: RING_CAP, overheadS: RUN_OVERHEAD_S, fixed: {}, hazard: {}, spacing: {}, careers: {}, counts: {} };
let total = 0;
const K = QUICK ? 0.05 : 1;
const N = { Beginner: 6000, Casual: 5000, Good: 2500, Expert: 1200, Bot: 30 };
const hzOut = H => Object.fromEntries(Object.entries(H).sort().map(([k, b]) => [k, { shots: b.shots, missPct: +(100 * b.miss / b.shots).toFixed(2) }]));

// --variant '<json CONFIG overrides>' [--profiles A,B] [--runs n] [--level L] [--career min]: test one proposed change only
if (args.includes("--variant")) {
  const over = JSON.parse(args[args.indexOf("--variant") + 1]);
  const names = args.includes("--profiles") ? args[args.indexOf("--profiles") + 1].split(",") : ["Beginner", "Casual", "Good", "Expert"];
  const n = args.includes("--runs") ? +args[args.indexOf("--runs") + 1] : 1500;
  const lvl = args.includes("--level") ? +args[args.indexOf("--level") + 1] : 1;
  const cmin = args.includes("--career") ? +args[args.indexOf("--career") + 1] : 0;
  const res = {};
  for (const name of names) {
    res[name] = {};
    for (const [tag, cfg] of [["now", {}], ["variant", over]]) {
      HZ = {};
      const s = summarise(batch(PROFILES[name], n, lvl, cfg));
      total += n;
      const pick = ({ scoreMed, ringsMed, secsMed, perfectRate, superPerRun, runsWithSuper, legendaryPerRun, runsWithLegendary, coinsPerMin, xpPerMin }) => ({ scoreMed, ringsMed, secsMed, perfectRate, superPerRun, runsWithSuper, legendaryPerRun, runsWithLegendary, coinsPerMin, xpPerMin });
      res[name][tag] = pick(s); res[name][tag].hazard = hzOut(HZ);
      if (cmin) { const cr = career(PROFILES[name], cmin, cfg); total += cr.runs; res[name][tag].careerAtLevel = Object.fromEntries([5, 10, 20, 30, 40, 50, 55].map(l => [l, cr.atLevel[l] != null ? +cr.atLevel[l].toFixed(1) : null])); }
    }
    lap(`variant ${name} done`);
  }
  console.log(JSON.stringify({ variant: over, level: lvl, runs: n, res }, null, 1));
  process.exit(0);
}
// 1. fixed-level runs (level held constant), L1 also feeds the hazard table
for (const [name, P] of Object.entries(PROFILES)) {
  out.fixed[name] = {};
  for (const L of [1, 10, 25, 50]) {
    if (name === "Bot" && (L === 10 || L === 25)) continue;
    HZ = L === 1 ? {} : null;
    const runs = batch(P, Math.max(10, Math.round(N[name] * K * (L === 1 ? 1 : 0.5))), L);
    total += runs.length;
    out.fixed[name]["L" + L] = summarise(runs);
    if (L === 1) out.hazard[name] = hzOut(HZ);
    lap(`${name} L${L}: ${runs.length} runs, med ${out.fixed[name]["L" + L].scoreMed}`);
  }
}
HZ = null;
// 2. ring spacing 170 vs 195 (TARGET_DIST_MIN; max stays 250), level 1
for (const [name, P] of Object.entries(PROFILES)) {
  if (name === "Bot") continue;
  out.spacing[name] = {};
  for (const dmin of [170, 195]) {
    HZ = {};
    const runs = batch(P, Math.max(10, Math.round(N[name] * K * 0.6)), 1, { TARGET_DIST_MIN: dmin });
    total += runs.length;
    out.spacing[name][dmin] = summarise(runs); out.spacing[name][dmin].hazard = hzOut(HZ);
    lap(`spacing ${dmin} ${name}: med ${out.spacing[name][dmin].scoreMed}`);
  }
}
HZ = null;
// 3. careers: fresh save, play until MAXMIN minutes or level 56 (all looks by level)
const MAXMIN = QUICK ? 30 : 360, NC = { Beginner: 6, Casual: 6, Good: 5, Expert: 4 };
for (const [name, P] of Object.entries(PROFILES)) {
  if (name === "Bot") continue;
  out.careers[name] = [];
  for (let c = 0; c < (QUICK ? 1 : NC[name]); c++) {
    const cr = career(P, MAXMIN);
    total += cr.runs;
    cr.coinsAt = cr.coinsAt.filter((_, i) => i % 25 === 0);
    cr.scoreByLevel = Object.fromEntries(Object.entries(cr.scoreByLevel).map(([L, a]) => [L, [a.length, q(a, 0.5)]]));
    out.careers[name].push(cr);
    lap(`career ${name} #${c}: ${cr.runs} runs, ${cr.minutes.toFixed(0)} min, level ${cr.level}`);
  }
}
out.totalRuns = total; out.cpuSeconds = (Date.now() - t00) / 1000;
fs.writeFileSync(OUT || "/tmp/sim-out.json", JSON.stringify(out, null, 1));
console.log(`total runs ${total}, ${out.cpuSeconds.toFixed(0)} s`);
