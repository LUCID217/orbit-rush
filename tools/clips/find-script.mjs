// Orbit Rush clip tool: find (and replay-check) a SCRIPTED take (2026-12-20).
// A scripted take is { seed, taps: [stepped-clock frames] } that plays out identically every time
// (see scripted.js). This searches seeds headless on the stepped clock with NO screenshots, aims
// with the bot's own logic, and freezes the taps of the first run that meets the moment's rule.
//
//   node tools/clips/find-script.mjs --www <game www dir> [--moment superlook] [--seeds 1-400]
//   node tools/clips/find-script.mjs --www <dir> --replay tools/clips/scripts/superlook.json [--n 3]
//
// Boot is the recorder's (record.mjs) exactly: same window, device scale, init scripts, PLAY tap,
// so a script found here plays the same in record.mjs (CLIP_SCRIPT=<path>).
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const VIEW = { width: 390, height: 693, scale: 1080 / 390 };   // as record.mjs (1080 × 1920 device px)

/* The test save the superlook take assumes (the laptop kit's): a calm-hd beginner (level 3,
   360 lifetime XP, first shop tier open and seen), Classic crystal orb (looks.skin "" and
   equip.skin 0) on the painted world violet_magenta_gold. Level matters to the run (orbit
   speed, ring size), so the script stores this save and replays only with it. */
export function superlookSave(opt = {}) {
  // opt { level, skin, world }: a look (job 261220-2120) is legit only when the level has opened it (looks.peak = level)
  const level = opt.level || 3, xp = n => Math.round(90 * Math.pow(n, 1.5));
  let life = 15; for (let k = 1; k < level; k++) life += xp(k);
  const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  return {
    v: 1, level, xpInLevel: 15, lifetimeXP: life, rebirths: 0, best: 400, lastRun: 240,
    runsPlayed: 6, ringsTotal: 40, perfectsTotal: 12, deaths: 6,
    streak: 1, lastDay: today, missions: [], missionSeed: 1, coins: 0, removeAds: false, iapGranted: [],
    owned: { trail: [0], skin: [0], bg: [0], sound: [0], fx: [0] },
    equip: { trail: 0, skin: 0, bg: 0, sound: 0, fx: 0 },
    shopSeen: { trail: 9, skin: 9, bg: 9, sound: 9, fx: 9 },
    looks: { skin: opt.skin || "", world: opt.world || "violet_magenta_gold", have: [], peak: level, ownTrail: false },
    muted: false, lowFX: false, musicOn: true, lang: "",
    crew: { sess: 0, last: -99, closes: 2, done: false },
  };
}
// a save's lastDay is "today" (no streak toast): refresh it at replay time
export function freshSave(save) { const d = new Date(); return { ...save, lastDay: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }; }

/* boot a fresh context exactly as record.mjs does, up to the frozen menu (no PLAY yet).
   Also used by record.mjs's scripted hook via startScripted(). */
export async function bootPage(browser, url, save, extraInit = []) {
  const origin = new URL(url).origin;
  const ctx = await browser.newContext({ viewport: null, hasTouch: true });
  await ctx.route(u => !u.href.startsWith(origin), r => r.abort());
  await ctx.addInitScript({ path: path.join(here, "clock.js") });
  await ctx.addInitScript(FREEZE_EARLY);
  await ctx.addInitScript(s => { localStorage.setItem("orbitRush.save.v1", JSON.stringify(s)); }, save);
  for (const p of extraInit) await ctx.addInitScript({ path: p });
  await ctx.addInitScript({ path: path.join(here, "scripted.js") });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(url);
  await bootSteps(page);
  return { ctx, page, errors };
}

/* Why the clock is frozen from the first line (found 2026-12-20): the game never resets Game.time
   and steps flights in fixed 1/240 s sub-steps from an accumulator (d.acc += dt). dt is
   (n+1)·STEP − n·STEP, whose last bits depend on n, the step count since the page loaded. With the
   recorder's real-time boot n differs take to take, so a SUPER landing whose capture falls exactly
   on a frame edge landed on frame 252 in one take and 253 in another. Frozen from the first line,
   the page boots in a fixed number of steps and every take has the same n, dt and Game.time. */
