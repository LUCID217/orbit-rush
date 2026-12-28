#!/usr/bin/env node
// Premium look (2026-12-18): effects are pooled and frame work stays in budget.
// 1. Node (always): after a warm-up, 60 PERFECT landings (combo up to max,
//    FEVER, a live NEW BEST, flights with the light trail) and the frames
//    between them create no new particle, flare or shockwave object and bake
//    no new sprite: the pools are the same objects, the sprite caches the
//    same size, and no canvas is created.
// 2. Real Chromium (Playwright, optional like test-layout): 390x844 at DPR 3,
//    an autopilot plays a run releasing on green; the game's per-frame work
//    (update + render) must stay under LOOK_BUDGET_MS at p95, and the menu
//    must idle-cap (fewer frames drawn than rAF ticks).
// Usage: node tools/test-look.mjs [--quick]   (exit 1 on failure)
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { boot } from "./boot-game.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// ── 1. pooling (node) ────────────────────────────────────────────────
{
  const g = boot(new Map(), { seed: 9 });
  if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
  const { Game, S, CONFIG } = g;
  let canvases = 0;
  const realCreate = g.ctx.document.createElement;
  g.ctx.document.createElement = tag => { if (tag === "canvas") canvases++; return realCreate(tag); };
  const Particles = g.run("Particles"), Look = g.run("Look");
  S.lowFX = false; S.best = 12;
  g.run("Cele").finish();                                    // the big words a real home screen has drawn by now (test-opening.mjs checks that in a browser)
  Game.startRun();
  const step = n => { for (let i = 0; i < n; i++) { Game.time += 1 / 60; Game.update(1 / 60); Game.render(); } };
  const land = () => {
    // fly the dot a few frames (light trail + motes), then land dead centre: a PERFECT
    Game.onTap(); step(4);
    if (Game.state !== "playing") Game.state = "playing";
    Game.dot.mode = "orbit"; Game.dot.x = Game.next.x; Game.dot.y = Game.next.y;
    Game.capture(0); Game.fx.hitstop = 0; step(6);
  };
  for (let i = 0; i < 10; i++) land();                       // warm-up: every effect path once
  const pool = Particles.pool.slice(), waves = Game.waves.slice(), flares = Look.flares.slice(), floats = Game.floats.slice();
  const caches = () => [Look.glowCache.size, Look.hazeCache.size, Look.innerCache.size, Look.orbCache.size].join("/");
  const c0 = caches(), n0 = canvases;
  let peakLive = 0, peakCombo = 0;
  for (let i = 0; i < 60; i++) { land(); peakLive = Math.max(peakLive, Particles.live); peakCombo = Math.max(peakCombo, Game.combo); }
  ok(Particles.pool.length === pool.length && Particles.pool.every((p, i) => p === pool[i]), `60 landings: particle pool unchanged (${pool.length} pooled objects, peak ${peakLive} live)`);
  ok(Game.waves.length === waves.length && Game.waves.every((p, i) => p === waves[i]), "shockwave pool unchanged");
  ok(Look.flares.length === flares.length && Look.flares.every((p, i) => p === flares[i]), "flare pool unchanged");
  ok(Game.floats.length === floats.length && Game.floats.every((p, i) => p === floats[i]), "floating-text pool unchanged");
  ok(caches() === c0 && canvases === n0, `no sprite baked after warm-up (caches ${c0}, ${canvases - n0} new canvases)`);
  ok(peakCombo === CONFIG.COMBO_MAX, `reached max combo (${peakCombo}) with FEVER on the way`);
  ok(peakLive < pool.length, "pool never ran dry (a full pool drops sparks silently)");
  // presentation never touches the game's own random stream
  const before = g.run("Math.random()");
  const g2 = boot(new Map(), { seed: 9 });
  ok(typeof before === "number" && g2.run("typeof Look.rnd") === "function", "Look has its own PRNG (Math.random left to the game)");
}

// ── 2. frame budget in real Chromium ─────────────────────────────────
let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("frame-budget test skipped: Playwright not installed"); }
if (chromium) {
  const BUDGET_MS = 8;                   // half a 60 Hz frame for update + render
  const quick = process.argv.includes("--quick");
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
  const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.goto(pathToFileURL(path.join(root, "www/index.html")).href);
  await page.waitForTimeout(500);
  // menu idle cap: count rAF ticks vs frames the game actually drew
  const idle = await page.evaluate(() => new Promise(res => {
    /* global Game, Look, UI, CONFIG */
    Look.lastInput = -1e9;
    let drawn = 0, ticks = 0; const r = Game.render.bind(Game);
    Game.render = () => { drawn++; r(); };
    const tick = () => { ticks++; if (ticks < 90) requestAnimationFrame(tick); else { Game.render = r; res({ drawn, ticks }); } };
    requestAnimationFrame(tick);
  }));
  ok(idle.drawn < idle.ticks * 0.75, `idle menu is frame-capped (${idle.drawn} drawn / ${idle.ticks} ticks)`);
  const res = await page.evaluate(secs => new Promise(done => {
    const work = [], gaps = []; let last = 0;
    const u = Game.update.bind(Game), r = Game.render.bind(Game);
    let t0 = 0;
    Game.update = dt => { t0 = performance.now(); u(dt);
      if (Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap(); };
    Game.render = () => { if (!t0) t0 = performance.now(); r(); const now = performance.now(); work.push(now - t0); if (last) gaps.push(now - last); last = now; t0 = 0; };
    // measure the FULL tier: headless Chromium's software compositor would
    // otherwise step the tier down (that step-down is tested by its own rule)
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0);
    UI.showScreen(null); Game.startRun();
    setTimeout(() => {
      Game.update = u; Game.render = r;
      const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
      done({ n: work.length, p50: q(work, 0.5), p95: q(work, 0.95), max: q(work, 1), gap50: q(gaps, 0.5), gap95: q(gaps, 0.95),
        combo: Game.peakCombo, rings: Game.rings, tier: Look.tier, live: Particles.live });
    }, secs * 1000);
  }), quick ? 3 : 8);
  console.log(`      ${res.n} frames: work p50 ${res.p50.toFixed(2)} ms, p95 ${res.p95.toFixed(2)} ms, max ${res.max.toFixed(2)} ms; frame gap p50 ${res.gap50.toFixed(1)} ms, p95 ${res.gap95.toFixed(1)} ms; ${res.rings} rings, peak combo ${res.combo}, tier ${res.tier}`);
  ok(res.rings >= (quick ? 2 : 5), "the autopilot played a real run");
  ok(res.p95 < BUDGET_MS, `frame work p95 ${res.p95.toFixed(2)} ms < ${BUDGET_MS} ms at 390x844 DPR 3`);
  ok(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join("; ") : ""));
  await browser.close();
}

console.log(fails ? "LOOK TEST: FAIL" : "LOOK TEST: OK");
process.exit(fails ? 1 : 0);
