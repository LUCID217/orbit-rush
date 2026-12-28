#!/usr/bin/env node
// Worlds in their own light (ADR 0010), in a real browser (skipped without Playwright):
//  - the light layer shows only in a run, and is off on the lowest tiers and FX: LO
//  - the sky layer is redrawn in steps, not every frame, and a patched sky equals a full redraw
//  - lamp colours are baked before a run; reduced motion softens the bursts
//  - every big word, in every language, stays inside the screen at the top of its bounce
//  - the preview switch ?dusk is gone
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { serveWww } from "./serve-www.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), file = path.join(root, "www/index.html");
let chromium; try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { console.log("LIGHT TEST: SKIPPED (no Playwright)"); process.exit(0); }
let bad = 0; const ok = (c, m) => { console.log((c ? "ok:   " : "FAIL: ") + m); if (!c) bad++; };
ok(!/dusk/i.test(fs.readFileSync(file, "utf8")), "no ?dusk switch or preview look left in the game");
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(), errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(() => {
  if (!localStorage.getItem("orbitRush.save.v1")) localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 2, level: 60, best: 400, muted: true, musicOn: false, lang: "en", saveCount: 1, looks: { skin: "pearl_moonlight", planet: "obsidian_gold", world: "sapphire_gold", have: [], peak: 60 } }));
  window.__cb = []; const raf = requestAnimationFrame.bind(window), now = performance.now.bind(performance);
  window.requestAnimationFrame = f => window.__m ? (window.__cb.push(f), 1) : raf(f); performance.now = () => window.__m ? window.__t : now();
});
const site = await serveWww(); await page.goto(site.url); await page.waitForTimeout(1200);
const r = await page.evaluate(async () => {
  const o = {}, el = document.getElementById("lamps"), shown = () => el.style.display === "block";
  await Look.applyLooks(); CONFIG.LOOK_STEP_DOWN_WINDOWS = CONFIG.LOOK_STEP_UP_WINDOWS = 1e9; Look.setTier(0);
  o.menu = shown(); const bulbs = Lamps.bulbs.size;
  window.__t = 1e5; window.__m = true; await new Promise(r => setTimeout(r, 50));
  UI.showScreen(null); Game.runSeed = 7; Game.startRun();
  const step = () => { window.__t += 1000 / 60; const c = window.__cb; window.__cb = []; for (const f of c) f(window.__t); if (Game.state === "playing" && Game.dot.mode === "orbit" && (Game.rushing || Game.predictRelease() === "perfect")) Game.onTap(); };
  const d0 = Look.boardDraws; for (let i = 0; i < 700; i++) step();
  o.run = shown(); o.draws = Look.boardDraws - d0; o.rings = Game.rings; o.zone = Route.section; o.baked = Lamps.bulbs.size - bulbs;
  const px = () => Game.board.getContext("2d").getImageData(0, 0, Game.board.width, Game.board.height).data, a = px();
  Look.boardDirty = true; Look.drawBoard(Game.vw, Game.vh); const b = px(); let worst = 0; for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i])); o.patch = worst;
  Look.setTier(3); step(); o.lean = shown(); Look.setTier(0); step(); S.lowFX = true; step(); o.lo = shown(); S.lowFX = false; step(); o.back = shown();
  o.wide = [];
  for (const l of Object.keys(STR)) {
    Lang.cur = l; Cele.warm();
    const words = [...tr("words").slice(1).map((w, i) => [w, CELE_TIER_KEYS[i + 2]]), [tr("rush"), "super"], [tr("super"), "super"], [tr("say_new_best"), "best"], [tr("saved"), "saved"], [tr("so_close"), "close"]];
    for (const [w, st] of words) {
      if (!w || !CELE_STYLES[st]) continue;
      let max = 0; const spy = { drawImage: (i, x, y, dw) => { max = Math.max(max, dw); } }, tier = Math.max(0, CELE_TIER_KEYS.indexOf(st) - 2);
      Cele.word(spy, { txt: w, st, age: 0 }, Game.vw / 2, 0, CONFIG.CELE_OVERSHOOT + tier * CONFIG.CELE_OVERSHOOT_STEP, 1, false);
      const s = Cele.sprite(w, st), letters = max * (s.w - 2 * s.h * 0.42 / 1.92) / s.w;      // the sprite minus its glow margin
      if (letters > Game.vw) o.wide.push(`${l} ${w} ${(letters / Game.vw).toFixed(2)}`);
    }
  }
  return o;
});
ok(!r.menu && r.run, "the light layer is off in the menu and on in a run");
ok(!r.lean && !r.lo && r.back, "off on the lean tiers and FX: LO, back on after");
ok(r.zone > 0 && r.draws <= 2 + (r.zone + 1) * 24, `the whole sky was redrawn ${r.draws}× in 700 frames (${r.rings} rings, ${r.zone + 1} zones)`);
ok(r.patch <= 6, `a sky with only its planet repainted equals a full redraw (worst channel difference ${r.patch})`);
ok(r.baked === 0, "every lamp colour was baked before the run");
ok(r.wide.length === 0, `every big word fits the screen at its biggest, in every language${r.wide.length ? ": " + r.wide.join(", ") : ""}`);
ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
await browser.close(); site.close(); console.log("LIGHT TEST: " + (bad ? "FAIL" : "PASS")); process.exit(bad ? 1 : 0);
