// Orbit Rush clip tool: self-check (brief 014). Fails loudly.
//   node tools/clips/verify.mjs [--week 2026-W51]
// Every file 1080×1920, 30 fps, H.264, 10–15 s, audio present and not silent
// (mean volume above -40 dB); frame 0 is gameplay with the orbiter on screen;
// hooks fit their box in every language of strings.json; the pill never overlaps the
// score/combo HUD or the orbiter; hook, pill and end card are really burnt in;
// no two clips share moment + skin; www/ unchanged against origin/main.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { W, H, FPS, LEN, PX } from "./edit.mjs";
const ENDCARD_EDGE_MAX = 1.9;   // highest 24×24-block mean |Laplacian| (0-255 grey, 540×960) allowed in the end card's empty bands

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");
const HUD = { x: 0, y: 0, w: W, h: 232 };          // ghost bar, score, combo, shield chip, pause button (combo line ends at virtual y ~100 → 225 px)
const NLANGS_ALL = Object.keys(JSON.parse(fs.readFileSync(path.join(here, "strings.json"))).langs).length;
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

/* edge energy of a grey frame at 540×960: the highest mean |Laplacian| of any 24×24 block
   (half-overlapping) inside the given row bands. Faded game text under the W51 end cards
   scored 2.5-4.5; a blurred, darkened frame scores about 1.3 (codec noise) */
function edgeEnergy(file, t, bands) {
  const w = 540, h = 960, B = 24;
  const g = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", `scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 24 });
  return bands.map(([y0, y1]) => {
    let max = 0;
    for (let by = Math.max(1, y0); by + B <= Math.min(h - 1, y1); by += B / 2) for (let bx = 1; bx + B < w - 1; bx += B / 2) {
      let sum = 0;
      for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) {
        const i = y * w + x;
        sum += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
      }
      max = Math.max(max, sum / (B * B));
    }
    return max;
  });
}
/* bands of the end card with no card content, in 540×960 rows (from the overlay layout) */
function emptyBands(content) {
  return [[0, Math.floor(content.top / 2) - 20], [Math.ceil(content.bottom / 2) + 20, 960]].filter(([a, b]) => b - a > 20);
}

/* the end card's opaque content (title, pill, lines) is in the frame */
function cardShown(file, endPng, t) {
  const f = grab(file, t), o = grab(endPng, null, true);
  let d = 0, n = 0;
  for (let i = 0, j = 0; i < f.length; i += 3, j += 4) {
    if (o[j + 3] < 250) continue;
    n++; for (let c = 0; c < 3; c++) d += Math.abs(f[i + c] - o[j + c]);
  }
  return n > 0 && d / (n * 3) < 28;
}

