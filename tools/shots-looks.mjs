#!/usr/bin/env node
// LOOKS picker screenshots (2026-12-18), phone size 390x844 at DPR 3:
// the picker (orbs, then the worlds row), runs on black and white marble, and a SUPER
// moment (autopilot releases on PERFECT; SUPER forced on for the shot).
// Usage: node tools/shots-looks.mjs [DIR] [BASE_URL]   (default _reports/shots/, the local www/index.html)
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.resolve(process.argv[2] || path.join(root, "_reports/shots"));
fs.mkdirSync(dir, { recursive: true });
const url = process.argv[3] || pathToFileURL(path.join(root, "www/index.html")).href;
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(() => { try { if (!localStorage.getItem("orbitRush.save.v1")) localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 1, level: 14, best: 42, coins: 1840, streak: 6, muted: true, musicOn: false, lang: "en", lastDay: "x", saveCount: 1 })); } catch {} });
await page.goto(url);
await page.waitForTimeout(3400);
const shot = f => page.screenshot({ path: path.join(dir, f), type: "jpeg", quality: 86 });

await page.click("#btn-looks");
await page.evaluate(() => Promise.all([UI.pickLook("skin", "pearl_moonlight"), UI.pickLook("world", "black_marble_gold")]));
await page.waitForTimeout(900);
await shot("looks-picker.jpg");
// scrolled to the worlds row (luxe first)
await page.evaluate(() => { const s = document.getElementById("looks"); s.scrollTop = s.scrollHeight; });
await page.waitForTimeout(400);
await shot("looks-picker-worlds.jpg");

const run = async (skin, world, file, superMode) => {
  await page.evaluate(([s, w]) => Promise.all([UI.pickLook("skin", s), UI.pickLook("world", w)]), [skin, world]);
  await page.evaluate(sup => {
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0);
    CONFIG.SUPER_CHANCE = sup ? [1, 1] : [0, 0]; if (sup) CONFIG.SUPER_HITS_MIN = 6; window.__holdOnSuper = sup;
    window.__landed = 0; window.__hold = false;
    if (!window.__wired) {
      window.__wired = true;
      const cap = Game.capture.bind(Game); Game.capture = p => { cap(p); window.__landed++; if (window.__holdOnSuper && Game.superHits === 1) window.__hold = true; };
      const upd = Game.update.bind(Game);
      Game.update = dt => { upd(dt); if (!window.__hold && Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap(); };
    }
    UI.showScreen(null); Game.startRun();
  }, superMode);
  if (superMode) {
    await page.waitForFunction(() => window.__hold, null, { timeout: 30000 });
    await page.waitForTimeout(250);
  } else {
    await page.waitForFunction(() => window.__landed >= 4, null, { timeout: 30000 });
    const n = await page.evaluate(() => window.__landed);
    await page.waitForFunction(k => window.__landed > k, n, { timeout: 10000 });
    await page.evaluate(() => { window.__hold = true; });
    await page.waitForTimeout(700);
  }
  await page.evaluate(() => { document.getElementById("toasts").style.visibility = "hidden"; });
  await shot(file);
  await page.evaluate(() => { document.getElementById("toasts").style.visibility = ""; window.__hold = false; Game.leaveRun(); UI.home(); });
  await page.waitForTimeout(300);
};
await run("pearl_moonlight", "black_marble_gold", "looks-run-black_marble_gold.jpg", false);
await run("obsidian_gold", "white_marble_gold", "looks-run-white_marble_gold.jpg", false);
await run("prism_rainbow", "champagne_sparkle", "looks-super.jpg", true);
await browser.close();
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("shots saved to " + dir);