export const FREEZE_EARLY = "window.__clock && window.__clock.freeze();";
export const BOOT_STEPS = 60;   // steps from page start to the menu (1 s of game time)
export async function bootSteps(page) {
  // wait (real time, no steps) for the game's script to run, then take exactly BOOT_STEPS steps
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => typeof Game !== "undefined" && Game.state === "menu" && window.__clock.steps() === 0)) break;
    await page.waitForTimeout(50);
    if (i === 199) throw new Error("the game did not reach its menu with the clock frozen at step 0");
  }
  await page.waitForTimeout(300);   // let page loads (pictures) settle; they never touch gameplay
  // planets build (job 261221-1425): wait (real time) until the save's painted planet, shooter and world are baked,
  // so frame 1 already shows them. Older builds (no Look.planetArtId) skip this.
  for (let i = 0; i < 100; i++) {
    const ok = await page.evaluate(() => {
      if (typeof Look === "undefined" || !("planetArtId" in Look)) return true;
      const L = S.looks, want = (id, list) => (id && list.find(e => e.id === id) ? id : "");
      return Look.planetArtId === want(L.planet, LOOK_SKINS) && Look.skinArtId === want(L.skin, LOOK_SKINS) && Look.worldArtId === want(L.world, LOOK_WORLDS);
    });
    if (ok) break;
    if (i === 99) throw new Error("the save's planet/shooter/world art did not load in 10 s");
    await page.waitForTimeout(100);
  }
  // prism lettering build (27 Dec 2026): its letters come from a font file; wait (real time) so no label is drawn in a stand-in
  for (let i = 0; i < 100; i++) {
    if (await page.evaluate(() => typeof Prism === "undefined" || [...document.fonts].filter(f => /Orbit Prism/.test(f.family)).every(f => f.status === "loaded"))) break;
    if (i === 99) throw new Error("the game's lettering font did not load in 10 s");
    await page.waitForTimeout(100);
  }
  for (let i = 0; i < BOOT_STEPS; i++) await page.evaluate(() => window.__clock.step());
  if (!(await page.evaluate(() => Game.state === "menu"))) throw new Error("not on the menu after the boot steps");
}

/* from a frozen-or-live menu: seed the run, line the menu's idle frame cap up, tap PLAY, step
   until the run plays. The menu runs capped at 30 fps, so the frame before PLAY may or may not
   have been drawn; stepping until Game.lastT is "now" makes the run's first frame exactly one
   step long every time (otherwise the orbit can start one frame out of phase). Returns the
   number of steps taken after PLAY (logged; should be the same every take). */
export async function startScripted(page, seed, step) {
  await page.evaluate(s => { window.__clock.freeze(); Game.runSeed = s; }, seed);
  let aligned = false;
  for (let i = 0; i < 8 && !aligned; i++) { await step(); aligned = await page.evaluate(() => Game.lastT === performance.now()); }
  if (!aligned) throw new Error("menu frame never drawn on the stepped clock");
  const b = await page.locator("#btn-play").boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  let k = 0;
  for (; k < 30; k++) { await step(); if (await page.evaluate(() => Game.state === "playing" && !!Audio2.ctx)) break; }
  if (!(await page.evaluate(() => Game.state === "playing" && !!Audio2.ctx))) throw new Error("PLAY did not start a run with sound");
  const seedUsed = await page.evaluate(() => Game.seedUsed);
  if (seedUsed !== (seed >>> 0)) throw new Error(`run seed ${seedUsed}, wanted ${seed}`);
  return k + 1;
}

