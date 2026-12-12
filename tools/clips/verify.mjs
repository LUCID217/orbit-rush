// Orbit Rush clip tool: self-check (brief 014). Fails loudly.
//   node tools/clips/verify.mjs [--week 2026-W51]
// Every file 1080×1920, 30 fps, H.264, 10–15 s, audio present and not silent
// (mean volume above -40 dB); frame 0 is gameplay with the orbiter on screen;
// hooks fit their box in all three languages; the pill never overlaps the
// score/combo HUD or the orbiter; hook, pill and end card are really burnt in;
// no two clips share moment + skin; www/ unchanged against origin/main.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { W, H, FPS, LEN, PX } from "./edit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const HUD = { x: 0, y: 0, w: W, h: 232 };          // ghost bar, score, combo, shield chip, pause button (combo line ends at virtual y ~100 → 225 px)
const DOT_PAD = 9 * PX + 6;                         // CONFIG.DOT_R in pixels, plus a margin

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function probe(file) {
  const j = JSON.parse(sh("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]));
  const v = j.streams.find(s => s.codec_type === "video"), a = j.streams.find(s => s.codec_type === "audio");
  return { v, a, dur: +j.format.duration };
}
/* mean volume in dB (volumedetect prints to stderr) */
function meanVolume(file) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "volumedetect", "-vn", "-f", "null", "-"], { encoding: "utf8" });
  const m = String(r.stderr).match(/mean_volume:\s*(-?[\d.]+) dB/);
  return m ? +m[1] : null;
}
/* small RGB(A) grab, 108×192 */
function grab(file, t, rgba = false) {
  const args = ["-v", "error"];
  if (t !== null) args.push("-ss", String(t));
  args.push("-i", file, "-frames:v", "1", "-vf", "scale=108:192", "-f", "rawvideo", "-pix_fmt", rgba ? "rgba" : "rgb24", "-");
  return execFileSync("ffmpeg", args, { maxBuffer: 1 << 24 });
}
/* is `ov` burnt onto `file` at time t? compare file with master and with master+overlay */
function burnt(file, master, ovPng, t) {
  const f = grab(file, t), m = grab(master, t), o = grab(ovPng, null, true);
  let dComp = 0, dPlain = 0, n = 0;
  for (let i = 0, j = 0; i < f.length; i += 3, j += 4) {
    const a = o[j + 3] / 255;
    if (a < 0.3) continue;
    n++;
    for (let c = 0; c < 3; c++) { const comp = m[i + c] * (1 - a) + o[j + c] * a; dComp += Math.abs(f[i + c] - comp); dPlain += Math.abs(f[i + c] - m[i + c]); }
  }
  return n > 0 && dComp < dPlain * 0.5;
}

