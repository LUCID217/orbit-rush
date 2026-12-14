// Orbit Rush clip tool: smoothness check (job 005). Decodes every frame of each clip and
// compares it with the one before: a frame is new when some pixel's brightness moved by
// --diff (default 40 of 255) or more. (Plain frame hashes don't work on an mp4: the encoder
// keeps refining a still picture, so repeats never hash the same.) Counts new frames per second.
// A second can read low with no repeat in it when the orbiter is briefly off the edge of the
// screen and only the faint background drifts: check the take's `repeats` in manifest.json
// (hashes of the lossless source frames), which is the exact count. During play every second
// must hold a full set of new frames; the end card (a still) may repeat.
//   node tools/clips/smooth.mjs <folder of mp4s or one mp4> [--end-card 1.5] [--min 58] [--diff 40]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const target = process.argv[2], endCard = +arg("--end-card", 1.5), min = +arg("--min", 58), diff = +arg("--diff", 40);
const files = fs.statSync(target).isDirectory() ? fs.readdirSync(target).filter(f => f.endsWith(".mp4")).sort().map(f => path.join(target, f)) : [target];
let bad = 0;
for (const f of files) {
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=nb_read_frames,r_frame_rate,width,height,profile:format=duration,bit_rate", "-of", "json", f], { encoding: "utf8" }));
  const st = probe.streams[0], [a, b] = st.r_frame_rate.split("/").map(Number), fps = a / (b || 1), dur = +probe.format.duration, n = +st.nb_read_frames;
  const out = execFileSync("ffmpeg", ["-v", "error", "-i", f, "-map", "0:v:0", "-vf", "tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
  // tblend gives one value per frame after the first; frame 0 always counts as new
  const md5 = ["new0", ...[...out.matchAll(/YMAX=(\d+)/g)].map((m, k) => (+m[1] >= diff ? "new" + (k + 1) : "same"))];
  for (let k = 1; k < md5.length; k++) if (md5[k] === "same") md5[k] = md5[k - 1];
  const per = [];
  md5.forEach((h, k) => { const s = Math.floor(k / fps); per[s] = per[s] || { n: 0, d: 0 }; per[s].n++; if (k === 0 || h !== md5[k - 1]) per[s].d++; });
  const playSecs = Math.floor(dur - endCard);            // whole seconds before the end card
  const play = per.slice(0, playSecs).map(p => p.d), worst = Math.min(...play), low = play.map((d, s) => [s, d]).filter(([, d]) => d < min);
  const framesOK = n === Math.round(dur * fps) && md5.length === n;
  if (low.length || !framesOK) bad++;
  console.log(`${path.basename(f)}: ${st.width}x${st.height} ${st.profile} ${fps} fps, ${dur.toFixed(2)} s, ${(probe.format.bit_rate / 1e6).toFixed(2)} Mb/s, frames ${n} (duration x fps = ${Math.round(dur * fps)}${framesOK ? "" : " MISMATCH"})`);
  console.log(`  distinct frames per second: ${per.map(p => p.d).join(",")}`);
  console.log(`  during play (first ${playSecs} s): worst second ${worst}/${fps}${low.length ? " · BELOW " + min + ": " + low.map(([s, d]) => `second ${s} = ${d}`).join(", ") : " · none below " + min}`);
}
console.log(bad ? `SMOOTH CHECK: FAILED (${bad} file(s))` : `SMOOTH CHECK: OK (${files.length} file(s))`);
process.exit(bad ? 1 : 0);
