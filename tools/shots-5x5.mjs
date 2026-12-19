#!/usr/bin/env node
// Screenshots for the 5x5 pass (2026-12-18): settled close-up camera, Looks grids (orbs, worlds), daily gift, game-over teaser.
// Usage: node tools/shots-5x5.mjs [OUTDIR]   (needs Playwright)
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "_reports/shots"));
fs.mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
await page.addInitScript(() => { try { localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 1, level: 14, best: 42, coins: 1840, streak: 6, muted: true, musicOn: false, looks: { skin: "ruby_fire", world: "sunset_gold", have: [], peak: 14 } })); } catch (e) {} });
await page.goto(pathToFileURL(path.join(root, "www/index.html")).href);
await page.waitForTimeout(1500);
const snap = n => page.screenshot({ path: path.join(out, n + ".png") });
await page.evaluate(() => { S.gift = { day: "", n: 2 }; UI.refreshHome(); });
await snap("5x5-home");
await page.evaluate(() => { UI.showScreen("gift"); UI.renderGift(); }); await snap("5x5-gift");
await page.evaluate(() => { UI.showScreen("looks"); UI.renderLooks(); }); await page.waitForTimeout(600); await snap("5x5-looks-top");
await page.evaluate(() => document.getElementById("lk-worlds").scrollIntoView()); await page.waitForTimeout(200); await snap("5x5-looks-worlds");
await page.evaluate(() => { UI.showScreen(null); Game.startRun(); });
await page.waitForTimeout(1800); await snap("5x5-close-up");
await page.evaluate(() => { Game.state = "over"; UI.showScreen("over"); UI.renderNext(); }); await snap("5x5-gameover");
await browser.close(); console.log("saved shots in " + out);
