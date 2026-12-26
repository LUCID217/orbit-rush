// Freeze finder runs into script files, using the REAL game: play once for the event log, then replay twice; all three must match, and match the finder.
// node mkscripts.mjs <www> <found.jsonl> <outdir> seed ...
import { createRequire } from "node:module"; import fs from "node:fs";
import { playOnce, freshSave, summary } from "../find-script.mjs"; import { planetsSave } from "../planets/lib.mjs"; import { serve } from "../planets/serve.mjs"; import { run } from "./sim.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"); const [www, src, out, ...seeds] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const all = fs.readFileSync(src, "utf8").trim().split("\n").map(l => JSON.parse(l)), srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const b = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--force-device-scale-factor=0.35", "--window-size=390,693"] });
const save = planetsSave({ planet: "obsidian_gold", shooter: "pearl_moonlight", world: "violet_magenta_gold" });
for (const seed of seeds.map(Number)) {
  const t = all.find(r => r.seed === seed), last = t.base + t.ev[t.ev.length - 1][0], endFrame = last + 45, L = [];
  for (let i = 0; i < 3; i++) { const t0 = Date.now(); L.push(await playOnce(b, url, { seed, save: freshSave(save), mode: "play", taps: t.taps, endFrame })); console.log(seed, "play", i + 1, ((Date.now() - t0) / 1000).toFixed(0) + "s", "page errors", L[i].errors.length); }
  const sg = L.map(r => JSON.stringify(r.events)), same = sg[0] === sg[1] && sg[1] === sg[2];
  const real = L[0].events.filter(e => e.type === "landing").map(e => e.f + (e.perfect ? "P" : "h") + e.score).join(), sim = run(seed, t.taps, endFrame).filter(e => e.t === "land").map(e => e.f + (e.perf ? "P" : "h") + e.score).join();
  console.log(seed, "three plays", same ? "IDENTICAL" : "DIFFER", "· finder", real === sim ? "matches game" : "DIFFERS"); console.log("  ", summary(L[0].events.filter(e => e.f >= t.base)).replace(/(\d+):/g, (m, f) => ((f - t.base) / 60).toFixed(2) + ":"), "| before:", summary(L[0].events.filter(e => e.f < t.base)));
  if (same) fs.writeFileSync(`${out}/or-next-${seed}.json`, JSON.stringify({ moment: "live-chain", seed, taps: t.taps, endFrame, clip: { startFrame: t.base, note: "clip frame = script frame - startFrame, 60 a second" }, game: { repo: "LUCID217/orbit-rush", branch: "main", commit: "b3df47e", file: "www/index.html" }, view: { width: 390, height: 693, deviceScale: 2.7692, lang: "en" }, save, expect: L[0].events }, null, 1));
}
await b.close(); srv.close();
