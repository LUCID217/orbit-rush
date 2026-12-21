// Proof stills (job 261221-1425): one picture per planet+shooter+world combo, 30 frames into a run on seed 1,
// so the current ring and the target ring are both on screen. Prints the art ids the game actually baked.
// usage: node tools/clips/planets/stills.mjs <combos.json> <outdir> [--www dir]
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { bootPage, startScripted } from "../find-script.mjs";
import { planetsSave, lookKey, WWW_DEFAULT } from "./lib.mjs"; import { serve } from "./serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [cf, out] = process.argv.slice(2); const wi = process.argv.indexOf("--www");
const www = path.resolve(wi > 0 ? process.argv[wi + 1] : WWW_DEFAULT);
const looks = JSON.parse(fs.readFileSync(cf, "utf8")).clips.flatMap(c => c.looks.map(l => ({ planet: l[0], shooter: l[1], world: l[2], nn: c.nn })));
fs.mkdirSync(out, { recursive: true });
const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${1080 / 390}`, "--window-size=390,693"] });
let next = 0, bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < looks.length) {
    const i = next++, l = looks[i];
    const { ctx, page, errors } = await bootPage(browser, url, planetsSave(l));
    try {
      const step = () => page.evaluate(() => window.__clock.step());
      await startScripted(page, 1, step);
      for (let k = 0; k < 30; k++) await step();
      const ids = await page.evaluate(() => ({ planet: Look.planetArtId, shooter: Look.skinArtId, world: Look.worldArtId }));
      const ok = ids.planet === l.planet && ids.shooter === l.shooter && ids.world === l.world;
      if (!ok) bad++;
      await page.screenshot({ path: path.join(out, `${l.nn}-${String(i).padStart(2, "0")}-${lookKey(l)}.jpg`), type: "jpeg", quality: 70 });
      console.log(`${l.nn} ${lookKey(l)}: baked ${JSON.stringify(ids)} ${ok ? "OK" : "MISMATCH"} errors ${errors.length}`);
    } finally { await ctx.close(); }
  }
}));
await browser.close(); srv.close(); process.exitCode = bad ? 1 : 0;