export function verify(weekDir) {
  const fails = [], ok = [];
  const fail = (what, why) => fails.push(`${what}: ${why}`);
  const manifest = JSON.parse(fs.readFileSync(path.join(weekDir, "manifest.json")));
  const boxes = JSON.parse(fs.readFileSync(path.join(weekDir, "_overlays", "boxes.json")));
  const NLANGS = manifest.langs ? manifest.langs.length : NLANGS_ALL;   // a sample plan may name fewer languages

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
  // no skin + world pair repeats across the plans (weeks, calm-hd, looks batches), oldest first
  const pairs = new Map();
  const planFiles = fs.readdirSync(here).filter(f => /^clips-.+\.json$/.test(f)).map(f => [execFileSync("git", ["-C", repo, "log", "--diff-filter=A", "--format=%at", "--", `tools/clips/${f}`], { encoding: "utf8" }).trim() || "9999999999", f]).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])).map(x => x[1]);
  for (const f of planFiles) {
    const pl = JSON.parse(fs.readFileSync(path.join(here, f)));
    if (pl.samples) continue;            // style samples (calm-hd), never published: not counted
    for (const c of pl.clips) {
      // a newlook clip shows two skins on its world: the old one and the one it buys
      for (const sk of [c.look.skin, ...(c.buy && c.buy.cat === "skin" ? [c.buy.i] : [])]) {
        const k = `skin${sk}+world${c.look.bg}`, who = `${f.slice(6, -5)} #${c.nn}`;
        if (pairs.has(k)) fail(who, `repeats ${k} from ${pairs.get(k)}`); else pairs.set(k, who);
      }
    }
  }
  let files = 0;
  for (const c of manifest.clips) {
    const dir = path.join(weekDir, c.id);
    const list = [["master", path.join(dir, "_master-no-text.mp4")], ...c.langs.map(L => [L, path.join(dir, `${c.id}_${L}.mp4`)])];
    if (c.langs.length !== NLANGS) fail(c.id, `only ${c.langs.join(", ")} made`);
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
      // the hook's 2.5 s: in play, no panel, no ring or orbiter inside the hook strip
      const hb = boxes[`${L}_hook-${c.hook}`].box;
      if (c.moment === "superlook") { /* job 261220-1925: the hook sits over the action, no strip rule */ }
      else if (!f0.rings) fail(tag, "timeline has no ring positions (filmed before brief 015): refilm");
      else {
        for (const f of tl.filter(f => f.k < LEN.hook / 1000 * FPS)) {
          const why = f.st !== "playing" ? `game state ${f.st}` : f.scr !== null ? `${f.scr} panel on screen` :
            (f.dot[1] + DOT_PAD > hb.y && f.dot[1] - DOT_PAD < hb.y + hb.h) ? "orbiter in the hook strip" :
            f.rings.some(([, y, r]) => y + r > hb.y && y - r < hb.y + hb.h) ? "a ring in the hook strip" : null;
          if (why) { fail(tag, `hook at ${(f.k / FPS).toFixed(2)} s: ${why}`); break; }
        }
        // frame 0: no game text cut by the frame edge
        const cut = f0.texts.find(([x, y, w, h]) => x - w / 2 < 0 || x + w / 2 > W || y - h / 2 < 0 || y + h / 2 > H);
        if (cut) fail(tag, `frame 0: game text "${cut[4]}" cut by the edge`);
        if (c.hook === "nearmiss.2" && !tl.some(f => f.texts.some(t => /px!$/.test(t[4] || "")))) fail(tag, `hook nearmiss.2 but no "Npx!" float on screen`);
      }
      // pill never over the orbiter while it is shown
      const plan = JSON.parse(fs.readFileSync(path.join(dir, "_work", `${L}.plan.json`)));
      const pb = boxes[`${L}_pill`].box, pad = { x: pb.x - DOT_PAD, y: pb.y - DOT_PAD, w: pb.w + 2 * DOT_PAD, h: pb.h + 2 * DOT_PAD };
      // calm nearmiss ends on the game-over panel under the payoff hold: the panel is the game's own, the pill stays
      const hit = tl.find(f => f.k / FPS * 1000 >= LEN.pillFrom && f.k / FPS * 1000 < plan.endCardAt && f.st !== "over" && !(c.moment === "newlook" && f.scr !== null) && f.dot[0] > pad.x && f.dot[0] < pad.x + pad.w && f.dot[1] > pad.y && f.dot[1] < pad.y + pad.h);
      if (hit) fail(tag, `pill covers the orbiter at ${(hit.k / FPS).toFixed(2)} s`);
      // the text is really in the picture
      const master = path.join(dir, "_work", `${L}.master.mp4`), ov = n => path.join(weekDir, "_overlays", `${L}_${n}.png`);
      if (!burnt(file, master, ov(`hook-${c.hook}`), 0)) fail(tag, "hook not on frame 0");
      if (!burnt(file, master, ov("pill"), (plan.endCardAt - 400) / 1000)) fail(tag, "pill missing");
      // end card: its own content is there, and nothing readable shows through its empty bands
      const endT = p.dur - 0.3;
      if (!cardShown(file, ov("end"), endT)) fail(tag, "end card missing");
      const ee = edgeEnergy(file, endT, emptyBands(boxes[`${L}_end`].content));
      if (ee.some(v => v > ENDCARD_EDGE_MAX)) fail(tag, `text readable under the end card (edge energy ${ee.map(v => v.toFixed(1)).join("/")})`);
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
  const week = i > 0 ? process.argv[i + 1] : fs.readdirSync(here).filter(f => /^clips-\d{4}-W\d\d\.json$/.test(f)).sort().pop().slice(6, -5);
  // a calm-hd plan is judged at 60 fps and 15–20 s: those come from the environment (run-batch.sh sets them)
  const planFile = path.join(here, `clips-${week}.json`);
  if (fs.existsSync(planFile) && JSON.parse(fs.readFileSync(planFile)).profile === "calm-hd" && !(process.env.CLIP_PROFILE === "calm-hd" && FPS === 60)) {
    console.error(`clips-${week}.json is a calm-hd plan: run CLIP_PROFILE=calm-hd CLIP_FPS=60 node tools/clips/verify.mjs --week ${week}`); process.exit(2);
  }
  if (fs.existsSync(planFile) && JSON.parse(fs.readFileSync(planFile)).len === 12 && process.env.CLIP_LEN !== "12") {
    console.error(`clips-${week}.json is a 12 s plan: add CLIP_LEN=12`); process.exit(2);
  }
  const { fails, files } = verify(path.join(repo, "output", "clips", week));
  for (const f of fails) console.error("FAIL " + f);
  console.log(fails.length ? `SELF-CHECK: FAILED (${fails.length})` : `SELF-CHECK: OK (${files} files)`);
  process.exit(fails.length ? 1 : 0);
}
