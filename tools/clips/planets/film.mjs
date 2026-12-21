// Planets chain (job 261221-1425): film ONE scripted take per look (same seed, taps and level-60 save; only
// looks.planet/skin/world differ). Each take is checked against the script's expected events (record.mjs), so the
// positions line up take to take. usage: node tools/clips/planets/film.mjs <script.json> <outdir> planet:shooter:world ...
// env PLANETS_WWW (default ../wt-film-planets/www), PLANETS_JOBS (takes at once, default 3)
import fs from "node:fs"; import path from "node:path";
import { recordTake } from "../record.mjs"; import { serve } from "./serve.mjs"; import { WWW_DEFAULT } from "./lib.mjs";
const [base, outRoot, ...looks] = process.argv.slice(2);
const www = path.resolve(process.env.PLANETS_WWW || WWW_DEFAULT);
const sc = JSON.parse(fs.readFileSync(base, "utf8"));
const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
let next = 0, fails = 0;
await Promise.all(Array.from({ length: +(process.env.PLANETS_JOBS || 3) }, async () => {
  while (next < looks.length) {
    const i = next++, [planet, shooter, world] = looks[i].split(":"), nn = String(i + 1).padStart(2, "0");
    const outDir = path.resolve(outRoot, `take-${nn}`);
    const lj = path.join(outDir, "log.json");
    if (fs.existsSync(path.join(outDir, "fps.json")) && fs.existsSync(lj) && JSON.parse(fs.readFileSync(lj)).ok) { console.log(`take ${nn} already filmed, kept`); continue; }
    const s2 = { ...sc, save: { ...sc.save, looks: { ...sc.save.looks, planet, skin: shooter, world } } };
    const sp = path.resolve(outRoot, `script-${nn}.json`); fs.mkdirSync(outRoot, { recursive: true }); fs.writeFileSync(sp, JSON.stringify(s2));
    fs.writeFileSync(path.resolve(outRoot, `look-${nn}.json`), JSON.stringify({ planet, shooter, world }));
    process.env.CLIP_SCRIPT = sp;   // read synchronously at the start of recordTake
    const r = await recordTake({ url, clip: { nn, moment: "planets-chain", look: {} }, outDir, log: m => console.log(`${nn} ${planet}/${shooter || "classic"}/${world}: ${m}`) });
    if (!r.ok) fails++;
  }
}));
srv.close(); process.exitCode = fails ? 1 : 0;
