#!/usr/bin/env node
// Celebration lettering sheet (2026-12-20) at 390x844 DPR 3, game frozen mid-run:
// ×2 PERFECT … ×8 LEGENDARY (word area, mid reflection sweep), the LEGENDARY peak (full screen),
// SUPER + NEW BEST on one landing (stacked, full screen), Spanish and Filipino words (accents).
// Writes OUT (default _reports/shots/or-celebrate.jpg). Usage: node tools/shots-celebrate.mjs [OUT]
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "_reports/shots/or-celebrate.jpg"));
const tmp = fs.mkdtempSync("/tmp/cele-");
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 1, level: 14, best: 42, coins: 1840, streak: 6, muted: true, musicOn: false, lang: "en", lastDay: "x", saveCount: 1 })); } catch {} });
await page.goto(pathToFileURL(path.join(root, "www/index.html")).href);
await page.waitForTimeout(3000);
await page.evaluate(() => {
  CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0); CONFIG.SUPER_CHANCE = [0, 0];
  UI.showScreen(null); Game.startRun();
  Game.update = () => {};                                   // frozen: we set the celebration state by hand
  document.getElementById("toasts").style.visibility = "hidden";
});
const shots = [];
const pose = async (name, fn, arg, crop) => {
  await page.evaluate(([src, a]) => { Cele.reset(); (0, eval)("(" + src + ")")(a); }, [fn.toString(), arg]);
  await page.waitForTimeout(120);
  const p = path.join(tmp, name + ".png");
  await page.screenshot({ path: p, clip: crop ? { x: 0, y: 844 * 0.62, width: 390, height: 844 * 0.3 } : undefined });
  shots.push([p, name]);
};
const tierWord = ({ c, age, lang }) => {
  if (lang) Lang.set(lang);
  Game.combo = c; const W = tr("words");
  Cele.push(W[c - 1], CELE_TIER_KEYS[c]); Cele.cur.age = age;
  if (c === CONFIG.COMBO_MAX) { Cele.legendary(true); Cele.legendAge = age; Cele.legend = 0.7; }
};
for (let c = 2; c <= 8; c++) await pose("t" + c, tierWord, { c, age: 0.34 }, true);
await pose("legend-peak", tierWord, { c: 8, age: 0.17 }, false);
await pose("super-best", () => {
  Game.combo = 3; Game.superLeft = 5; Cele.push(tr("super"), "super"); Cele.cur.age = 0.45;
  Cele.push(tr("say_new_best"), "best"); Cele.update(1 / 60); Cele.cur.age = 0.2; Cele.prev.age = 0.08;
}, null, false);
await pose("es", tierWord, { c: 5, age: 0.34, lang: "es" }, true);
await pose("fil", tierWord, { c: 7, age: 0.34, lang: "fil" }, true);
await pose("fever", ({}) => { Lang.set("pt-BR"); Game.combo = 5; Cele.push(tr("words")[4], "t5"); Cele.cur.age = 0.4; Cele.tag(); Cele.tagAge = 0.3; }, {}, true);
await browser.close();
fs.writeFileSync(path.join(tmp, "list.txt"), shots.map(s => s.join("\t")).join("\n"));
execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image, ImageDraw
rows=[l.split('\\t') for l in open(sys.argv[1]).read().splitlines()]
crops=[(Image.open(p).convert('RGB'),n) for p,n in rows if n not in ('legend-peak','super-best')]
full=[(Image.open(p).convert('RGB'),n) for p,n in rows if n in ('legend-peak','super-best')]
cw=585; crops=[(im.resize((cw,round(im.height*cw/im.width))),n) for im,n in crops]
ch=crops[0][0].height; cols=2; nrow=(len(crops)+cols-1)//cols
fh=nrow*(ch+8); full=[(im.resize((round(im.width*fh/im.height),fh)),n) for im,n in full]
W=cols*(cw+8)+sum(im.width+8 for im,_ in full); s=Image.new('RGB',(W,fh+30),(16,16,22)); d=ImageDraw.Draw(s)
for i,(im,n) in enumerate(crops):
  x=(i%cols)*(cw+8); y=30+(i//cols)*(ch+8); s.paste(im,(x,y)); d.text((x+6,y+4),n,fill=(255,255,255))
x=cols*(cw+8)
for im,n in full: s.paste(im,(x,30)); d.text((x+6,8),n,fill=(255,255,255)); x+=im.width+8
d.text((6,8),'Orbit Rush celebrations 2026-12-20: x2 PERFECT .. x8 LEGENDARY, es/fil/pt-BR, LEGENDARY peak, SUPER + NEW BEST (390x844 DPR 3)',fill=(255,255,255))
s.save(sys.argv[2],quality=84)
`, path.join(tmp, "list.txt"), out]);
fs.rmSync(tmp, { recursive: true, force: true });
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("saved " + out);
