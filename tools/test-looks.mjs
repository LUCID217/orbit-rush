#!/usr/bin/env node
// LOOKS picker (2026-12-18), in real Chromium (Playwright, optional like test-layout):
//   · Home → Looks opens the picker with Classic + every painted orb and world
//   · picking an orb and a world swaps them in once decoded (Look ids), the
//     save remembers both, and a reload brings them back
//   · the world's ring and trail colours are in use; Classic goes back to the shop look
//   · a picture that fails to load falls back to the procedural look (no crash, no blank orb)
//   · every asset in the catalog exists on disk
// Old saves without `looks` load with the classic default: tools/test-save.mjs.
// Usage: node tools/test-looks.mjs   (exit 1 on failure)
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// assets on disk (always)
const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
const ids = re => [...(html.match(re)?.[1] || "").matchAll(/id:"([a-z_]+)"/g)].map(m => m[1]);
const skins = ids(/const LOOK_SKINS=\[([\s\S]*?)\];/), worlds = ids(/const LOOK_WORLDS=\[([\s\S]*?)\];/);
const missing = [...skins.map(s => `assets/skins/${s}.webp`), ...worlds.flatMap(w => [`assets/worlds/${w}.webp`, `assets/worlds/${w}_thumb.webp`])]
  .filter(f => !fs.existsSync(path.join(root, "www", f)));
ok(skins.length === 23 && worlds.length === 6 && missing.length === 0, `catalog: ${skins.length} orbs, ${worlds.length} worlds, all files present${missing.length ? " (missing " + missing.join(", ") + ")" : ""}`);

let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("looks browser test skipped: Playwright not installed"); console.log(fails ? "LOOKS TEST: FAIL" : "LOOKS TEST: OK"); process.exit(fails ? 1 : 0); }

const url = pathToFileURL(path.join(root, "www/index.html")).href;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => typeof UI === "object");
const ids2 = () => page.evaluate(() => ({ skin: Look.skinArtId, world: Look.worldArtId }));
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("orbitRush.save.v1") || "{}").looks);

await page.waitForTimeout(300);
ok(await page.evaluate(() => S.looks.world === "" && Look.worldArtId === "" && !Look.worldArt), "a new player starts on the classic sky");
// a save pointing at a removed world draws the classic sky
await page.evaluate(() => Look.setArt("world", "black_marble_gold"));
ok(await page.evaluate(() => Look.worldArtId === "" && !Look.worldArt), "a removed world id falls back to the classic sky");
await page.click("#btn-looks");
ok(await page.isVisible("#looks"), "Home → Looks opens the picker");
ok(await page.locator("#lk-skins button").count() === 24 && await page.locator("#lk-worlds button").count() === 7, "picker: Classic + 23 orbs, Classic + 6 worlds");

await page.click('#lk-skins button[data-look="obsidian_gold"]');
await page.click('#lk-worlds button[data-look="golden_core"]');
await page.waitForFunction(() => Look.skinArtId === "obsidian_gold" && Look.worldArtId === "golden_core", null, { timeout: 5000 }).catch(() => {});
let now = await ids2();
ok(now.skin === "obsidian_gold" && now.world === "golden_core", `orb and world swap in once decoded (${now.skin}, ${now.world})`);
ok(await page.evaluate(() => UI.trailColor() === "#FFE07A" && Look.ringCol("outer", "x") === "#FFD23F"), "world's trail and ring colours in use");
ok(await page.locator('#lk-skins button.on[data-look="obsidian_gold"]').count() === 1, "picked tile is marked");
await page.waitForTimeout(50);
let sv = await saved();
ok(sv && sv.skin === "obsidian_gold" && sv.world === "golden_core", "save remembers both");

await page.reload();
await page.waitForFunction(() => Look.skinArtId === "obsidian_gold" && Look.worldArtId === "golden_core", null, { timeout: 5000 }).catch(() => {});
now = await ids2();
ok(now.skin === "obsidian_gold" && now.world === "golden_core", "after a reload the saved orb and world come back");

// a broken picture keeps the current look
await page.click("#btn-looks");
await page.evaluate(async () => { const real = Look.artURL; Look.artURL = () => "assets/skins/missing.webp"; await UI.pickLook("skin", "ruby_fire"); Look.artURL = real; });
now = await ids2();
ok(now.skin === "" && await page.evaluate(() => Look.skinArt === null), `a picture that fails to load falls back to the procedural orb, never a blank one (${now.skin || "procedural"})`);

// keyboard: a tile is a button (Enter)
await page.focus('#lk-skins button[data-look=""]');
await page.keyboard.press("Enter");
await page.click('#lk-worlds button[data-look=""]');
await page.waitForTimeout(50);
now = await ids2(); sv = await saved();
ok(now.skin === "" && now.world === "" && sv.skin === "" && sv.world === "", "Classic (keyboard and tap) goes back to the shop look and is saved");
ok(await page.evaluate(() => UI.trailColor() === trailItem(S.equip.trail).c), "…with the shop trail colour");

// a run with a painted orb and world renders without errors
await page.evaluate(() => Promise.all([UI.pickLook("skin", "comet_ice"), UI.pickLook("world", "emerald_aurora")]));
await page.evaluate(() => { UI.showScreen(null); Game.startRun(); });
await page.waitForTimeout(400);
ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);

await browser.close();
console.log(fails ? "LOOKS TEST: FAIL" : "LOOKS TEST: OK");
process.exit(fails ? 1 : 0);
