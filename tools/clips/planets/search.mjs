// Planets chain run search (job 261221-1425): calm scripted runs on the planets build. Find mode taps at the first
// PERFECT chance at least --gap frames after each landing (SUPER shots too), and logs each seed (JSON lines) until a
// miss, a shield (free save), a toast/level-up, or --max landings. plan.mjs judges the tiers offline.
// usage: node tools/clips/planets/search.mjs --seeds 1-120 [--gap 25] [--jobs 6] [--log output/planets-chain/search.jsonl]
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { playOnce, summary } from "../find-script.mjs";
import { planetsSave, WWW_DEFAULT } from "./lib.mjs"; import { serve } from "./serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const www = path.resolve(arg("www", WWW_DEFAULT)), gap = +arg("gap", 25), maxL = +arg("max", 13), jobs = +arg("jobs", 6);
const logFile = arg("log", "output/planets-chain/search.jsonl"); fs.mkdirSync(path.dirname(logFile), { recursive: true });
const done = new Set(); if (fs.existsSync(logFile)) for (const l of fs.readFileSync(logFile, "utf8").split("\n")) if (l.trim()) done.add(JSON.parse(l).seed);
const [a, b] = arg("seeds", "1-120").split("-").map(Number); const seeds = []; for (let s = a; s <= b; s++) if (!done.has(s)) seeds.push(s);
const deadline = Date.now() + +arg("minutes", 30) * 60000;
const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${1080 / 390}`, "--window-size=390,693"] });
const save = planetsSave({ planet: "obsidian_gold", shooter: "pearl_moonlight", world: "violet_magenta_gold" });
const judge = (evs, k) => {
  const bad = evs.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type)); if (bad) return "end: " + bad.type;
  const lands = evs.filter(e => e.type === "landing");
  if (lands.length >= maxL) return k - lands[maxL - 1].f > 30 ? "end: max" : null;
  return k > 1500 ? "end: slow" : null;
};
let next = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < seeds.length && Date.now() < deadline) {
    const seed = seeds[next++];
    const r = await playOnce(browser, url, { seed, save, mode: "find", find: { minFirst: 0, gap, superGap: gap }, judge, maxFrames: 1500 });
    fs.appendFileSync(logFile, JSON.stringify({ seed, gap, verdict: r.verdict, taps: r.taps, events: r.events }) + "\n");
    console.log(`seed ${seed}: ${r.verdict} · ${r.events.filter(e => e.type === "landing").length} landings · ${summary(r.events)}`);
  }
}));
await browser.close(); srv.close();
