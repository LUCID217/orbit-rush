// One picture in play from a build, for a side-by-side (job 261225-1220): node tools/clips/live/still.mjs <www> <script.json|seed> <out prefix> <frames,...>
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { bootPage, startScripted, freshSave } from "../find-script.mjs";
import { planetsSave } from "../planets/lib.mjs"; import { serve } from "../planets/serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [www, seed, out, frames] = process.argv.slice(2);
const srv = await serve(path.resolve(www)), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${1080 / 390}`, "--window-size=390,693"] });
const save = planetsSave({ planet: "obsidian_gold", shooter: "pearl_moonlight", world: "violet_magenta_gold" });
const { page } = await bootPage(browser, url, save);
const step = () => page.evaluate(() => window.__clock.step());
await startScripted(page, +seed, step);
await page.evaluate(() => window.__clipScript({ mode: "find", find: { minFirst: 0, gap: 20, superGap: 20, hitAfter: 32, firstHitAfter: 12 } }));
const want = frames.split(",").map(Number); fs.mkdirSync(path.dirname(out), { recursive: true });
for (let k = 1; k <= Math.max(...want); k++) { await step(); if (want.includes(k)) await page.screenshot({ path: `${out}_${k}.png` }); }
await browser.close(); srv.close();
