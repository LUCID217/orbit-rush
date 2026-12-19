#!/usr/bin/env node
// Premium-look screenshots (2026-12-18): menu, in-game mid-streak, landing
// burst, game over and shop, at phone size (390x844, DPR 3) and desktop
// (1280x800). An autopilot releases when the traffic light says PERFECT.
// Usage: node tools/shots-look.mjs [DIR] [PREFIX]   (default _reports/shots/, no prefix)
// In-game is shot in the default 3/4 camera and again with ?view=top.
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.resolve(process.argv[2] || path.join(root, "_reports/shots"));
fs.mkdirSync(dir, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright");
const url = pathToFileURL(path.join(root, "www/index.html")).href;
const browser = await chromium.launch();
const PREFIX = process.argv[3] || "";
const SIZES = [["phone", 390, 844, 3], ["desktop", 1280, 800, 1]];
const errors = [];

// in the page: a seasoned save so the menu and HUD show real numbers
const SAVE = { v: 1, level: 14, xpInLevel: 2300, lifetimeXP: 26000, best: 42, lastRun: 31, runsPlayed: 60, streak: 6,
  lastDay: "", coins: 1840, owned: { trail: [0, 1, 2], skin: [0, 3], bg: [0, 7], sound: [0], fx: [0, 1] },
  equip: { trail: 0, skin: 0, bg: 0, sound: 0, fx: 1 }, muted: true, musicOn: false, lang: "en", saveCount: 5 };

for (const [name, w, h, dpr] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`${name}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error") errors.push(`${name}: ${m.text()}`); });
  await page.addInitScript(s => { try { localStorage.setItem("orbitRush.save.v1", JSON.stringify(s)); } catch {} }, SAVE);
  await page.goto(url);
  await page.waitForTimeout(3400);   // let the daily-streak toast finish
  const shot = async f => page.screenshot({ path: path.join(dir, `${PREFIX}${name}-${f}.jpg`), type: "jpeg", quality: 82 });
  await shot("menu");

  // autopilot: release on green; stop the world just after a landing to catch the burst
  await page.evaluate(() => {
    /* global Game, UI, Juice */
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0);   // shots show the full look
    window.__auto = true; window.__landed = 0;
    const cap = Game.capture.bind(Game);
    Game.capture = p => { cap(p); window.__landed++; };
    const upd = Game.update.bind(Game);
    Game.update = dt => {
      upd(dt);
      if (window.__auto && Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap();
    };
    window.__freeze = () => { Game.update = () => {}; Game.render = (r => () => {})(Game.render); };
    UI.showScreen(null); Game.startRun();
  });
  await page.waitForFunction(() => Game.combo >= 6, null, { timeout: 30000 });
  await page.waitForTimeout(250);
  await shot("ingame-streak");
  // landing burst: freeze ~90 ms after the next landing
  const n = await page.evaluate(() => window.__landed);
  await page.waitForFunction(k => window.__landed > k, n, { timeout: 10000 });
  await page.waitForTimeout(90);
  await page.evaluate(() => { const r = Game.render.bind(Game); Game.update = () => {}; Game.render = () => {}; });
  await shot("landing-burst");
  // game over: unfreeze by reload-free trick: call die directly
  await page.evaluate(() => { window.__auto = false; });
  await page.reload(); await page.waitForTimeout(600);
  await page.evaluate(() => { UI.showScreen(null); Game.startRun(); Game.score = 37; Game.missMargin = 12; UI.gameOver(); });
  await page.waitForTimeout(700);
  await shot("game-over");
  await page.evaluate(() => { UI.home(); UI.showScreen("unlocks"); UI.renderUnlocks(); });
  await page.waitForTimeout(400);
  await shot("shop");
  await page.evaluate(() => { document.querySelector('#unlocks .tabs button[data-tab="skin"]').click(); });
  await page.waitForTimeout(300);
  await shot("shop-skins");
  // the flat top-down camera, for comparison
  await page.goto(url + "?view=top"); await page.waitForTimeout(600);
  await page.evaluate(() => {
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0);
    const upd = Game.update.bind(Game);
    Game.update = dt => { upd(dt); if (Game.state === "playing" && Game.dot.mode === "orbit" && Game.combo < 6 && Game.predictRelease() === "perfect") Game.onTap(); };
    UI.showScreen(null); Game.startRun();
  });
  await page.waitForFunction(() => Game.combo >= 6, null, { timeout: 30000 });
  await page.waitForTimeout(250);
  await shot("ingame-streak-topview");
  await ctx.close();
}
await browser.close();
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("shots saved to " + dir);
