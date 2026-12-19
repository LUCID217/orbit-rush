#!/usr/bin/env node
// Visual standard contact sheet (2026-12-20): 3 worlds x {play, flight, PERFECT peak, SUPER, miss}
// at 412x915 DPR 3 over http (canvas tinting needs a same-origin page).
// Usage: node tools/shots-visual.mjs [OUT] [PORT]   (serves www/ itself)
import path from "node:path";
import fs from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "_reports/shots/or-visual-standard.jpg"));
const port = +(process.argv[3] || 8765);
const tmp = fs.mkdtempSync("/tmp/orvis-");
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: path.join(root, "www"), stdio: "ignore" });
await new Promise(r => setTimeout(r, 800));
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const worlds = (process.env.WORLDS || "violet_magenta_gold,purple_orange_sunset,electric_blue_violet").split(",");
const states = ["play", "flight", "perfect", "super", "miss"];
const errors = [], files = [];
for (const world of worlds) for (const st of states) {
  const page = await (await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3 })).newPage();
  page.on("pageerror", e => errors.push(world + "/" + st + ": " + e.message));
  await page.addInitScript(w => { try { localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 1, level: 30, best: 42, coins: 1840, streak: 6, muted: true, musicOn: false, lang: "en", lastDay: "x", saveCount: 1, looks: { skin: "", world: w, have: ["w:" + w], peak: 30 } })); } catch {} }, world);
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForTimeout(2600);
  await page.evaluate(st => {
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0);
    CONFIG.SUPER_CHANCE = st === "super" ? [1, 1] : [0, 0];
    window.__landed = 0; window.__perf = 0;
    const cap = Game.capture.bind(Game);
    Game.capture = p => { const c0 = Game.combo; cap(p); window.__landed++; if (Game.combo > c0) window.__perf++; };
    const upd = Game.update.bind(Game);
    window.__t = 0;
    Game.update = dt => {
      upd(dt);
      if (window.__arm) { window.__t += dt; if (window.__arm()) { window.__frozen = true; Game.update = () => {}; return; } }
      const d = Game.dot;
      if (Game.state !== "playing" || d.mode !== "orbit") return;
      const pr = Game.predictRelease();
      if (window.__wantMiss ? pr === "miss" : pr === "perfect") Game.onTap();
    };
    UI.showScreen(null); Game.startRun();
  }, st);
  const need = st === "super" ? 3 : 2;
  await page.waitForFunction(k => window.__landed >= k && (k < 3 || Game.superLeft > 0), need, { timeout: 40000 });
  await page.evaluate(st => {
    const L0 = window.__landed;
    if (st === "play") window.__arm = () => Game.dot.mode === "orbit" && window.__t > 0.35;
    if (st === "flight" || st === "super") window.__arm = () => window.__landed > L0 - 1 && Game.dot.mode === "fly" && Math.hypot(Game.dot.x - Game.next.x, Game.dot.y - Game.next.y) < 125;
    if (st === "perfect") { const c = Game.capture; Game.capture = p => { c(p); window.__t = 0; window.__go = true; }; window.__arm = () => window.__go && window.__t > 0.06; }
    if (st === "miss") { Game.savesLeft = 0; window.__wantMiss = true; window.__arm = () => Game.state === "dying" && window.__t > 0.04; Game.capture = (c => p => { c(p); })(Game.capture); }
    if (st === "miss") { const u = window.__arm; window.__t = 0; window.__arm = () => { if (Game.state !== "dying") window.__t = 0; return u(); }; }
    window.__t = 0;
  }, st);
  await page.waitForFunction(() => window.__frozen, null, { timeout: 30000 }).catch(e => errors.push(world + "/" + st + ": no freeze " + e.message));
  await page.evaluate(() => { const t = document.getElementById("toasts"); if (t) t.style.visibility = "hidden"; });
  await page.waitForTimeout(120);
  const f = path.join(tmp, `${world}-${st}.png`); await page.screenshot({ path: f }); files.push(f);
  await page.close();
}
await browser.close(); srv.kill();
execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image, ImageDraw, ImageFont
worlds=sys.argv[2].split(','); states=sys.argv[3].split(','); files=sys.argv[4:]
W,H=309,686; pad=8; top=34; left=0
try: font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',18)
except Exception: font=ImageFont.load_default()
sheet=Image.new('RGB',(len(states)*(W+pad)+pad,len(worlds)*(H+top+pad)+pad),(16,16,22))
d=ImageDraw.Draw(sheet)
for i,f in enumerate(files):
  r,c=divmod(i,len(states)); im=Image.open(f).convert('RGB').resize((W,H),Image.LANCZOS)
  x=pad+c*(W+pad); y=pad+r*(H+top+pad)
  d.text((x+4,y+6),worlds[r]+' / '+states[c],fill=(255,230,150),font=font)
  sheet.paste(im,(x,y+top))
sheet.save(sys.argv[1],quality=85)
`, out, worlds.join(","), states.join(","), ...files]);
console.log(errors.length ? "errors:\n" + errors.join("\n") : "no page errors");
console.log("saved " + out + " (full-size PNGs in " + tmp + ")");
