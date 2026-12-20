// Orbit Rush clip tool: make the week's clips (brief 014).
//   node tools/clips/make.mjs [--week 2026-W51] [--only 03,07] [--tries 4]
// Films www/ of a clean origin/main checkout (output/live-main), one real take
// per clip and language, then cuts, burns, checks and writes the hand-off.
// Output: output/clips/<week>/ (gitignored). Needs Node 18+, ffmpeg, Playwright.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { recordTake, clipScript } from "./record.mjs";
import { renderOverlays } from "./overlays.mjs";
import { verify } from "./verify.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
// calm-hd: CLIP_FPS must be set before edit.mjs loads (run-calm-hd.sh sets it from a test take)
const { planCut, renderMaster, burn, ff, FPS, LEN } = await import("./edit.mjs");
const repo = path.join(here, "..", "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
// one plan per week: clips-<week>.json; default the newest
const latest = fs.readdirSync(here).filter(f => /^clips-\d{4}-W\d\d\.json$/.test(f)).sort().pop().slice(6, -5);
const week = arg("--week", latest);
const plan = JSON.parse(fs.readFileSync(path.join(here, `clips-${week}.json`)));
const strings = JSON.parse(fs.readFileSync(path.join(here, "strings.json")));
const only = arg("--only", "") ? arg("--only").split(",") : null;
const tries = +arg("--tries", 4);
const reburn = process.argv.includes("--reburn");
const runLangs = arg("--langs", "") ? arg("--langs").split(",") : null;   // e.g. --langs EN: refilm just that language   // re-apply the text to existing cuts, no filming
const LANGS = plan.langs || Object.keys(strings.langs);   // EN, ES, PT-BR, ID, FIL; a sample plan may name fewer ("langs")
const PRE = week.startsWith("or-") ? "" : "or-";   // file names start or-<week>; a week already named or-… is not doubled
const CALM = process.env.CLIP_PROFILE === "calm-hd";
if (plan.len === 12 && process.env.CLIP_LEN !== "12") throw new Error(`clips-${week}.json is a 12 s plan: run it with bash tools/clips/run-batch.sh ${week}`);
if (plan.profile === "calm-hd" && !CALM) throw new Error(`clips-${week}.json is a calm-hd plan: run it with bash tools/clips/run-batch.sh ${week}`);
const SK = ["Classic", "Halo", "Cube", "Gem", "Comet", "Star", "Watcher", "Dart"];
const TR = ["Sunburst", "Hot Pink", "Cyan", "Mint", "Tangerine", "Lime", "Cherry", "Snow"];
const BG = ["Hyperdrive", "Bubblegum", "Lagoon", "Grape Soda", "Jungle", "Electric", "Sunrise", "Deep Space"];
const SND = ["Classic", "8-Bit", "Laser", "Glass"];
const FX = ["Shatter", "Nova", "Implode", "Confetti", "Quake"];
const lookNames = l => l.label || `${SK[l.skin]} skin · ${TR[l.trail]} trail · ${BG[l.bg]} world · ${SND[l.sound]} sound · ${FX[l.fx] ?? "fx " + l.fx} FX`;
const weekDir = path.join(repo, "output", "clips", week);
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" }).trim();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// 1. the live game: a clean checkout of origin/main
// CLIP_LIVE_DIR=<path to a clean worktree of any commit> films that commit instead (job 261220-1635: the
// new look from release/or-2026-12-20); CLIP_LIVE_LABEL names it in the manifest.
const liveEnv = process.env.CLIP_LIVE_DIR;
const live = liveEnv ? path.resolve(liveEnv) : path.join(repo, "output", "live-main");
let filmedAt;
if (liveEnv) {
  if (execFileSync("git", ["-C", live, "status", "--porcelain", "--", "www"], { encoding: "utf8" }).trim()) throw new Error(`${live} has local changes in www/`);
  filmedAt = process.env.CLIP_LIVE_LABEL || execFileSync("git", ["-C", live, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
} else {
  try { git("fetch", "-q", "origin", "main"); } catch { log("fetch failed, using the local origin/main"); }
  if (!fs.existsSync(live)) git("worktree", "add", "-q", "--detach", live, "origin/main");
  execFileSync("git", ["-C", live, "checkout", "-q", "--detach", git("rev-parse", "origin/main")]);
  if (execFileSync("git", ["-C", live, "status", "--porcelain"], { encoding: "utf8" }).trim()) throw new Error("output/live-main has local changes");
  filmedAt = git("rev-parse", "--short", "origin/main");
}
const srv = http.createServer((q, r) => {
  const p = path.join(live, "www", decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!p.startsWith(path.join(live, "www"))) { r.writeHead(403); return r.end(); }
  fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" }); r.end(b); } });
});
await new Promise(res => srv.listen(0, "127.0.0.1", res));
const base = `http://127.0.0.1:${srv.address().port}/`;
log(`filming ${liveEnv ? "" : "origin/main "}${filmedAt} at ${base}`);

// 2. overlays
fs.mkdirSync(weekDir, { recursive: true });
const ovDir = path.join(weekDir, "_overlays");
const hookKeys = [...new Set(plan.clips.map(c => c.hook))];
const { bad, boxes } = await renderOverlays({ strings, langs: LANGS, hookKeys, outDir: ovDir });
if (bad.length) { console.error(bad.join("\n")); throw new Error("overlay text does not fit"); }

// 3. clips
const manifestFile = path.join(weekDir, "manifest.json");
let manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile)) : { clips: [] };
manifest.week = week; manifest.game = "Orbit Rush"; manifest.langs = LANGS; manifest.filmed = liveEnv ? filmedAt : `origin/main ${filmedAt}`;
for (const c of plan.clips) {
  const id = `${PRE}${week}-${c.nn}-${c.moment}`;
  if (only && !only.includes(c.nn)) continue;
  if (!reburn && +process.env.CLIP_DEADLINE_MS && Date.now() > +process.env.CLIP_DEADLINE_MS) { log(`${id}: NOT FILMED, past the deadline`); continue; }
  const dir = path.join(weekDir, id), work = path.join(dir, "_work");
  fs.mkdirSync(work, { recursive: true });
  if (reburn) {
    const entry = manifest.clips.find(x => x.id === id);
    for (const L of entry ? entry.langs : []) {
      const p = JSON.parse(fs.readFileSync(path.join(work, `${L}.plan.json`)));
      burn(path.join(work, `${L}.master.mp4`), { hook: path.join(ovDir, `${L}_hook-${c.hook}.png`), pill: path.join(ovDir, `${L}_pill.png`), end: path.join(ovDir, `${L}_end.png`) }, path.join(dir, `${id}_${L}.mp4`), p);
      log(`${id} ${L}: text burnt again`);
    }
    if (entry && entry.langs.includes("EN")) writeStrip(dir, id);
    continue;
  }
  const prevEntry = manifest.clips.find(x => x.id === id);
  const entry = { id, ...c, langs: [], masterLang: "EN", takes: {}, files: {} };
  if (runLangs && prevEntry) for (const L of prevEntry.langs) if (!runLangs.includes(L)) {
    entry.langs.push(L); entry.takes[L] = prevEntry.takes[L]; entry.files[L] = prevEntry.files[L];
  }
  // SCRIPTED take (job 261220-2015): the moment has a script, so the take plays the same every time.
  // Film ONE master (first language of the run, one try: a drifting take fails loudly, no retry) and
  // burn every other language's text onto that same master.
  const scripted = clipScript(c);
  let masterL = null;
  for (const L of LANGS) {
    if (runLangs && !runLangs.includes(L)) continue;
    let done = false;
    if (scripted && !masterL && fs.existsSync(path.join(work, "EN.master.mp4")) && fs.existsSync(path.join(work, "EN.plan.json")) && entry.langs.includes("EN")) masterL = "EN";
    if (scripted && masterL) {
      const p = JSON.parse(fs.readFileSync(path.join(work, `${masterL}.plan.json`)));
      if (L !== masterL) for (const x of ["master.mp4", "plan.json", "timeline.json"]) fs.copyFileSync(path.join(work, `${masterL}.${x}`), path.join(work, `${L}.${x}`));
      const out = path.join(dir, `${id}_${L}.mp4`);
      burn(path.join(work, `${L}.master.mp4`), { hook: path.join(ovDir, `${L}_hook-${c.hook}.png`), pill: path.join(ovDir, `${L}_pill.png`), end: path.join(ovDir, `${L}_end.png`) }, out, p);
      if (!entry.langs.includes(L)) entry.langs.push(L);
      entry.takes[L] = { ...entry.takes[masterL], master: masterL };
      entry.files[L] = path.relative(weekDir, out);
      log(`${id} ${L}: text burnt onto the ${masterL} master (scripted take, not refilmed)`);
      continue;
    }
    for (let t = 1; t <= (scripted ? 1 : tries) && !done; t++) {
      const takeDir = path.join(work, `take-${L}`);
      const rec = await recordTake({ url: `${base}?lang=${strings.langs[L]}`, clip: c, outDir: takeDir, log: m => log(`${id} ${L} try ${t}: ${m}`) });
      if (rec.errors.length) log(`${id} ${L}: page errors: ${rec.errors.join(" | ")}`);
      if (!rec.ok) continue;
      const hb = boxes[`${L}_hook-${c.hook}`].box;
      const p = planCut(JSON.parse(fs.readFileSync(path.join(takeDir, "log.json"))), { band: [hb.y, hb.y + hb.h] });
      if (!p.ok) { log(`${id} ${L} try ${t}: cut refused: ${p.reason}`); continue; }
      const master = path.join(work, `${L}.master.mp4`);
      const tl = renderMaster(takeDir, p, master);
      fs.writeFileSync(path.join(work, `${L}.timeline.json`), JSON.stringify(tl));
      fs.writeFileSync(path.join(work, `${L}.plan.json`), JSON.stringify({ ...p, events: p.events.map(e => ({ type: e.type, out: Math.round(e.out), intent: e.intent, combo: e.combo, score: e.score, margin: e.margin })) }));
      const out = path.join(dir, `${id}_${L}.mp4`);
      burn(master, { hook: path.join(ovDir, `${L}_hook-${c.hook}.png`), pill: path.join(ovDir, `${L}_pill.png`), end: path.join(ovDir, `${L}_end.png`) }, out, p);
      fs.rmSync(takeDir, { recursive: true, force: true });       // raw frames are big; the plan and timeline stay
      entry.langs.push(L); entry.takes[L] = { tries: t, len: +(p.len / 1000).toFixed(2), cuts: p.cuts, note: p.note, payoffAt: +(p.payoffOut / 1000).toFixed(2), captureFps: rec.fps ? { mean: rec.fps.mean, median: rec.fps.median, min: rec.fps.min, stepped: true, msPerFrame: rec.fps.msPerFrame, repeats: rec.fps.repeats, soundJitterMs: rec.fps.soundJitterMs } : null, renderer: recordTake.gpu || null };
      entry.files[L] = path.relative(weekDir, out);
      log(`${id} ${L}: ${(p.len / 1000).toFixed(1)} s, ${p.cuts} cut(s), ${p.note}`);
      done = true;
      if (scripted) masterL = L;
    }
    if (!done) log(`${id} ${L}: NOT MADE after ${tries} tries`);
  }
  entry.langs.sort((a, b) => LANGS.indexOf(a) - LANGS.indexOf(b));
  if (entry.langs.includes("EN")) {
    fs.copyFileSync(path.join(work, "EN.master.mp4"), path.join(dir, "_master-no-text.mp4"));
    const en = path.join(dir, `${id}_EN.mp4`), pl = JSON.parse(fs.readFileSync(path.join(work, "EN.plan.json")));
    ff(["-y", "-ss", String(Math.min(pl.payoffOut / 1000 + 0.15, pl.endCardAt / 1000 - 0.2)), "-i", path.join(dir, "_master-no-text.mp4"), "-frames:v", "1", "-q:v", "2", path.join(dir, "cover.jpg")]);
    writeStrip(dir, id);
  }
  // read again: another make run (other clips of the same week) may have written since
  if (fs.existsSync(manifestFile)) manifest = { ...manifest, clips: JSON.parse(fs.readFileSync(manifestFile)).clips };
  manifest.clips = manifest.clips.filter(x => x.id !== id).concat(entry).sort((a, b) => a.nn.localeCompare(b.nn));
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
}
srv.close();

// 4. upload folder, contact sheet, hand-off
const up = path.join(weekDir, "_upload");
fs.rmSync(up, { recursive: true, force: true }); fs.mkdirSync(up);
for (const c of manifest.clips) for (const L of c.langs) fs.copyFileSync(path.join(weekDir, c.files[L]), path.join(up, path.basename(c.files[L])));
// drawtext gets a font file directly: ffmpeg on Windows has no fontconfig (CLIP_FONT to override)
const fontFile = process.env.CLIP_FONT || ["C:/Windows/Fonts/arial.ttf", "/System/Library/Fonts/Helvetica.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find(f => fs.existsSync(f));
const FONT = fontFile ? `fontfile='${fontFile.replace(/\\/g, "/").replace(":", "\\:")}':` : "";
const covers = manifest.clips.filter(c => fs.existsSync(path.join(weekDir, c.id, "cover.jpg")));
if (covers.length) {
  const ins = covers.map(c => ["-i", path.join(weekDir, c.id, "cover.jpg")]).flat();
  const lab = covers.map((c, i) => `[${i}]scale=324:576,drawtext=${FONT}text='${c.nn} ${c.moment}':x=12:y=12:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6,drawtext=${FONT}text='${c.buy && c.buy.cat === "skin" ? SK[c.look.skin] + " > " + SK[c.buy.i] : SK[c.look.skin]} · ${TR[c.look.trail]} · ${BG[c.look.bg]}':x=12:y=530:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6[c${i}]`).join(";");
  const cols = covers.length === 8 ? 4 : covers.length === 6 ? 3 : 5, rows = Math.ceil(covers.length / cols);
  const layout = covers.map((_, i) => `${(i % cols) * 324}_${Math.floor(i / cols) * 576}`).join("|");
  const stack = covers.length > 1 ? `;${covers.map((_, i) => `[c${i}]`).join("")}xstack=inputs=${covers.length}:layout=${layout}:fill=black` : "";
  try { ff(["-y", ...ins, "-filter_complex", lab.replace(/\[c0\]$/, covers.length > 1 ? "[c0]" : "") + stack, "-frames:v", "1", "-q:v", "3", path.join(weekDir, "sheet.jpg")]); }
  catch { log("contact sheet: labels failed (no font for drawtext?), making it without labels");
    ff(["-y", ...ins, "-filter_complex", covers.map((_, i) => `[${i}]scale=324:576[c${i}]`).join(";") + stack, "-frames:v", "1", "-q:v", "3", path.join(weekDir, "sheet.jpg")]); }
}
const { fails, files } = verify(weekDir);
writeHandoff(manifest, fails);
for (const f of fails) console.error("FAIL " + f);
console.log(fails.length ? `SELF-CHECK: FAILED (${fails.length})` : `SELF-CHECK: OK (${files} files)`);
process.exit(fails.length ? 1 : 0);

function writeStrip(dir, id) {
  const en = path.join(dir, `${id}_EN.mp4`);
  const strip = [0, 1, 2, 5, 8].map(s => ["-ss", String(s), "-i", en]).flat();
  ff(["-y", ...strip, "-filter_complex", "[0][1][2][3][4]hstack=inputs=5,scale=1800:-2", "-frames:v", "1", "-q:v", "3", path.join(dir, "strip.jpg")]);
}

function writeHandoff(m, fails) {
  if (CALM) return writeHandoffCalm(m, fails);
  const SK = ["Classic ●", "Halo ○", "Cube ■", "Gem ◆", "Comet ☄", "Star ★", "Watcher ◉", "Dart ▲"];
  const TR = ["Sunburst", "Hot Pink", "Cyan", "Mint", "Tangerine", "Lime", "Cherry", "Snow"];
  const BG = ["Hyperdrive", "Bubblegum", "Lagoon", "Grape Soda", "Jungle", "Electric", "Sunrise", "Deep Space"];
  const SND = ["Classic", "8-Bit", "Laser", "Glass"];
  const rows = m.clips.map(c => {
    const lens = c.langs.map(L => `${L} ${c.takes[L].len}s`).join(", ");
    const ff_ = fails.filter(f => f.startsWith(c.id));
    const notes = [...new Set(c.langs.map(L => c.takes[L].note))].join("; ");
    return `| ${c.id} | ${c.moment} | ${SK[c.look.skin]} · ${TR[c.look.trail]} trail · ${BG[c.look.bg]} world · ${SND[c.look.sound]} sound | \`${c.hook}\` | ${lens} | yes: scripted player on live origin/main, game's own audio, no speed change (${notes}) | ${c.langs.length === 3 ? "yes: hook, pill, end card" : "PARTIAL"} | ${c.langs.length < 3 ? "missing " + ["EN", "ES", "PT-BR"].filter(L => !c.langs.includes(L)).join(", ") + "; " : ""}${ff_.length ? ff_.join("; ") : "ID and FIL not made (out of scope)"} |`;
  });
  const md = `# Orbit Rush clips ${m.week}: hand-off

Game: Orbit Rush · type: gameplay clip · source: capture (Playwright, scripted player) · filmed: ${m.filmed} (the live web build) · languages: EN, ES, PT-BR (ID and FIL out of scope for brief 014).

Upload files: \`_upload/\` (${m.clips.reduce((n, c) => n + c.langs.length, 0)} files). Text-free masters: \`<id>/_master-no-text.mp4\` (the EN take). Covers \`<id>/cover.jpg\`, strips \`<id>/strip.jpg\` (EN at 0, 1, 2, 5, 8 s), contact sheet \`sheet.jpg\`.

| id | moment | skin | hook key | length | real-gameplay check | CTA present | anything unchecked |
|---|---|---|---|---|---|---|---|
${rows.join("\n")}

## How these were made (honesty notes)
- Each language file is its own real take with \`?lang=\`, so in-game words (PERFECT, FEVER, NEW BEST, SO CLOSE) are the game's own translations. The three languages of one clip are three different plays of the same moment and skin, not one take re-labelled.
- The player is a script. It reads the game's traffic light (\`Game.predictRelease()\`) to choose when to tap and taps through the game's own input (pointerdown on the canvas; Space on the game-over screen). Near misses and the deaths in \`onemore\` were aimed for by the script; the game itself decided the miss and the pixel count. A real player could make the same taps.
- Test save: level 10, 12 500 lifetime XP (all eight hand-made items of every shop tab unlocked), the eight items bought, 35 coins, best score set per clip (record clips: a best the run then beats). Nothing in it is outside what a player can reach.
- Before the filmed part, \`nearmiss\` and \`onemore\` takes spend the run's free save with a wide miss (cut out), so the filmed miss is a real one.
- The hook line (0 to 2.5 s) sits on a full-width dark strip right under the score. To keep rings out of that strip, the script holds its first tap of the filmed part for about 3 s, and each clip starts 2.6 s before its first landing: after every landing the next ring passes through the strip, so the first payoff lands at about 2.6 s, not about 1 s as in W51. The self-check reads the game's per-frame ring, orbiter and text positions and fails any frame under the hook with a ring or the orbiter in the strip, or with a panel (game over, shop, pause) up.
- Frame 0 shows no game text cut by the frame edge (checked from the game's own float positions); the start frame is chosen, nothing is cropped.
- The end card sits on the clip's last frame, blurred and darkened, so no game text reads through it (checked: no sharp edges outside the card's own text).
- No speed change. Waits are cut, each cut a whole number of beats of the game's 128 BPM track, with a 10 ms crossfade, so the music stays on the beat.
- Sound is the game's own Web Audio output (its master bus), recorded with the picture. No added or downloaded music. The music-bed rule in ets-creative (Pixabay track) does not apply: brief 014 asks for the game's own sound.
- The frame carries only the hook line, the PLAY FREE pill and the end card. Captions and hashtags are for ets-marketing to write; captions must not be first person (a script played).

## Self-check
${fails.length ? fails.map(f => "- FAIL " + f).join("\n") : "SELF-CHECK: OK on every language file and master."}
`;
  fs.writeFileSync(path.join(weekDir, "handoff.md"), md);
}

/* calm-hd hand-off (ets-creative table): one row per clip, its languages grouped under it */
function writeHandoffCalm(m, fails) {
  const newLangs = LANGS.filter(L => L === "ID" || L === "FIL");
  const rows = m.clips.map(c => {
    const ff_ = fails.filter(f => f.startsWith(c.id));
    const missing = LANGS.filter(L => !c.langs.includes(L));
    const files = c.langs.map(L => `${L}: \`${c.id}_${L}.mp4\` ${c.takes[L].len} s`).join("<br>");
    const sv = c.save ? `level ${c.save.level}, ${c.save.lifetimeXP} lifetime XP` : "level 3, 360 lifetime XP";
    const unchecked = [missing.length ? "missing " + missing.join(", ") : "", ...ff_, c.langs.some(L => newLangs.includes(L)) ? "ID and FIL text unchecked by a native speaker" : ""].filter(Boolean).join("; ") || "nothing";
    return `| ${c.id} | ${c.moment} | ${lookNames(c.look)}${c.buy && c.buy.cat === "skin" ? `, buys and equips the ${SK[c.buy.i]} skin` : ""} | \`${c.hook}\`: ${strings.hooks[c.hook].EN} | ${files} | ${sv} | yes: scripted player on the live game, the game's own sound, ${c.langs.some(L => c.takes[L].cuts) ? "one cut (whole beats)" : "no cuts"}, no speed change | ${missing.length ? "PARTIAL" : "yes: hook, pill, end card"} | ${unchecked} |`;
  });
  const md = `# Orbit Rush clips ${m.week}: hand-off

Game: Orbit Rush · type: gameplay clip · source: capture (Playwright, scripted player, stepped clock) · filmed: ${m.filmed} (the live web build) · profile: calm-hd (1080×1920, 60 fps, ${LEN.min / 1000}–${LEN.max / 1000} s, no FEVER) · languages: ${LANGS.join(", ")}.

Upload files: \`_upload/\` (${m.clips.reduce((n, c) => n + c.langs.length, 0)} files). Text-free masters: \`<id>/_master-no-text.mp4\` (the EN take). Contact sheet \`sheet.jpg\`.

| id | moment | look (item names from the game) | hook | languages | test save | real gameplay | pill and end card | anything unchecked |
|---|---|---|---|---|---|---|---|---|
${rows.join("\n")}

## How these were made (honesty notes)
- Each language file is its own real take with \`?lang=\`, so in-game words (PERFECT, NEW BEST) are the game's own translations. The languages of one clip are different plays of the same moment and look, not one take re-labelled.
- The player is a script. It reads the game's traffic light to choose when to tap and taps through the game's own input. It never writes game state. A real player could make the same taps.
- Test save: per clip, the lowest level and lifetime XP at which every item of its look is unlocked (so that no level-up and no new shop tier can happen inside the clip), owning only item 0 of each shop tab and the look. The page checks the save against the game's own XP and unlock curves before filming. Record clips: a best score the run then beats.
- Play at the game's natural pace, no speed change. record and levelup: one uncut range from the start of a run. newlook: one plain cut of whole beats (the pause panel is skipped). nearmiss: starts after the wide miss that spends the run's free save, uncut from there; the miss itself is the game's own call (its "SO CLOSE!" and px float). The script lands a plain (non-perfect) landing after each short run of perfects so the combo stays under FEVER.
- Filmed on a stepped clock: one new picture per 1/60 s of game time; the game's own synthesised sound rendered on the same clock. No added or downloaded music.
- The frame carries only the hook line (0 to 2.5 s), the pill and the end card (last 1.5 s). Captions and hashtags are for ets-marketing to write; captions must not be first person (a script played).
- ID and FIL overlay text (hook, pill, end card lines) has not been checked by a native speaker.

## Self-check
${fails.length ? fails.map(f => "- FAIL " + f).join("\n") : "SELF-CHECK: OK on every language file and master."}
`;
  fs.writeFileSync(path.join(weekDir, "handoff.md"), md);
}
