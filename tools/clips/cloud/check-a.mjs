// Check film A and write its result.json. usage: check-a.mjs <dir> <script> <exit code> <reason> <film s> <encode s> <total s>
import fs from "node:fs";
import path from "node:path";
import { checkClip } from "./check-clip.mjs";
import { ff } from "../edit.mjs";
const [D, sc, code, reason, film, encode, total] = process.argv.slice(2), B = "or-waiting-flight", js = f => JSON.parse(fs.readFileSync(path.join(D, f), "utf8"));
const res = { id: B, ok: false, reason: reason || undefined, seconds: { film: +film, encode: +encode, total: +total } };
let rc = +code;
try {
  const S = JSON.parse(fs.readFileSync(sc, "utf8")), takes = fs.readdirSync(D).filter(n => /^take-\d+$/.test(n)).sort();
  res.takes = takes.map(t => { try { const l = js(`${t}/log.json`), f = js(`${t}/fps.json`); return { t, ok: l.ok, reason: l.reason, msPerFrame: f.msPerFrame, repeats: f.repeats }; } catch { return { t, ok: false, reason: "did not finish" }; } });
  if (!rc) {
    // events of every take against the script, again, from what is on disk
    const sig = a => JSON.stringify(a.filter(e => e.type !== "toast" && e.f < S.endFrame)), want = sig(S.expect);
    const drift = takes.filter(t => sig(js(`${t}/log.json`).script.events) !== want), i = js("_base.json");
    // the pictures of play, in cut order: which take and which frame each one is
    const lookOf = k => i.cuts_pic.filter(c => c <= k).length, hashes = [];
    const list = takes.map(t => js(`${t}/frames.json`).map(f => f.h));
    for (let k = i.start_pic; k <= i.end_pic; k++) hashes.push(list[lookOf(k)][k]);
    const o = { hashes, frames: i.total_frames, eventsOK: takes.length === 5 && !drift.length, eventsNote: "takes that drift: " + drift.join(", ") };
    res.check = checkClip(path.join(D, `${B}_EN.mp4`), o); res.clean = checkClip(path.join(D, `${B}_clean.mp4`), o);
    res.cut = { pivots_s: i.pivots_s, landings_s: i.landings_s, play_frames: i.play_frames, total_frames: i.total_frames };
    ff(["-y", ...[0, 1.4, 2.2, 3.5, 5, 6.2, 7.4, 9].flatMap(s => ["-ss", String(s), "-i", path.join(D, `${B}_EN.mp4`)]), "-filter_complex", "hstack=inputs=8,scale=2880:-2", "-frames:v", "1", "-q:v", "3", path.join(D, `${B}_strip.jpg`)]);
    const bad = [...res.check.fails, ...res.clean.fails.map(f => "clean: " + f)];
    if (i.looks.length !== 5) bad.push(`${i.looks.length} looks, planned 5`);
    if (bad.length) { rc = 1; res.reason = bad.join("; "); } else res.ok = true;
  }
} catch (e) { rc = rc || 1; res.reason = [res.reason, String(e.message || e)].filter(Boolean).join("; "); }
fs.writeFileSync(path.join(D, "result.json"), JSON.stringify(res, null, 1));
console.log(`${B} ${res.ok ? "OK" : "FAILED: " + res.reason} in ${total} s (film ${film}, encode ${encode})`);
process.exit(rc);
