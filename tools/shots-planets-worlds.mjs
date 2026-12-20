#!/usr/bin/env node
// Planet readability on every world (2026-12-21): for each of the 17 catalog worlds, a dark planet (the default,
// Obsidian Gold) and a light planet (Pearl Moonlight) in play, frozen as the shooter flies at the target, so the
// PERFECT zone over the planet is in shot. One page, looks swapped in place. Writes one contact sheet (JPEG).
// Usage: node tools/shots-planets-worlds.mjs [OUT.jpg] [PORT]
import path from "node:path";
import fs from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "_reports/shots/planets-shooters/worlds-17.jpg"));
const port = +(process.argv[3] || 8772);
const tmp = fs.mkdtempSync("/tmp/orpw-");
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: path.join(root, "www"), stdio: "ignore" });
await new Promise(r => setTimeout(r, 800));
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(() => { try { if (!sessionStorage.s) { sessionStorage.s = 1; localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 2, level: 60, best: 42, muted: true, musicOn: false, lang: "en", saveCount: 1, looks: { skin: "ruby_fire", planet: "obsidian_gold", world: "violet_magenta_gold", have: [], peak: 60 } })); } } catch {} });
await page.goto(`http://127.0.0.1:${port}/index.html`);
await page.waitForTimeout(2000);
const worlds = await page.evaluate(() => LOOK_WORLDS.map(w => w.id));
const planets = ["obsidian_gold", "pearl_moonlight"];
const files = [];
for (const w of worlds) for (const p of planets) {
  await page.evaluate(async ([w, p]) => {
    Game.state = "menu"; UI.showScreen(null);
    S.looks.world = w; S.looks.planet = p;
    await Look.applyLooks();
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0); CONFIG.SUPER_CHANCE = [0, 0];
    if (!window.__wrapped) {
      window.__wrapped = true;
      const upd = Game.update.bind(Game);
      Game.update = dt => {
        if (window.__frozen) return;
        upd(dt);
        if (window.__arm && window.__arm()) { window.__frozen = true; return; }
        if (Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap();
      };
    }
    window.__frozen = false; window.__arm = null;
    Game.runSeed = 7; Game.startRun();
    window.__arm = () => Game.rings >= 1 && Game.dot.mode === "fly" && Math.hypot(Game.dot.x - Game.next.x, Game.dot.y - Game.next.y) < 160;
  }, [w, p]);
  await page.waitForFunction(() => window.__frozen, null, { timeout: 30000 }).catch(e => errors.push(w + "/" + p + ": " + e.message));
  await page.evaluate(() => { const t = document.getElementById("toasts"); if (t) t.style.visibility = "hidden"; });
  await page.waitForTimeout(120);
  const f = path.join(tmp, `${w}-${p}.png`); await page.screenshot({ path: f }); files.push(f);
}
await browser.close(); srv.kill();
execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image, ImageDraw, ImageFont
out=sys.argv[1]; files=sys.argv[2:]
cols=6; W,H=260,563; top=26; pad=6
rows=(len(files)+cols-1)//cols
try: font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13)
except Exception: font=ImageFont.load_default()
sheet=Image.new('RGB',(cols*(W+pad)+pad,rows*(H+top+pad)+pad),(16,16,22)); d=ImageDraw.Draw(sheet)
for i,f in enumerate(files):
  r,c=divmod(i,cols); im=Image.open(f).convert('RGB')
  im=im.resize((W,H),Image.LANCZOS)
  x=pad+c*(W+pad); y=pad+r*(H+top+pad)
  name=f.split('/')[-1][:-4].replace('-',' / ')
  d.text((x+3,y+5),name,fill=(255,230,150),font=font); sheet.paste(im,(x,y+top))
sheet.save(out,quality=86)
`, out, ...files]);
console.log(errors.length ? "errors:\n" + errors.join("\n") : "no page errors");
