// Live-build run search (job 261225-1220): runs on the earned-RUSH build (origin/main b3df47e). Headless, no filming.
// A run is kept from its first landing: it ends on a miss, shield, level-up, toast, a wait over --maxwait frames
// or --max landings. Every run with --min landings is replayed twice in play mode and must match exactly.
// usage (from the kit root): node tools/clips/live/search.mjs --www ../wt-film-live/www --seeds 121-260 --policy A|B
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { playOnce, summary } from "../find-script.mjs";
import { planetsSave } from "../planets/lib.mjs"; import { serve } from "../planets/serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const www = path.resolve(arg("www", "../wt-film-live/www")), jobs = +arg("jobs", 8), maxL = +arg("max", 14), minL = +arg("min", 9), maxW = +arg("maxwait", 45);
// A: PERFECT preferred, a plain hit only after a long wait. B: the first capture after a short floor.
const FIND = { A: { minFirst: 0, gap: 20, superGap: 20, hitAfter: 32, firstHitAfter: 12 }, B: { minFirst: 0, gap: 16, superGap: 18, hitAfter: 16, firstHitAfter: 6 } };
const policy = arg("policy", "A"), find = FIND[policy];
const logFile = arg("log", "output/live-chain/search.jsonl"); fs.mkdirSync(path.dirname(logFile), { recursive: true });
const done = new Set(); if (fs.existsSync(logFile)) for (const l of fs.readFileSync(logFile, "utf8").split("\n")) if (l.trim()) { const r = JSON.parse(l); done.add(r.policy + r.seed); }
const [a, b] = arg("seeds", "121-260").split("-").map(Number); const seeds = []; for (let s = a; s <= b; s++) if (!done.has(policy + s)) seeds.push(s);
const deadline = Date.now() + +arg("minutes", 20) * 60000;
const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${1080 / 390}`, "--window-size=390,693"] });
const save = planetsSave({ planet: "obsidian_gold", shooter: "pearl_moonlight", world: "violet_magenta_gold" });
const BAD = ["death", "save", "over", "levelup", "toast"];
const judge = (evs, k) => {
  const bad = evs.find(e => BAD.includes(e.type)); if (bad) return "end: " + bad.type;
  const lands = evs.filter(e => e.type === "landing"), taps = evs.filter(e => e.type === "tap");
  if (!lands.length) return k > 120 ? "end: no landing" : null;
  const last = lands[lands.length - 1];
  if (lands.length >= maxL) return k - last.f > 40 ? "end: max" : null;
  const t = taps.find(t => t.f > last.f);
  return (t ? t.f : k) - last.f > maxW ? "end: wait" : null;
};
// the run from landing 1: how many landings in a row come with every wait <= maxW
export function measure(evs) {
  const lands = evs.filter(e => e.type === "landing"), taps = evs.filter(e => e.type === "tap");
  const badF = Math.min(...evs.filter(e => BAD.includes(e.type)).map(e => e.f), 1e9);
  const waits = []; let n = lands.length && lands[0].f < badF ? 1 : 0;
  while (n && n < lands.length && lands[n].f < badF) { const t = taps.find(t => t.f > lands[n - 1].f); if (t.f - lands[n - 1].f > maxW) break; waits.push(t.f - lands[n - 1].f); n++; }
  const sup = evs.find(e => e.type === "super");
  return { n, waits, maxWait: Math.max(0, ...waits), first: lands[0]?.f, firstTap: taps[0]?.f, rushAt: sup && sup.at <= n ? sup.at : 0, rushLen: sup?.left,
    perfects: lands.slice(0, n).filter(l => l.perfect).length, lands: lands.slice(0, n).map(l => l.f) };
}
const sig = evs => JSON.stringify(evs.filter(e => e.type !== "toast"));
let next = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < seeds.length && Date.now() < deadline) {
    const seed = seeds[next++];
    try {
      const r = await playOnce(browser, url, { seed, save, mode: "find", find, judge, maxFrames: 1500 });
      const m = measure(r.events), rec = { seed, policy, verdict: r.verdict, ...m, taps: r.taps, events: r.events, errors: r.errors.length };
      if (m.n >= minL) {
        const last = m.lands[m.n - 1], taps = r.taps.filter(f => f < last), endFrame = last + 40;
        const p = [];
        for (let i = 0; i < 2; i++) p.push(await playOnce(browser, url, { seed, save, mode: "play", taps, endFrame }));
        const upto = evs => sig(evs.filter(e => e.f <= last));
        rec.replay = sig(p[0].events) === sig(p[1].events) && upto(p[0].events) === upto(r.events) ? "identical" : "DIFFERS";
        rec.endFrame = endFrame; rec.playTaps = taps; rec.expect = p[0].events;
      }
      fs.appendFileSync(logFile, JSON.stringify(rec) + "\n");
      console.log(`${policy} seed ${seed}: ${r.verdict} · n ${m.n} maxWait ${m.maxWait} first ${m.first} rush@${m.rushAt} ${rec.replay || ""}`);
    } catch (e) { console.log(`${policy} seed ${seed}: ERROR ${String(e.message || e).slice(0, 200)}`); }
  }
}));
console.log(`done ${policy}: ${Math.min(next, seeds.length)} of ${seeds.length} seeds started`);
await browser.close(); srv.close();