/* the superlook rule, checked on the event log as it grows. Returns "ok", "fail: why" or null (go on) */
const FPS = 60, LEAD = 15;   // the clip starts 0.25 s (15 frames) before the first release
export const RULES = {
  superlook: {
    find: { minFirst: 20, gap: 42, superGap: 48 },   // first release ≥ 0.33 s in; ~0.7–0.8 s orbit after each landing (calm)
    judge(evs, k) {
      const bad = evs.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type));
      if (bad) return "fail: " + bad.type + (bad.txt ? " " + bad.txt : "");
      const lands = evs.filter(e => e.type === "landing"), taps = evs.filter(e => e.type === "tap");
      if (taps.length && taps[0].f > 40) return "fail: first release at frame " + taps[0].f;
      if (lands[0] && !lands[0].perfect) return "fail: landing 1 not PERFECT";
      const sup = evs.find(e => e.type === "super");
      if (lands.length >= 2 && (!sup || sup.at !== 2)) return "fail: no SUPER on landing 2";
      if (lands.length > 8) return "fail: more than 8 landings (ring 8+ moves)";
      if (!sup) return taps.length && k - taps[0].f > 6 * FPS ? "fail: too slow" : null;
      if (sup.left < 3) return "fail: SUPER too short";
      if (!evs.some(e => e.type === "word" && e.f < sup.f && e.style !== "super")) return "fail: no tier word before SUPER";
      const end = evs.find(e => e.type === "superEnd");
      const t0 = taps[0].f - LEAD;
      if (!end) return k - t0 > 12 * FPS ? "fail: SUPER runs past 12 s" : null;
      // the moment: from 0.25 s before the first release to 1.5 s after BRILLIANT (the end card sits there)
      const len = (end.f + 90 - t0) / FPS;
      if (len > 12) return `fail: moment ${len.toFixed(1)} s`;
      return "ok";
    },
  },
  /* glowup (job 261221-0720): first release within 0.1 s, PERFECT landings 1-4 with no SUPER on
     landing 2 (the combo-3 roll misses) and SUPER on landing 4 (combo 5, the game's only other
     trigger), then ONE homed SUPER landing (landing 5); taps at the earliest PERFECT moment (gap 0) */
  glowlog: {   // job 261221-0806: log the run up to 7 s past landing 1 (or a death); glowPlan() judges offline
    find: { minFirst: 0, gap: 0, superGap: 16 },
    judge(evs, k) {
      if (evs.some(e => ["death", "over"].includes(e.type))) return "end: death";
      const l = evs.find(e => e.type === "landing");
      if (!l) return k > 120 ? "end: no landing" : null;
      return k - l.f > 7 * FPS ? "end: 7 s" : null;
    },
  },
  glowup: {
    find: { minFirst: 0, gap: 0, superGap: 14 },
    judge(evs, k) {
      const bad = evs.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type));
      if (bad) return "fail: " + bad.type + (bad.txt ? " " + bad.txt : "");
      const lands = evs.filter(e => e.type === "landing"), taps = evs.filter(e => e.type === "tap");
      if (!taps.length) return k > 40 ? "fail: first release after frame 40" : null;
      if (taps[0].f > 40) return "fail: first release at frame " + taps[0].f;   // the clip starts AT the release, so frame 0 is in flight
      const sup = evs.find(e => e.type === "super");
      for (let i = 0; i < Math.min(4, lands.length); i++) if (!lands[i].perfect) return `fail: landing ${i + 1} not PERFECT`;
      if (sup && sup.at !== 4) return "fail: SUPER on landing " + sup.at;
      if (lands.length >= 4 && !sup) return "fail: no SUPER on landing 4";
      if (sup && sup.left < 2) return "fail: SUPER too short";
      if (k - taps[0].f > 7 * FPS) return "fail: too slow";
      return lands.length >= 5 ? "ok" : null;
    },
  },
};

/* glowup with capped orbit waits (job 261221-0806): the search logs every seed's events (find mode,
   taps at the first PERFECT chance, SUPER shots superGap frames after each landing) and glowPlan()
   picks the clip window offline, so every relax tier is judged on the same runs.
   tier { maxWait, minLand, superAts, superMore }: after every landing up to the clip's last one the
   next release comes within maxWait frames; landings 1..superAt PERFECT; SUPER starts on landing
   superAt (4 = combo 5, 2 = combo 3) and at least superMore landings follow it, all in SUPER; the clip
   has at most 7 landings (8 looks); landing 1 is 18-36 frames after the clip's first frame; play
   (clip start to 0.3 s after the last landing) is 5.0-6.8 s. */
