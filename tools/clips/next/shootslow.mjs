// SLOW: one flight of the same run drawn at 1/240 s a picture (real in-between pictures, no repeats), up to its landing.
// node shootslow.mjs <www> <script> <outdir> <tapFrame> <parts> <scale>
// Based on shoot.mjs: rough preview or stills of a script from the real game, software drawing, small. Refuses to pass if the events differ from the script.
// node shoot.mjs <www> <script.json> <outdir> <from> <to> <scale> [planet:shooter:world] [every]
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { bootPage, startScripted, freshSave } from "../find-script.mjs"; import { serve } from "../planets/serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"); const [www, sf, out, from, to, scale, look, every = "1"] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(sf)), save = freshSave(j.save); if (look && look !== "-") { const [planet, skin, world] = look.split(":"); save.looks = { ...save.looks, planet, skin, world }; }
fs.mkdirSync(out + "/frames", { recursive: true }); const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`, t0 = Date.now();
const b = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${scale}`, "--window-size=390,693"] });
const { ctx, page, errors } = await bootPage(b, url, save, [process.env.SUBCLOCK].filter(Boolean)), step = () => page.evaluate(() => window.__clock.step());
await startScripted(page, j.seed, step);
await page.evaluate(c => window.__clipScript(c), { mode: "play", taps: j.taps }); const T = +from, N = +to;
while ((await page.evaluate(() => window.__script.k)) < T) await step();
const n0 = await page.evaluate(() => Game.rings); await page.evaluate(n => { Look.capped = () => false; window.__sub = n; }, N); let i = 0;
for (; i < 200; i++) { await step(); await page.screenshot({ path: `${out}/frames/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 }); if (await page.evaluate(n => Game.rings > n || Game.savesLeft < 1, n0)) break; }
console.log("slow pictures", i + 1, await page.evaluate(() => ({ rings: Game.rings, score: Game.score, rush: Game.superLeft, float: Game.floats.filter(f => f.on).map(f => f.txt), orb: [Game.dot.x, Game.dot.y] })), "errors", errors.length); await b.close(); srv.close(); process.exit(0);
