// Planets chain: freeze the six picked runs (output/planets-chain/picks.json) into scripts and play each once in
// play mode for its expected event log. Replay-check each with find-script.mjs --replay <script> --n 2 --www <dir>.
// usage: node tools/clips/planets/mkscript.mjs [picks.json] [--www dir] [--dir scripts dir] [--prefix or-planets-chain]
// (--dir/--prefix added for the Waiting series, job 261222-1435: one script per series without touching the planets ones)
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
import { playOnce, summary } from "../find-script.mjs";
import { planetsSave, WWW_DEFAULT } from "./lib.mjs"; import { serve } from "./serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const picksFile = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "output/planets-chain/picks.json";
const wi = process.argv.indexOf("--www"), www = path.resolve(wi > 0 ? process.argv[wi + 1] : WWW_DEFAULT);
const { tier, picks } = JSON.parse(fs.readFileSync(picksFile, "utf8"));
const runs = new Map(fs.readFileSync("output/planets-chain/search.jsonl", "utf8").split("\n").filter(Boolean).map(l => { const r = JSON.parse(l); return [r.seed, r]; }));
const commit = execSync("git rev-parse --short HEAD", { cwd: www }).toString().trim();
const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${1080 / 390}`, "--window-size=390,693"] });
const save = planetsSave({ planet: "obsidian_gold", shooter: "pearl_moonlight", world: "violet_magenta_gold" });
const ai = k => process.argv.indexOf(k), outDir = path.resolve(ai("--dir") > 0 ? process.argv[ai("--dir") + 1] : "tools/clips/scripts/planets");
const prefix = ai("--prefix") > 0 ? process.argv[ai("--prefix") + 1] : "or-planets-chain"; fs.mkdirSync(outDir, { recursive: true });
await Promise.all(picks.slice(0, 6).map(async (p, i) => {
  const nn = String(i + 1).padStart(2, "0"), r = runs.get(p.seed), last = p.lands[p.lands.length - 1];
  const taps = r.taps.filter(f => f <= last), endFrame = last + 45;
  const full = await playOnce(browser, url, { seed: p.seed, save, mode: "play", taps, endFrame });
  const bad = full.events.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type));
  if (bad) throw new Error(`seed ${p.seed}: the frozen script meets ${bad.type}`);
  const lands = full.events.filter(e => e.type === "landing").map(e => e.f);
  if (JSON.stringify(lands.slice(p.start, p.start + p.n)) !== JSON.stringify(p.lands)) throw new Error(`seed ${p.seed}: play-mode landings differ from the search`);
  const script = { moment: "planets-chain", seed: p.seed, taps, endFrame, tier: `every wait <= ${tier} frames`, plan: p,
    frameZero: "frame 0 = first __clock.step() after PLAY has started the run; a tap on frame k is dispatched just before step k; picture i = after step i+1",
    game: { repo: "LUCID217/orbit-rush", branch: "or/planets-shooters-2026-12-21", commit, file: "www/index.html" },
    view: { width: 390, height: 693, deviceScale: +(1080 / 390).toFixed(4), lang: "en" },
    save, saveNote: "level 60 save, schema 2; looks.planet/skin/world swapped per take (draw only), checked per take against expect",
    summary: { landings: lands, line: summary(full.events) }, expect: full.events };
  const f = path.join(outDir, `${prefix}-${nn}.json`); fs.writeFileSync(f, JSON.stringify(script, null, 1));
  console.log(`${nn} seed ${p.seed}: wrote ${f} · window L${p.start + 1}-L${p.start + p.n} · ${summary(full.events)}`);
}));
await browser.close(); srv.close();
