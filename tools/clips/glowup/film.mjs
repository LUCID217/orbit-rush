// Glow-up chain (job 261221-0720): film ONE scripted take once per look (same seed, taps, level save;
// only looks.skin/world differ). usage: node tools/clips/glowup/film.mjs <base script.json> <outdir> skin:world ...
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
import { recordTake } from "../record.mjs";
const [base, outRoot, ...looks] = process.argv.slice(2);
const www = path.resolve(process.env.GLOWUP_WWW || "../wt-film/www");
const sc = JSON.parse(fs.readFileSync(base, "utf8"));
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".css": "text/css" };
const srv = await new Promise(res => { const s = http.createServer((req, r) => {
  const p = path.join(www, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!p.startsWith(www) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(r);
}).listen(0, "127.0.0.1", () => res(s)); });
const url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
let i = 0, fails = 0;
for (const lk of looks) {
  i++; const [skin, world] = lk.split(":"), nn = String(i).padStart(2, "0");
  const outDir = path.resolve(outRoot, `take-${nn}-${skin}-${world}`);
  if (fs.existsSync(path.join(outDir, "fps.json")) && JSON.parse(fs.readFileSync(path.join(outDir, "log.json"))).ok) { console.log(`take ${nn} already filmed, kept`); continue; }
  const s2 = { ...sc, save: { ...sc.save, looks: { ...sc.save.looks, skin, world } } };
  const sp = path.resolve(outRoot, `script-${nn}.json`); fs.writeFileSync(sp, JSON.stringify(s2));
  process.env.CLIP_SCRIPT = sp;
  const r = await recordTake({ url, clip: { nn, moment: "glowup", look: {} }, outDir, log: m => console.log(`${nn} ${skin}/${world}: ${m}`) });
  if (!r.ok) fails++;
}
srv.close(); process.exitCode = fails ? 1 : 0;
