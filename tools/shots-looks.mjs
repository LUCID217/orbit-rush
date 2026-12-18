#!/usr/bin/env node
// LOOKS picker screenshots (2026-12-18), phone size 390x844 at DPR 3:
// the picker, a run with obsidian_gold on golden_core, a run with comet_ice
// on emerald_aurora (autopilot releases on PERFECT; shot orbiting just after a landing).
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
await page.evaluate(() => Promise.all([UI.pickLook("skin", "obsidian_gold"), UI.pickLook("world", "golden_core")]));
await page.waitForTimeout(900);
await shot("looks-picker.jpg");

for (const [skin, world] of [["obsidian_gold", "golden_core"], ["comet_ice", "emerald_aurora"]]) {
  await page.evaluate(([s, w]) => Promise.all([UI.pickLook("skin", s), UI.pickLook("world", w)]), [skin, world]);
  await page.evaluate(() => {
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0);
    window.__landed = 0;
    if (!window.__wired) {
      window.__wired = true;
      const cap = Game.capture.bind(Game); Game.capture = p => { cap(p); window.__landed++; };
      const upd = Game.update.bind(Game);
      Game.update = dt => { upd(dt); if (!window.__hold && Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap(); };
    }
    UI.showScreen(null); Game.startRun();
  });
  await page.waitForFunction(() => window.__landed >= 4, null, { timeout: 30000 });
  // shoot while the orb is in flight just after leaving a ring (orb + trail + glitter on screen)
  const n = await page.evaluate(() => window.__landed);
  await page.waitForFunction(k => window.__landed > k, n, { timeout: 10000 });
  await page.evaluate(() => { window.__hold = true; });       // orbit a moment: the orb on its ring, glint and glitter settling
  await page.waitForTimeout(700);
  await page.evaluate(() => { document.getElementById("toasts").style.visibility = "hidden"; });
  await shot(`looks-run-${skin}-on-${world}.jpg`);
  await page.evaluate(() => { document.getElementById("toasts").style.visibility = ""; window.__hold = false; Game.leaveRun(); UI.home(); });
  await page.waitForTimeout(300);
}
await browser.close();
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("shots saved to " + dir);
