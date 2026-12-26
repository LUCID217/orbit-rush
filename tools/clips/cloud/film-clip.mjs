// Film ONE scripted clip of a plan, English, one take, in its own folder: record, cut, text, check, result.json.
//   node film-clip.mjs --week or-newlook-v3 --nn 01 --www <game www> --overlays <dir> --out <dir>
//   node film-clip.mjs --week or-newlook-v3 --overlays <dir> --overlays-only
// Uses the kit's own recorder, cutter and text; only the folders are separate, so several can run side by side.
// Exit 0 ok, 1 failed, 42 the browser is not on the NVIDIA card.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recordTake } from "../record.mjs";
import { planCut, renderMaster, burn, ff } from "../edit.mjs";
import { renderOverlays } from "../overlays.mjs";
import { serve } from "../find-script.mjs";
import { checkClip } from "./check-clip.mjs";
const kit = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const plan = JSON.parse(fs.readFileSync(path.join(kit, `clips-${arg("week")}.json`))), ovDir = path.resolve(arg("overlays")), L = "EN";
if (process.argv.includes("--overlays-only")) {
  const strings = JSON.parse(fs.readFileSync(path.join(kit, "strings.json")));
  const { bad } = await renderOverlays({ strings, langs: [L], hookKeys: [...new Set(plan.clips.map(c => c.hook))], outDir: ovDir });
  if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
  console.log("text pictures ready"); process.exit(0);
}
const clip = plan.clips.find(c => c.nn === arg("nn")), id = `${plan.week}-${clip.nn}`, out = path.resolve(arg("out"));
fs.mkdirSync(out, { recursive: true });
const T0 = Date.now(), sec = t => +((Date.now() - t) / 1000).toFixed(1);
const res = { id, ok: false, started: new Date(T0).toISOString(), seconds: {} };
let code = 1;
const log = m => console.log(`${new Date().toISOString().slice(11, 19)} ${id} ${m}`);
try {
  const srv = await serve(path.resolve(arg("www")));
  const take = path.join(out, "take"), t1 = Date.now();
  const rec = await recordTake({ url: `http://127.0.0.1:${srv.address().port}/index.html?lang=en`, clip, outDir: take, log });
  srv.close();
  res.seconds.film = sec(t1); res.msPerFrame = rec.fps && rec.fps.msPerFrame; res.renderer = recordTake.gpu && recordTake.gpu.renderer;
  res.repeats = rec.fps && rec.fps.repeats; res.pageErrors = rec.errors;
  if (!rec.ok) throw new Error("take refused: " + rec.reason);
  const t2 = Date.now(), tl = JSON.parse(fs.readFileSync(path.join(take, "log.json")));
  const p = planCut(tl); if (!p.ok) throw new Error("cut refused: " + p.reason);
  const master = path.join(out, `${id}_clean.mp4`), film = path.join(out, `${id}_EN.mp4`);
  const line = renderMaster(take, p, master);
  burn(master, { hook: path.join(ovDir, `${L}_hook-${clip.hook}.png`), pill: path.join(ovDir, `${L}_pill.png`), end: path.join(ovDir, `${L}_end.png`) }, film, p);
  res.seconds.encode = sec(t2);
  const t3 = Date.now(), h = new Map(JSON.parse(fs.readFileSync(path.join(take, "frames.json"))).map(f => [f.file, f.h]));
  const play = line.filter(f => f.k * 1000 / 60 < p.endCardAt - 1).map(f => h.get(f.frame));
  // recordTake already compared every event with the script (it refuses the take otherwise)
  res.check = checkClip(film, { hashes: play, frames: line.length, eventsOK: rec.ok });
  res.note = p.note; res.file = film;
  ff(["-y", ...[0, 0.5, 1, 2, 3, 5, 7.5, 9.9].flatMap(s => ["-ss", String(s), "-i", film]), "-filter_complex", "hstack=inputs=8,scale=2880:-2", "-frames:v", "1", "-q:v", "3", path.join(out, `${id}_strip.jpg`)]);
  res.seconds.check = sec(t3);
  if (!res.check.ok) throw new Error(res.check.fails.join("; "));
  res.ok = true; code = 0;
} catch (e) { res.reason = String(e.message || e); if (e.code === "NO_NVIDIA") code = 42; log("FAILED: " + res.reason); }
if (!process.env.FILM_KEEP_FRAMES) fs.rmSync(path.join(out, "take", "frames"), { recursive: true, force: true });
fs.rmSync(path.join(out, "take", "seq"), { recursive: true, force: true });
res.seconds.total = sec(T0);
fs.writeFileSync(path.join(out, "result.json"), JSON.stringify(res, null, 1));
log(`${res.ok ? "OK" : "FAILED"} in ${res.seconds.total} s (film ${res.seconds.film}, encode ${res.seconds.encode}, check ${res.seconds.check})`);
process.exit(code);
