#!/usr/bin/env node
// Side-by-side against the Grok concept (2026-12-18): concept board (left) and
// our game at 390x844 DPR 3 (right): classic world, mid-run, the orb in flight
// just after a PERFECT landing (burst still on screen). Writes OUT (default _reports/shots/concept-vs-game.jpg).
// Usage: node tools/shots-concept.mjs [OUT] [CONCEPT.jpg] [SKIN]
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "_reports/shots/concept-vs-game.jpg"));
const concept = process.argv[3] || "/tmp/board.jpg";
if (!fs.existsSync(concept)) execFileSync("bash", ["-c", `git -C "${root}" show 3f48a34:_art/concepts/grok-premium-2026-12-18/board.jpg > "${concept}"`]);
const skin = process.argv[4] || "";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 1, level: 14, best: 42, coins: 1840, streak: 6, muted: true, musicOn: false, lang: "en", lastDay: "x", saveCount: 1, looks: { skin: "", world: "" } })); } catch {} });
await page.goto(pathToFileURL(path.join(root, "www/index.html")).href);
await page.waitForTimeout(3400);
await page.evaluate(s => UI.pickLook("skin", s), skin);
await page.evaluate(() => {
  CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0); CONFIG.SUPER_CHANCE = [0, 0];
  window.__landed = 0;
  const cap = Game.capture.bind(Game); Game.capture = p => { cap(p); window.__landed++; };
  const upd = Game.update.bind(Game);
  Game.update = dt => { upd(dt); if (!window.__hold && Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap(); };
  UI.showScreen(null); Game.startRun();
});
await page.waitForFunction(() => window.__landed >= 3, null, { timeout: 30000 });
const n = await page.evaluate(() => window.__landed);
await page.waitForFunction(k => window.__landed > k, n, { timeout: 10000 });
// mid-flight right after a landing: orb + comet trail + the landing burst still flying
await page.evaluate(() => {
  // framing only: after the next landing, release straight away towards the next ring (homing, as in
  // SUPER) and freeze a few frames in, so the orb, its comet and the fresh landing burst share the frame
  const cap = Game.capture; Game.capture = p => { cap(p); Game.capture = cap; window.__hold = true; Game.onTap(); Game.dot.home = true; window.__fly = 0; };
  const upd = Game.update.bind(Game);
  Game.update = dt => { upd(dt); const d = Game.dot, nx = Game.next; if (window.__fly !== undefined && d.mode === "fly" && (++window.__fly >= 2 || Math.hypot(d.x - nx.x, d.y - nx.y) < nx.r + 45)) { window.__frozen = true; Game.update = () => {}; } };
});
await page.waitForFunction(() => window.__frozen, null, { timeout: 15000 }).catch(async e => { console.log(errors, await page.evaluate(() => [window.__fly, Game.dot.mode, Game.state, window.__landed])); throw e; });
await page.evaluate(() => { document.getElementById("toasts").style.visibility = "hidden"; });
await page.waitForTimeout(60);
const shot = out.replace(/\.jpg$/, "-game.png");
await page.screenshot({ path: shot });
await browser.close();
execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image
c=Image.open(sys.argv[1]).convert('RGB'); g=Image.open(sys.argv[2]).convert('RGB')
H=1266; c=c.resize((round(c.width*H/c.height),H)); g=g.resize((round(g.width*H/g.height),H))
s=Image.new('RGB',(c.width+g.width+12,H),(20,20,20)); s.paste(c,(0,0)); s.paste(g,(c.width+12,0)); s.save(sys.argv[3],quality=86)
`, concept, shot, out]);
fs.unlinkSync(shot);
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("saved " + out);