export const GLOW_TIERS = [
  { name: "as asked", maxWait: 18, minLand: 7, superAts: [4], superMore: 3 },
  { name: "max wait 24", maxWait: 24, minLand: 7, superAts: [4], superMore: 3 },
  { name: "max wait 24, 6 landings", maxWait: 24, minLand: 6, superAts: [4], superMore: 3 },
  { name: "max wait 24, 6 landings, SUPER on combo 3 or 5", maxWait: 24, minLand: 6, superAts: [4, 2], superMore: 4 },
];
export const GLOW = { tail: 18, firstMin: 18, firstMax: 36, startMin: 6, playMin: 300, playMax: 408, maxLand: 7, superGap: 16 };
export function glowPlan(evs, tier, playMin = GLOW.playMin) {
  const lands = evs.filter(e => e.type === "landing"), taps = evs.filter(e => e.type === "tap");
  const sup = evs.find(e => e.type === "super");
  if (!sup || !tier.superAts.includes(sup.at) || lands.length < sup.at) return null;
  for (let i = 0; i < sup.at; i++) if (!lands[i].perfect) return null;
  const L1 = lands[0].f;
  let best = null;
  for (let n = Math.max(tier.minLand, sup.at + tier.superMore); n <= Math.min(GLOW.maxLand, sup.at + sup.left, lands.length); n++) {
    const Ln = lands[n - 1].f, endPic = Ln + GLOW.tail;
    if (evs.some(e => ["death", "save", "over", "levelup", "toast"].includes(e.type) && e.f <= endPic)) break;
    let waits = [], ok = true;
    for (let i = 0; i < n - 1; i++) {
      const t = taps.find(t => t.f > lands[i].f); const w = t ? t.f - lands[i].f : 1e9;
      waits.push(w); if (w > tier.maxWait) { ok = false; break; }
    }
    if (!ok) break;
    for (let x = GLOW.firstMin; x <= GLOW.firstMax; x++) {
      const s = L1 - x, play = endPic - s + 1;
      if (s < GLOW.startMin || play < playMin || play > GLOW.playMax) continue;
      const tot = play + 66, supFrac = (lands[sup.at - 1].f - s) / tot;
      const c = { n, start: s, firstLook: x, endPic, play, playS: +(play / FPS).toFixed(2), waits, superAt: sup.at, superLeft: sup.left, supFrac: +supFrac.toFixed(3) };
      if (!best || c.supFrac > best.supFrac) best = c;
    }
  }
  return best;
}

export async function playOnce(browser, url, { seed, save, mode, taps, find, endFrame, judge, maxFrames = 900 }) {
  const { ctx, page, errors } = await bootPage(browser, url, save);
  try {
    const step = () => page.evaluate(() => window.__clock.step());
    const playSteps = await startScripted(page, seed, step);
    await page.evaluate(cfg => { window.__clipScript(cfg); }, { mode, taps, find });
    let verdict = null, k = 0;
    for (; k < (endFrame || maxFrames); k++) {
      await step();
      if (judge && k % 6 === 5) {
        const evs = await page.evaluate(() => window.__script.events);
        verdict = judge(evs, k + 1);
        if (verdict) break;
      }
    }
    const out = await page.evaluate(() => ({ events: window.__script.events, taps: window.__script.taps, k: window.__script.k, time: Game.time }));
    return { ...out, verdict, playSteps, errors };
  } finally { await ctx.close(); }
}

export function serve(dir) {
  const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".css": "text/css" };
  return new Promise(res => {
    const srv = http.createServer((req, r) => {
      const p = path.join(dir, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
      if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(r);
    }).listen(0, "127.0.0.1", () => res(srv));
  });
}