export function verify(weekDir) {
  const fails = [], ok = [];
  const fail = (what, why) => fails.push(`${what}: ${why}`);
  const manifest = JSON.parse(fs.readFileSync(path.join(weekDir, "manifest.json")));
  const boxes = JSON.parse(fs.readFileSync(path.join(weekDir, "_overlays", "boxes.json")));

  // hooks and pills fit; the pill stays off the HUD
  for (const [k, b] of Object.entries(boxes)) {
    if (!b.fits) fail(`overlay ${k}`, "text does not fit its box");
    if ((k.endsWith("_pill") || k.includes("_hook-")) && overlap(b.box, HUD)) fail(`overlay ${k}`, "overlaps the score/combo HUD");
  }
  // moment + skin unique
  const seen = new Set();
  for (const c of manifest.clips) {
    const key = `${c.moment}+skin${c.look.skin}`;
    if (seen.has(key)) fail(c.id, `shares moment and skin (${key}) with another clip`);
    seen.add(key);
  }
  let files = 0;
  for (const c of manifest.clips) {
    const dir = path.join(weekDir, c.id);
    const list = [["master", path.join(dir, "_master-no-text.mp4")], ...c.langs.map(L => [L, path.join(dir, `${c.id}_${L}.mp4`)])];
    if (c.langs.length !== 3) fail(c.id, `only ${c.langs.join(", ")} made`);
    for (const [L, file] of list) {
      const tag = `${c.id} ${L}`;
      if (!fs.existsSync(file)) { fail(tag, "missing"); continue; }
      files++;
      const p = probe(file);
      if (!p.v || p.v.codec_name !== "h264") fail(tag, "not H.264");
      if (p.v && (p.v.width !== W || p.v.height !== H)) fail(tag, `${p.v.width}×${p.v.height}`);
      if (p.v && p.v.r_frame_rate !== `${FPS}/1`) fail(tag, `frame rate ${p.v.r_frame_rate}`);
      if (!(p.dur >= LEN.min / 1000 - 0.01 && p.dur <= LEN.max / 1000 + 0.01)) fail(tag, `length ${p.dur.toFixed(2)} s`);
      if (!p.a) fail(tag, "no audio");
      const mv = meanVolume(file);
      if (mv === null || mv <= -40) fail(tag, `audio silent (mean ${mv} dB)`);
      // frame 0: gameplay with the orbiter on screen (from the take's own state log)
      const tlL = L === "master" ? c.masterLang : L;
      const tl = JSON.parse(fs.readFileSync(path.join(dir, "_work", `${tlL}.timeline.json`)));
      const f0 = tl[0];
      if (f0.st !== "playing" || f0.scr !== null) fail(tag, `frame 0 is not gameplay (${f0.st}, screen ${f0.scr})`);
      if (!(f0.dot[0] > 0 && f0.dot[0] < W && f0.dot[1] > 0 && f0.dot[1] < H)) fail(tag, "frame 0: orbiter off screen");
      if (L === "master") continue;
      // pill never over the orbiter while it is shown
      const plan = JSON.parse(fs.readFileSync(path.join(dir, "_work", `${L}.plan.json`)));
      const pb = boxes[`${L}_pill`].box, pad = { x: pb.x - DOT_PAD, y: pb.y - DOT_PAD, w: pb.w + 2 * DOT_PAD, h: pb.h + 2 * DOT_PAD };
      const hit = tl.find(f => f.k / FPS * 1000 >= LEN.pillFrom && f.k / FPS * 1000 < plan.endCardAt && f.st !== "over" && f.dot[0] > pad.x && f.dot[0] < pad.x + pad.w && f.dot[1] > pad.y && f.dot[1] < pad.y + pad.h);
      if (hit) fail(tag, `pill covers the orbiter at ${(hit.k / FPS).toFixed(2)} s`);
      // the text is really in the picture
      const master = path.join(dir, "_work", `${L}.master.mp4`), ov = n => path.join(weekDir, "_overlays", `${L}_${n}.png`);
      if (!burnt(file, master, ov(`hook-${c.hook}`), 0)) fail(tag, "hook not on frame 0");
      if (!burnt(file, master, ov("pill"), (plan.endCardAt - 400) / 1000)) fail(tag, "pill missing");
      if (!burnt(file, master, ov("end"), p.dur - 0.3)) fail(tag, "end card missing");
    }
  }
  // the game is untouched
  try { sh("git", ["-C", repo, "diff", "--quiet", "origin/main", "--", "www/"]); } catch { fail("www/", "differs from origin/main"); }
  const live = path.join(repo, "output", "live-main");
  if (fs.existsSync(live)) {
    if (sh("git", ["-C", live, "status", "--porcelain"]).trim()) fail("filmed checkout", "has local changes");
    if (sh("git", ["-C", live, "rev-parse", "HEAD"]).trim() !== sh("git", ["-C", repo, "rev-parse", "origin/main"]).trim()) fail("filmed checkout", "is not origin/main");
  }
  return { fails, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--week");
  const week = i > 0 ? process.argv[i + 1] : JSON.parse(fs.readFileSync(path.join(here, "clips.json"))).week;
  const { fails, files } = verify(path.join(repo, "output", "clips", week));
  for (const f of fails) console.error("FAIL " + f);
  console.log(fails.length ? `SELF-CHECK: FAILED (${fails.length})` : `SELF-CHECK: OK (${files} files)`);
  process.exit(fails.length ? 1 : 0);
}