const sig = evs => JSON.stringify(evs.filter(e => e.type !== "toast"));
export function summary(evs) {
  return evs.filter(e => e.type !== "tap").map(e => `${e.f}:${e.type}${e.type === "landing" ? (e.perfect ? "P" : "h") + (e.super ? "S" + e.super : "") : e.type === "word" ? " " + e.txt : e.type === "super" ? " x" + e.left : ""}`).join(" ");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
  const www = path.resolve(arg("www", "output/live-main/www"));
  const srv = await serve(www);
  const url = `http://127.0.0.1:${srv.address().port}/index.html?lang=${arg("lang", "en")}`;
  const scale = +arg("scale", VIEW.scale);
  const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required",
    `--force-device-scale-factor=${scale}`, `--window-size=${VIEW.width},${VIEW.height}`] });
  let commit = null; try { commit = execSync("git rev-parse --short HEAD", { cwd: www }).toString().trim(); } catch (e) {}
  try {
    if (arg("max-wait")) {
      await glowSearch(browser, url, arg, commit);
    } else if (arg("replay")) {
      const sc = JSON.parse(fs.readFileSync(arg("replay"), "utf8"));
      const n = +arg("n", 3), logs = [];
      for (let i = 0; i < n; i++) {
        const r = await playOnce(browser, url, { seed: sc.seed, save: freshSave(sc.save), mode: "play", taps: sc.taps, endFrame: sc.endFrame });
        logs.push(r);
        console.log(`replay ${i + 1} (scale ${scale.toFixed(3)}): ${sig(r.events) === sig(sc.expect) ? "MATCHES script" : "DIFFERS"} · ${r.playSteps} PLAY steps · errors ${r.errors.length}\n  ${summary(r.events)}`);
      }
      const same = logs.every(l => sig(l.events) === sig(sc.expect));
      console.log(same ? "REPLAY: IDENTICAL" : "REPLAY: DIFFERENT");
      process.exitCode = same ? 0 : 1;
    } else {
      const moment = arg("moment", "superlook"), rule = RULES[moment];
      const [a, b] = arg("seeds", "1-400").split("-").map(Number);
      const save = superlookSave({ level: +arg("level", 3), skin: arg("skin", ""), world: arg("world", "violet_magenta_gold") });
      const skipSeeds = String(arg("skip", "9")).split(",").map(Number);
      const outFile = arg("out", path.join(here, "scripts", moment + ".json"));
      let found = null;
      for (let seed = a; seed <= b && !found; seed++) {
        if (skipSeeds.includes(seed)) continue;
        const r = await playOnce(browser, url, { seed, save, mode: "find", find: rule.find, judge: rule.judge });
        console.log(`seed ${seed}: ${r.verdict || "no verdict"} · ${summary(r.events)}`);
        if (r.verdict === "ok") found = { seed, r };
      }
      if (!found) throw new Error("no seed met the rule");
      const { seed, r } = found;
      const first = r.taps[0];
      rest: { if (moment === "glowup") {
        // glowup: taps up to landing 5; the take runs 1.5 s past landing 5 (the cut ends ~0.5 s after it)
        const l5 = r.events.filter(e => e.type === "landing")[4];
        const taps = r.taps.filter(f => f <= l5.f), endFrame = l5.f + 90;
        const full = await playOnce(browser, url, { seed, save, mode: "play", taps, endFrame });
        const bad = full.events.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type));
        if (bad) throw new Error("the frozen script meets " + bad.type + " before its end frame");
        const script = { moment, seed, taps, endFrame,
          frameZero: "frame 0 = first __clock.step() after PLAY has started the run (record.mjs installs the script there); a tap on frame k is dispatched just before step k",
          clip: { startFrame: first, endFrame, seconds: +((endFrame - first) / FPS).toFixed(2), firstRelease: first },
          game: { repo: "LUCID217/orbit-rush", commit: commit || "868d43f", file: "www/index.html" },
          view: { width: VIEW.width, height: VIEW.height, deviceScale: +VIEW.scale.toFixed(4), lang: arg("lang", "en") },
          save, saveNote: `level ${save.level} save; the look (looks.skin/world) is swapped per take, gameplay identical (replay-checked per look)`,
          summary: { landings: full.events.filter(e => e.type === "landing").map(e => e.f), line: summary(full.events) },
          expect: full.events };
        fs.mkdirSync(path.dirname(outFile), { recursive: true });
        fs.writeFileSync(outFile, JSON.stringify(script, null, 1));
        console.log("wrote " + outFile + "\n" + JSON.stringify({ seed, taps, endFrame, summary: script.summary }, null, 1));
        break rest;
      }
      const end = r.events.find(e => e.type === "superEnd");
      // end frame: 1.5 s past BRILLIANT, at least 10 s of moment (from 0.25 s before the first release)
      const endFrame = Math.max(end.f + 90, first - LEAD + 10 * FPS);
      // play the found taps once to the end frame to get the full expected log (no taps added after SUPER)
      const taps = r.taps.filter(f => f <= end.f);
      const full = await playOnce(browser, url, { seed, save, mode: "play", taps, endFrame });
      const bad = full.events.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type));
      if (bad) throw new Error("the frozen script meets " + bad.type + " before its end frame");
      const sup = full.events.find(e => e.type === "super");
      const script = {
        moment, seed, taps, endFrame,
        frameZero: "frame 0 = first __clock.step() after PLAY has started the run (record.mjs installs the script there); a tap on frame k is dispatched just before step k",
        clip: { startFrame: first - LEAD, endFrame, seconds: +((endFrame - (first - LEAD)) / FPS).toFixed(2), firstRelease: first },
        game: { repo: "LUCID217/orbit-rush", commit: commit || "868d43f", file: "www/index.html" },
        view: { width: VIEW.width, height: VIEW.height, deviceScale: +VIEW.scale.toFixed(4), lang: arg("lang", "en") },
        save, saveNote: `calm-hd beginner (level ${save.level}, ${save.lifetimeXP} lifetime XP), orb ${save.looks.skin || "Classic"}, world ${save.looks.world} (both open at level ${save.looks.peak}); lastDay is set to today at replay`,
        summary: { superAtLanding: sup.at, superLandings: sup.left, wordsBeforeSuper: full.events.filter(e => e.type === "word" && e.f < sup.f).map(e => e.txt),
          landings: full.events.filter(e => e.type === "landing").length, line: summary(full.events) },
        expect: full.events,
      };
      fs.mkdirSync(path.join(here, "scripts"), { recursive: true });
      const out = outFile;
      fs.writeFileSync(out, JSON.stringify(script, null, 1));
      console.log("wrote " + out + "\n" + JSON.stringify({ seed, taps, endFrame, clip: script.clip, summary: script.summary }, null, 1)); }
    }
  } finally { await browser.close(); srv.close(); }
}

/* glowup --max-wait search (job 261221-0806). Seeds run --jobs at a time (each in its own context on the
   frozen clock, so parallel runs can't touch each other); every log goes to --log (JSON lines) */
async function glowSearch(browser, url, arg, commit) {
  const [a, b] = arg("seeds", "1-400").split("-").map(Number);
  const skip = String(arg("skip", "")).split(",").map(Number);
  const save = superlookSave({ level: +arg("level", 10), skin: arg("skin", "lava_magma"), world: arg("world", "purple_orange_sunset") });
  const tiers = GLOW_TIERS.map(t => ({ ...t, maxWait: t.name === "as asked" ? +arg("max-wait") : t.maxWait }));
  const logFile = arg("log", "output/glowup-r2/search.jsonl"), jobs = +arg("jobs", 6);
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const done = new Map();   // a retry keeps the seeds an earlier try logged
  if (fs.existsSync(logFile)) for (const l of fs.readFileSync(logFile, "utf8").split("\n")) if (l.trim()) { const r = JSON.parse(l); done.set(r.seed, r); }
  const seeds = []; for (let s = a; s <= b; s++) if (!skip.includes(s) && !done.has(s)) seeds.push(s);
  let next = 0;
  const work = async () => {
    while (next < seeds.length) {
      const seed = seeds[next++];
      const r = await playOnce(browser, url, { seed, save, mode: "find", find: RULES.glowlog.find, judge: RULES.glowlog.judge });
      const rec = { seed, verdict: r.verdict, taps: r.taps, events: r.events };
      fs.appendFileSync(logFile, JSON.stringify(rec) + "\n"); done.set(seed, rec);
      const p = glowPlan(r.events, tiers[0]);
      console.log(`seed ${seed}: ${p ? "MEETS " + JSON.stringify(p) : r.verdict} · ${summary(r.events)}`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, work));
  const all = [...done.values()].filter(r => r.seed >= a && r.seed <= b && !skip.includes(r.seed)).sort((x, y) => x.seed - y.seed);
  let pick = null;
  if (arg("pick")) {
    // job 261221-0900: film a run the search already logged (no new search). --pick <seed> takes the loosest
    // tier with no play floor; --lead <frames> puts the clip start that many frames before landing 1.
    const r = done.get(+arg("pick")), t = tiers[tiers.length - 1];
    const p = r && glowPlan(r.events, t, 0);
    if (!p) throw new Error("seed " + arg("pick") + " is not in the log or fails the loosest tier");
    if (arg("lead")) { const L1 = r.events.find(e => e.type === "landing").f; p.start = L1 - +arg("lead"); p.firstLook = +arg("lead"); p.play = p.endPic - p.start + 1; p.playS = +(p.play / FPS).toFixed(2); }
    pick = { tier: t, r, p };
  }
  for (const t of pick ? [] : tiers) {
    for (const r of all) { const p = glowPlan(r.events, t); if (p) { pick = { tier: t, r, p }; break; } }
    console.log(`tier "${t.name}": ${pick ? "seed " + pick.r.seed : "no seed"} of ${all.length}`);
    if (pick) break;
  }
  if (!pick) {
    // what stops it: the longest play any seed reaches when every other rule of the loosest tier holds
    const t = tiers[tiers.length - 1]; let near = null;
    for (const r of all) { const p = glowPlan(r.events, t, 0); if (p && (!near || p.play > near.p.play)) near = { r, p }; }
    console.log("NO SEED. Longest play meeting every other rule (loosest tier): " + (near ? `seed ${near.r.seed} ${JSON.stringify(near.p)}` : "none"));
    const flights = []; for (const r of all) { const ev = r.events; for (const tp of ev.filter(e => e.type === "tap")) { const l = ev.find(e => e.type === "landing" && e.f > tp.f); if (l) flights.push(l.f - tp.f); } }
    flights.sort((x, y) => x - y);
    console.log(`flight frames (tap to landing) over ${flights.length} shots: min ${flights[0]} median ${flights[flights.length >> 1]} max ${flights[flights.length - 1]}`);
    process.exitCode = 2; return;
  }
  const { tier, r, p } = pick, seed = r.seed;
  const lands = r.events.filter(e => e.type === "landing");
  const taps = r.taps.filter(f => f <= lands[p.n - 1].f), endFrame = p.endPic + 30;
  const full = await playOnce(browser, url, { seed, save, mode: "play", taps, endFrame });
  const bad = full.events.find(e => ["death", "save", "over", "levelup", "toast"].includes(e.type));
  if (bad) throw new Error("the frozen script meets " + bad.type + " before its end frame");
  const script = { moment: "glowup", seed, taps, endFrame, tier: tier.name, plan: p,
    frameZero: "frame 0 = first __clock.step() after PLAY has started the run (record.mjs installs the script there); a tap on frame k is dispatched just before step k",
    clip: { startFrame: p.start, endFrame: p.endPic, seconds: p.playS, firstRelease: taps[0] },
    game: { repo: "LUCID217/orbit-rush", commit: commit || "868d43f", file: "www/index.html" },
    view: { width: VIEW.width, height: VIEW.height, deviceScale: +VIEW.scale.toFixed(4), lang: arg("lang", "en") },
    save, saveNote: `level ${save.level} save; the look (looks.skin/world) is swapped per take, gameplay identical (replay-checked per look)`,
    summary: { landings: full.events.filter(e => e.type === "landing").map(e => e.f), line: summary(full.events) },
    expect: full.events };
  const out = arg("out", path.join(here, "scripts", "glowup", "or-glowup-sample-r2.json"));
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(script, null, 1));
  console.log("wrote " + out + "\n" + JSON.stringify({ seed, tier: tier.name, taps, plan: p, summary: script.summary }, null, 1));
}
