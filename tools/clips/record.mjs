// Orbit Rush clip tool: record one real take (brief 014).
// A fresh browser context loads the live game (www/ of origin/main, served
// locally), starts from a test save a player could reach, taps PLAY, and the
// scripted player (bot.js) plays through the game's own input. We keep:
//   frames/NNNNN.png + frames.json  (the screen, 1080 px wide, one picture per 1/60 s step)
//   audio.f32 + audio.json          (the game's own Web Audio output, tapped
//                                    from its master bus with an AudioWorklet)
//   log.json                        (per-frame game state + events, for the editor)
// All times are converted to one clock: epoch milliseconds.
// Frame-stepped (job 005): clock.js makes the page's time virtual. The recorder moves
// it 1/60 s, waits for the paint, grabs a screenshot, and repeats. Capture speed only
// changes how long filming takes, never how smooth the clip is. The game's audio
// context is rendered offline on the same clock (see clock.js).
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
// ── SCRIPTED TAKES hook (2026-12-20; scripted.js, find-script.mjs) ──────────────────────────
// CLIP_SCRIPT=<path to a script JSON> films that script: { seed, taps: [frames] }, the same
// play every take. Without it, a moment that has tools/clips/scripts/<moment>.json (superlook)
// uses that script by default. Dice (bot.js aim, luck decides the take) only with CLIP_DICE=1.
import { FREEZE_EARLY, bootSteps, startScripted, freshSave } from "./find-script.mjs";
export function clipScript(clip) {
  if (process.env.CLIP_DICE === "1") return null;
  const p = process.env.CLIP_SCRIPT || (clip.script ? path.join(here, clip.script) : path.join(here, "scripts", `${clip.moment}.json`));
  if (!fs.existsSync(p)) { if (process.env.CLIP_SCRIPT) throw new Error("CLIP_SCRIPT not found: " + p); return null; }
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
// ── end SCRIPTED TAKES hook ────────────────────────────────────────────────────────────────

export const VIEW = { width: 390, height: 693, scale: 1080 / 390 };   // 1080 × 1920 device px
// CLIP_PROFILE=calm-hd: beginner save, natural pace, no FEVER,
// GPU flags (CLIP_GPU=headless|headed|off|software, default headless). Default profile unchanged.
export const CALM = process.env.CLIP_PROFILE === "calm-hd";
const GPU = process.env.CLIP_GPU || (CALM ? "headless" : "off");
export const GPU_ARGS = ["--use-angle=d3d11", "--enable-gpu-rasterization", "--ignore-gpu-blocklist", "--enable-zero-copy", "--disable-frame-rate-limit"];
// Linux (film/linux-gpu, 26 Dec 2026): CLIP_GPU=headless films on the NVIDIA card through ANGLE. CLIP_ANGLE picks the
// way in (cloud/prove-gpu.mjs tries them and names the one that works). CLIP_GPU=software is the CPU renderer, for
// rehearsal only. The headless shell is used on purpose: full Chromium's window can't be narrower than 500 px.
export const LINUX_GPU_WAYS = {
  vulkan: ["--use-angle=vulkan", "--enable-features=Vulkan", "--disable-vulkan-surface"],
  "gl-egl": ["--use-gl=angle", "--use-angle=gl-egl"],
};
const LINUX_GPU_BASE = ["--enable-gpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--disable-software-rasterizer", "--disable-frame-rate-limit"];
export function launchOpts(extra = [], way = process.env.CLIP_ANGLE || "vulkan") {
  const args = [...extra];
  if (GPU === "software") args.push("--use-angle=swiftshader", "--disable-frame-rate-limit");
  else if (GPU !== "off" && process.platform === "linux") {
    if (!LINUX_GPU_WAYS[way]) throw new Error("CLIP_ANGLE must be one of " + Object.keys(LINUX_GPU_WAYS).join(", "));
    args.push(...LINUX_GPU_BASE, ...LINUX_GPU_WAYS[way]);
  } else if (GPU !== "off") args.push(...GPU_ARGS.filter(a => process.platform === "win32" || !a.startsWith("--use-angle")));
  return { headless: GPU !== "headed", ...(process.env.CLIP_CHANNEL ? { channel: process.env.CLIP_CHANNEL } : {}), args };
}
/* Linux GPU mode films on an NVIDIA card or not at all: judged from the renderer the browser itself reports and
   its own list of what runs on the card. Returns the reason to stop, or null. */
export function notNvidia(g) {
  if (GPU === "software" || GPU === "off" || process.platform !== "linux") return null;
  const r = String(g.renderer || "none");
  if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(r) || !/nvidia/i.test(r)) return `browser renderer is not NVIDIA: ${r}`;
  const f = g.features || {};
  for (const k of ["2d_canvas", "gpu_compositing", "rasterization"]) if (!/^enabled/.test(f[k] || "")) return `${k} is not on the card (${f[k] || "unknown"}), renderer ${r}`;
  return null;
}
// calm taps: perfects, with a plain landing ("h") after each run of perfects so the combo
// never reaches FEVER (combo 5; a perfect adds 1, a plain landing takes 2)
const SHORT = CALM && process.env.CLIP_LEN === "12";   // 12 s standard (see edit.mjs)
const CALM_TAPS = ["hold", "p", "p", "p", ...Array(12).fill(["h", "p", "p"]).flat()];

/* What each moment asks the scripted player to do (see bot.js for intents),
   and when the take has what it needs. */
export const MOMENTS = {
  fever:    { intents: ["hold"], done: s => s.maxCombo >= 8 && s.since("combo8") > 7000 },
  record:   { intents: ["hold"], done: s => s.has("newbest") && s.since("newbest") > 6000 },
  nearmiss: { intents: ["m", "hold", "p", "p", "p", "p", "p", "n"], done: s => s.has("over") && s.since("over") > 4000, fail: s => s.deaths.some(d => d.margin > 12) },
  onemore:  { intents: ["m", "hold", "p", "p", "x", "restart"], done: s => s.runCaptures(2) >= 6 && s.sinceStart(2) > 9000 },
  perfects: { intents: ["p", "p", "p", "p", "p", "p", "p", "p", "p", "hold"], done: s => s.movingCaptures >= 10 && s.since("firstMoving") > 15000 },
};
if (CALM) {
  // sinceStart: the take must also be long enough for the clip (the cut starts about 2.6 s
  // before the first landing and runs 15.3 s at least, 17.5 s for perfects)
  MOMENTS.perfects = { intents: CALM_TAPS, done: s => s.captures >= 13 && s.since("lastCapture") > 600 && s.sinceStart(1) > 23000, fail: s => s.maxCombo >= 5 || s.deaths.length > 0 };
  MOMENTS.record = { intents: CALM_TAPS, done: s => s.has("newbest") && s.since("newbest") > 9000 && s.sinceStart(1) > 20500, fail: s => s.maxCombo >= 5 || s.deaths.length > 0 };
  // job 261214-1341 (upgrades): these two show the game's own toasts, so `banners` lets them through
  // levelup: the save is a little under the next level and the next shop tier; the same calm taps
  // cross both. The take needs the level-up flash, then the game's "NEW IN SHOP" banner, and no other toast.
  MOMENTS.levelup = { intents: CALM_TAPS, banners: true,
    done: s => s.has("levelup") && s.has("banner") && s.since("banner") > 6000 && s.sinceStart(1) > 18500,
    fail: s => s.maxCombo >= 5 || s.deaths.length > 0 || s.has("toast") };
  if (SHORT) {
    // 12 s standard: takes end sooner (less to film), and nearmiss gets a calm version:
    // wide miss (spends the free save, cut out), hold, six landings under FEVER, then a miss
    // 2–12 px outside the ring. The take runs on 2.5 s past game over.
    MOMENTS.record.done = s => s.has("newbest") && s.since("newbest") > 3600;
    MOMENTS.levelup.done = (s, clip) => clip.save.expect === "tier" ? s.has("banner") && s.since("banner") > 5400 && s.sinceStart(1) > 14500
      : s.has("levelup") && s.has("banner") && s.since("banner") > 5400 && s.since("levelup") > 3600;
    MOMENTS.nearmiss = { intents: ["m", "hold", "p", "p", "h", "p", "p", "h", "n"], banners: true,
      done: s => s.has("over") && s.since("over") > 2500,
      fail: s => s.maxCombo >= 5 || s.deaths.some(d => d.margin > 12) || s.has("toast") || s.has("banner") || s.has("levelup") };
  }
  // superlook (job 261220-1635, the new look of release/or-2026-12-20): all PERFECTs from the first
  // ring, so the tier lettering climbs PERFECT (combo 2) → GREAT (3) → AWESOME (4) → AMAZING (5). The game rolls
  // SUPER at combo 3 (landing 2, 50 %) and combo 5 (landing 4, 80 %): only takes where it starts on landing 4 are
  // kept (the others are thrown away), then the first SUPER landing (5) is held 1.5 s.
  // Job 261220-1830 (relaxed): SUPER may start on ANY landing 2–5 if at least two tier words showed before it.
  MOMENTS.superlook = { minGapMs: 1550, intents: ["hold", ...Array(14).fill("p")], banners: true,
    done: s => s.superLandings >= 1 && s.since("superland") > 3300,
    fail: s => s.deaths.length > 0 || s.has("levelup") || s.has("toast") || (s.has("super") && (s.superLanding < 2 || s.superLanding > 5 || s.wordsBeforeSuper < +(process.env.CLIP_MINWORDS ?? 2))) || (s.captures >= 5 && !s.has("super") && s.since("lastCapture") > 400) };
  // newlook: one landing with the old skin, pause → Home, Shop → Skins → the new skin twice (the
  // game's two-tap buy, which also equips) → Back → PLAY, then calm perfects with the new skin.
  // 12 s standard: the shop taps a little closer together (the buy toast still reads for 1.3 s)
  const SHORT_AFTER = { 900: 800, 1000: 900, 1400: 1300, 800: 700 };
  const cell = c => `#u-grid .cell:nth-child(${c.buy.i + 1})`;
  MOMENTS.newlook = { banners: true,
    intents: c => ["hold", "p", { ui: "#btn-pause", after: 1300 }, { ui: "#btn-p-home", after: 500 },
      { ui: "#btn-unlocks", after: 1400 }, { ui: `#unlocks .tabs button[data-tab="${c.buy.cat}"]`, after: 900 },
      { ui: cell(c), after: 1000 }, { ui: cell(c), after: 1100 }, { ui: "#btn-u-back", after: 1400 }, { ui: "#btn-play", after: 800 },
      "p", "p", "p", ...Array(8).fill(["h", "p", "p"]).flat()].map(x => SHORT && x.ui && SHORT_AFTER[x.after] ? { ...x, after: SHORT_AFTER[x.after] } : x),
    done: s => SHORT ? s.runCaptures(2) >= 2 && s.sinceRunCapture(2, 2) > 3300 : s.runCaptures(2) >= 4 && s.since("lastCapture") > 600 && s.sinceStart(2) > 10000,
    fail: s => s.maxCombo >= 5 || s.deaths.length > 0 || s.has("levelup") || s.has("banner") || s.has("uifail") };
}

/* A save a player can reach: level 10, every hand-made shop item unlocked by
   lifetime XP (item 8 costs 12 005 XP) and bought, today's streak already
   counted (no boot toast), the email card closed twice (never shown again). */
export function testSave(clip) {
  const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  if (clip.moment === "superlook") {
    // the new game's own defaults (Classic crystal orb, violet_magenta_gold world) fill in everything
    // not named here (loadSave merges onto DEFAULT_SAVE). A beginner who has already played a few runs.
    return { v: 1, level: 6, xpInLevel: 0, lifetimeXP: 2539, best: clip.best, lastRun: Math.max(1, Math.round(clip.best * 0.6)),
      runsPlayed: 6, ringsTotal: 40, perfectsTotal: 12, deaths: 6, streak: 1, lastDay: today, missions: [], coins: 0,
      // job 261220-1925: a save without "looks" counts as an old save (classic sky): name the painted world and Classic orb
      looks: { skin: "", world: "violet_magenta_gold", have: [], peak: 6, ownTrail: false }, equip: { trail: 0, skin: 0, bg: 0, sound: 0, fx: 0 },
      crew: { sess: 0, last: -99, closes: 2, done: true } };
  }
  if (CALM) {
    // a beginner: item 0 of each shop tab plus the clip's look
    const L = clip.look, own = k => [...new Set([0, L[k]])];
    // clip.save (looks batches): the lowest level and lifetime XP at which every item of
    // the look is unlocked, set per clip in the plan file and checked in the page against
    // the game's own curves (checkSave). Without it: the level-3 beginner below.
    const sv = clip.save || { level: 3, xpInLevel: 15, lifetimeXP: 360, seen: 9 };
    const runs = Math.max(6, Math.round(sv.lifetimeXP / 60));
    return {
      // level 3 with 360 lifetime XP (90 + 255 for levels 1 and 2, 15 into level 3): the
      // first shop tier (350 XP) is already open and seen, and the next (1 137 XP) is out
      // of reach of one clip, so no "NEW IN SHOP" banner covers the play
      v: 1, level: sv.level, xpInLevel: sv.xpInLevel, lifetimeXP: sv.lifetimeXP, rebirths: 0,
      best: clip.best, lastRun: Math.max(1, Math.round(clip.best * 0.6)),
      runsPlayed: runs, ringsTotal: Math.round(runs * 6.7), perfectsTotal: runs * 2, deaths: runs,
      streak: 1, lastDay: today, missions: [], missionSeed: 1, coins: sv.coins || 0,
      removeAds: false, iapGranted: [],
      owned: { trail: own("trail"), skin: own("skin"), bg: own("bg"), sound: own("sound"), fx: own("fx") },
      equip: { trail: L.trail, skin: L.skin, bg: L.bg, sound: L.sound, fx: L.fx },
      shopSeen: { trail: sv.seen, skin: sv.seen, bg: sv.seen, sound: sv.seen, fx: sv.seen },
      muted: false, lowFX: false, musicOn: true, lang: "",
      crew: { sess: 0, last: -99, closes: 2, done: false },
    };
  }
  const own = [0, 1, 2, 3, 4, 5, 6, 7];
  const L = clip.look;
  return {
    v: 1, level: 10, xpInLevel: 2505, lifetimeXP: 12500, rebirths: 0,
    best: clip.best, lastRun: Math.round(clip.best * 0.6),
    runsPlayed: 40, ringsTotal: 900, perfectsTotal: 380, deaths: 40,
    streak: 3, lastDay: today, missions: [], missionSeed: 1, coins: 35,
    removeAds: false, iapGranted: [],
    owned: { trail: own, skin: own, bg: own, sound: own, fx: own },
    equip: { trail: L.trail, skin: L.skin, bg: L.bg, sound: L.sound, fx: L.fx },
    shopSeen: { trail: 9, skin: 9, bg: 9, sound: 9, fx: 9 },
    muted: false, lowFX: false, musicOn: true, lang: "",
    crew: { sess: 0, last: -99, closes: 2, done: false },
  };
}

const WORKLET = `class Tap extends AudioWorkletProcessor{
  constructor(){super();this.n=0;this.L=new Float32Array(4096);this.R=new Float32Array(4096);this.f0=-1;}
  process(inp){const i=inp[0];if(!i||!i.length)return true;
    const l=i[0],r=i[1]||i[0];if(this.f0<0)this.f0=currentFrame;
    this.L.set(l,this.n);this.R.set(r,this.n);this.n+=l.length;
    if(this.n>=4096){this.port.postMessage({f0:this.f0,L:this.L.slice(0,this.n),R:this.R.slice(0,this.n)});this.n=0;this.f0=-1;}
    return true;}}
registerProcessor("clip-tap",Tap);`;

// a take whose screenshot does not come back in FRAME_TIMEOUT_MS is failed, its browser closed,
// and the take is filmed once more from scratch; any other error is thrown as before
const FRAME_TIMEOUT_MS = +process.env.CLIP_FRAME_TIMEOUT_MS || 15000;
export async function recordTake(opts) {
  try { return await recordTakeOnce(opts); }
  catch (e) {
    if (process.env.CLIP_ONE_TAKE === "1" || !/frame \d+ screenshot did not return/.test(String(e && e.message))) throw e;   // CLIP_ONE_TAKE: paid machine, no second try
    (opts.log || (() => {}))("frame timeout, take failed: " + e.message + " — retrying the take once from scratch");
    return await recordTakeOnce(opts);
  }
}
async function recordTakeOnce({ url, clip, outDir, timeoutMs = 75000, log = () => {} }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, "frames"), { recursive: true });
  const SCRIPT = clipScript(clip);   // SCRIPTED TAKES hook
  const moment = MOMENTS[clip.moment] || (SCRIPT ? { intents: [], done: () => false } : undefined);
  const origin = new URL(url).origin;
  // device scale via the browser flag, not page emulation, so screenshots are device pixels
  const browser = await chromium.launch(launchOpts(["--autoplay-policy=no-user-gesture-required",
    `--force-device-scale-factor=${VIEW.scale}`, `--window-size=${VIEW.width},${VIEW.height}`]));
  try {
    if (CALM && !recordTake.gpu) { recordTake.gpu = await gpuReport(browser); log(`renderer: ${recordTake.gpu.renderer} · canvas: ${recordTake.gpu.canvas} · GPU ${recordTake.gpu.gpu ? "yes" : "NO"}`); }
    const stop = CALM ? notNvidia(recordTake.gpu) : null;
    if (stop) throw Object.assign(new Error("NOT ON THE NVIDIA CARD: " + stop), { code: "NO_NVIDIA" });
    const ctx = await browser.newContext({ viewport: null, hasTouch: true });
    // nothing leaves the machine: no stats hits, no fonts, no ads
    await ctx.route(u => !u.href.startsWith(origin), r => r.abort());
    await ctx.addInitScript({ path: path.join(here, "clock.js") });   // first: the stepped clock
    if (SCRIPT) await ctx.addInitScript(FREEZE_EARLY);                 // SCRIPTED TAKES hook: frozen from the first line
    await ctx.addInitScript(save => { localStorage.setItem("orbitRush.save.v1", JSON.stringify(save)); }, SCRIPT ? freshSave(SCRIPT.save) : testSave(clip));
    await ctx.addInitScript({ path: path.join(here, "bot.js") });
    if (SCRIPT) await ctx.addInitScript({ path: path.join(here, "scripted.js") });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    // audio: PCM chunks arrive here
    const audio = fs.openSync(path.join(outDir, "audio.f32"), "w");
    const audioMeta = { sr: 0, chunks: [] };
    let audioFrames = 0;
    await page.exposeFunction("__pcm", (f0, b64) => {
      const buf = Buffer.from(b64, "base64");
      fs.writeSync(audio, buf);
      audioMeta.chunks.push({ f0, at: audioFrames, n: buf.length / 8 });
      audioFrames += buf.length / 8;
    });

    await page.goto(url);
    if (SCRIPT) await bootSteps(page);   // SCRIPTED TAKES hook: a fixed number of boot steps
    else {
      await page.waitForFunction(() => typeof Game !== "undefined" && Game.state === "menu");
      await page.waitForTimeout(400);
    }
    const env = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
    if (env.w !== VIEW.width || env.h !== VIEW.height || Math.abs(env.dpr - VIEW.scale) > 0.01) throw new Error("viewport is not 390×693 @1080 px: " + JSON.stringify(env));

    // a plan-set save must be one the game itself agrees a player can have, with no
    // level-up and no new shop tier within reach of one clip (asked of the game's own functions)
    if (clip.save && clip.save.expect) {
      // upgrades moments: the save must be the one the moment needs, by the game's own curves
      const why = await page.evaluate(([look, expect, buy, clipRoom]) => {
        let cum = 0; for (let l = 1; l < S.level; l++) cum += xpForLevel(l);
        const n = unlockedCount(), bad = [];
        if (cum + S.xpInLevel !== S.lifetimeXP || S.xpInLevel >= xpForLevel(S.level)) bad.push(`level ${S.level} + ${S.xpInLevel} XP is not ${S.lifetimeXP} lifetime XP`);
        for (const k of Object.keys(look)) {
          if (look[k] >= n) bad.push(`${k} ${look[k]} is not unlocked (${n} tiers open)`);
          if (S.equip[k] !== look[k] || !S.owned[k].includes(look[k])) bad.push(`${k} ${look[k]} not owned and equipped`);
        }
        const toLevel = xpForLevel(S.level) - S.xpInLevel, toTier = unlockCost(n) - S.lifetimeXP;
        if (expect === "tier") {
          // 12 s standard: the next shop tier opens on the third or fourth landing; the banner is the payoff, no level-up in reach
          if (toTier < 60 || toTier > 110) bad.push(`next tier ${toTier} XP away: the banner would not come mid-clip`);
          if (toLevel < toTier + 150) bad.push("a level-up is within reach of the clip");
          if (UI.shopHasNew()) bad.push("the shop already shows a NEW badge");
        } else if (expect === "tierlevel") {
          // 12 s standard: the next shop tier opens first (on the second or third landing), the level-up follows in the same calm run
          if (toTier < 25 || toTier > 100) bad.push(`next tier ${toTier} XP away: the banner would not come just after the hook`);
          if (toLevel <= toTier + 40 || toLevel > 260) bad.push(`level-up ${toLevel} XP away: not after the tier within one short run`);
          if (UI.shopHasNew()) bad.push("the shop already shows a NEW badge");
          if ((S.level + 1) % 10 === 0) bad.push("the level-up would show a milestone toast");
        } else if (expect === "levelup") {
          // a little under both: one calm run (about 150 to 550 XP) really crosses the level, then the tier
          if (toLevel > 200 || toTier > 250) bad.push(`level-up ${toLevel} XP away, next tier ${toTier} XP away: not within one calm run`);
          if (toTier < toLevel) bad.push("the tier would open before the level-up");
          if (UI.shopHasNew()) bad.push("the shop already shows a NEW badge");
        } else if (expect === "newtier") {
          // the newest tier is open but not yet seen in the shop; coins for one item in it; nothing else in reach
          if (buy.i !== n - 1) bad.push(`${buy.cat} ${buy.i} is not in the newest open tier (${n - 1})`);
          if (S.owned[buy.cat].includes(buy.i)) bad.push("the item is already owned");
          if (S.coins < coinPrice(buy.i)) bad.push(`${S.coins} coins, the item costs ${coinPrice(buy.i)}`);
          if (S.coins >= coinPrice(buy.i) * 2) bad.push("coins for more than one item of the tier");
          if (S.shopSeen[buy.cat] !== n - 1 || !UI.shopHasNew()) bad.push("the tier is not new in the shop");
          if (S.lifetimeXP - unlockCost(n - 1) > 100) bad.push("the tier was not opened just now");
          const room = clipRoom || 350;
          if (toLevel < room || toTier < room) bad.push("a level-up or another tier is within reach of the clip");
        } else bad.push("unknown save.expect " + expect);
        return bad;
      }, [clip.look, clip.save.expect, clip.buy || null, clip.save.room || 0]);
      if (why.length) throw new Error("test save refused: " + why.join("; "));
    } else if (clip.save) {
      const why = await page.evaluate(([look, room]) => {
        let cum = 0; for (let l = 1; l < S.level; l++) cum += xpForLevel(l);
        const n = unlockedCount(), bad = [];
        if (cum + S.xpInLevel !== S.lifetimeXP || S.xpInLevel >= xpForLevel(S.level)) bad.push(`level ${S.level} + ${S.xpInLevel} XP is not ${S.lifetimeXP} lifetime XP`);
        for (const k of Object.keys(look)) {
          if (look[k] >= n) bad.push(`${k} ${look[k]} is not unlocked (${n} tiers open)`);
          if (S.equip[k] !== look[k] || !S.owned[k].includes(look[k])) bad.push(`${k} ${look[k]} not owned and equipped`);
          if (S.owned[k].length !== new Set([0, look[k]]).size) bad.push(`${k}: owns more than item 0 and the look`);
          if (S.shopSeen[k] !== n) bad.push(`${k}: ${S.shopSeen[k]} tiers seen, ${n} open`);
        }
        if (xpForLevel(S.level) - S.xpInLevel < room) bad.push("a level-up is within reach of one clip");
        if (unlockCost(n) - S.lifetimeXP < room) bad.push("a new shop tier is within reach of one clip");
        if (UI.shopHasNew()) bad.push("the shop shows a NEW badge");
        return bad;
      }, [clip.look, 800]);
      if (why.length) throw new Error("test save refused: " + why.join("; "));
    }

    // from here the page's time only moves when we step it
    const cdp = await ctx.newCDPSession(page);
    const frames = [];
    let writing = Promise.resolve();
    const timeOrigin = await page.evaluate(() => { window.__clock.freeze(); return performance.timeOrigin; });
    // a step that never comes back (page stuck) ends the take instead of hanging the job
    const step = () => Promise.race([page.evaluate(() => window.__clock.step()),
      new Promise((_, rej) => setTimeout(() => rej(new Error(`step ${frames.length} did not return in 30 s; last events: ${JSON.stringify((lastState.events || []).slice(-6))}`)), 30000).unref())]);
    let lastState = {};
    const grab = async vt => {
      let tm;
      const shot = await Promise.race([cdp.send("Page.captureScreenshot", FMT === "png" ? { format: "png", optimizeForSpeed: true } : { format: "jpeg", quality: 100 }),
        new Promise((_, rej) => { tm = setTimeout(() => rej(new Error(`frame ${frames.length} screenshot did not return in ${FRAME_TIMEOUT_MS / 1000} s`)), FRAME_TIMEOUT_MS); })]).finally(() => clearTimeout(tm));
      const file = String(frames.length).padStart(5, "0") + "." + EXT;
      const buf = Buffer.from(shot.data, "base64");
      // hash of the picture: two steps in a row with the same hash are a repeated frame
      frames.push({ file, ts: timeOrigin + vt, h: crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16) });
      writing = writing.then(() => fs.promises.writeFile(path.join(outDir, "frames", file), buf));
    };

    // the player taps PLAY (a real touch: that is the gesture that starts the game's audio)
    if (SCRIPT) await startScripted(page, SCRIPT.seed, step);   // SCRIPTED TAKES hook: seed, line up, PLAY
    else {
    const b = await page.locator("#btn-play").boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    for (let i = 0; i < 30; i++) { await step(); if (await page.evaluate(() => Game.state === "playing" && !!Audio2.ctx)) break; }
    }
    if (!(await page.evaluate(() => Game.state === "playing" && !!Audio2.ctx))) throw new Error("PLAY did not start a run with sound");
    // tap the game's master bus (adds a listener node; the game's own graph is unchanged)
    audioMeta.sr = await page.evaluate(async code => {
      const ac = Audio2.ctx;
      await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "application/javascript" })));
      const node = new AudioWorkletNode(ac, "clip-tap", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" });
      const sink = ac.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ac.destination);
      Audio2.master.connect(node);
      node.port.onmessage = e => {
        const { f0, L, R } = e.data, n = L.length, out = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) { out[i * 2] = L[i]; out[i * 2 + 1] = R[i]; }
        const u8 = new Uint8Array(out.buffer); let s = "";
        for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        window.__pcm(f0, btoa(s));
      };
      return ac.sampleRate;
    }, WORKLET);
    if (SCRIPT) {
      // SCRIPTED TAKES hook: bot.js only logs (a UI intent that never comes due, so it never taps);
      // scripted.js fires the script's taps and pushes them into the bot's events for edit.mjs
      await page.evaluate(() => window.__clipBot([{ ui: "#clip-script-never", after: 1e12 }], {}));
      await page.evaluate(taps => { window.__clipScript({ mode: "play", taps }); }, SCRIPT.taps);
    } else
    await page.evaluate(([intents, minGapMs]) => window.__clipBot(intents, { firstTapDelayMs: 300, restartDelayMs: 600, holdMs: 3200, ...(minGapMs ? { minGapMs } : {}) }), [typeof moment.intents === "function" ? moment.intents(clip) : moment.intents, moment.minGapMs || 0]);

    // film: one step, one picture, until the take has its moment (limit in game time)
    const realT0 = Date.now(), maxSteps = Math.round(timeoutMs / 1000 * 60);
    let state, ok = false, reason = "timeout";
    for (let k = 0; k < maxSteps; k++) {
      await grab(await step());
      // SCRIPTED TAKES hook: the take runs 0.5 s past the script's end frame (the cut needs frames up to
      // endFrame itself); the events up to endFrame must be the script's, else fail loudly (no retry)
      if (SCRIPT && k + 1 >= SCRIPT.endFrame + 30) {
        const evs = await page.evaluate(() => window.__script.events);
        const keep = a => a.filter(e => e.type !== "toast" && e.f < SCRIPT.endFrame).map(e => JSON.stringify(e));
        const got = keep(evs), want = keep(SCRIPT.expect);
        const i = got.findIndex((e, j) => e !== want[j]), at = i < 0 ? (got.length === want.length ? -1 : Math.min(got.length, want.length)) : i;
        ok = at < 0;
        reason = ok ? "ok" : `NOT DETERMINISTIC: take drifts from the script at event ${at}: got ${got[at] || "(none)"}, script has ${want[at] || "(none)"} (wrong game build or save?)`;
        break;
      }
      if (k % 15 !== 14) continue;
      state = await page.evaluate(() => ({ events: window.__bot.events, now: performance.now(), level: S.level,
        toasts: [...document.querySelectorAll("#toasts > *")].map(e => e.textContent), lvlfx: document.getElementById("lvlfx").classList.contains("on") }));
      lastState = state;
      const s = summarize(state.events, state.now);
      // calm: nothing may cover the play (toasts live 3.2 s, so a look every 0.25 s sees each one)
      if (CALM && !moment.banners && (state.toasts.length || state.lvlfx)) { reason = "banner on screen: " + (state.toasts[0] || "level-up flash"); break; }
      if (!SCRIPT && moment.fail && moment.fail(s)) { reason = "moment failed: " + JSON.stringify({ deaths: s.deaths, maxCombo: s.maxCombo, superLanding: s.superLanding, wordsBeforeSuper: s.wordsBeforeSuper, captures: s.captures, other: state.events.filter(e => ["toast", "uifail", "levelup", "banner"].includes(e.type)).map(e => e.type + " " + (e.txt || e.sel || e.level)) }); break; }
      if (!SCRIPT && moment.done(s, clip)) { ok = true; reason = "ok"; break; }
    }
    const msPerFrame = Math.round((Date.now() - realT0) / Math.max(1, frames.length));
    for (let i = 0; i < 20; i++) await step();      // flush the last sound blocks out of the tap
    await new Promise(r => setTimeout(r, 300));
    const dump = await page.evaluate(() => ({
      frames: window.__bot.frames, events: window.__bot.events, timeOrigin: performance.timeOrigin, audio: window.__clock.audio(),
      script: window.__script ? window.__script.events : null,
    }));
    await writing;
    fs.closeSync(audio);
    // map the game's clocks to epoch ms: page perf → +timeOrigin; audio ctx → via the
    // (perf, ctx.currentTime) pairs the bot logged each frame (median offset)
    const offs = dump.frames.filter(f => f.ac !== null).map(f => f.t - f.ac * 1000).sort((a, b) => a - b);
    const acOffsetPerf = offs[Math.floor(offs.length / 2)];
    const toEpoch = t => dump.timeOrigin + t;
    const logOut = {
      clip, ok, reason, errors, ...(SCRIPT ? { script: { seed: SCRIPT.seed, taps: SCRIPT.taps, events: dump.script }, scriptClip: SCRIPT.clip } : {}),
      frames: dump.frames.map(f => ({ ...f, t: toEpoch(f.t) })),
      events: dump.events.map(e => ({ ...e, t: toEpoch(e.t) })),
    };
    fs.writeFileSync(path.join(outDir, "log.json"), JSON.stringify(logOut));
    if (!ok) fs.writeFileSync(path.join(outDir, "..", `failed-${path.basename(outDir)}-${Date.now()}.json`), JSON.stringify({ reason, events: logOut.events }));
    fs.writeFileSync(path.join(outDir, "frames.json"), JSON.stringify(frames));
    // audio sample k of chunk c plays at ctx frame f0+k → epoch
    audioMeta.epochOfCtxFrame0 = toEpoch(acOffsetPerf);  // epoch ms of ctx time 0
    fs.writeFileSync(path.join(outDir, "audio.json"), JSON.stringify(audioMeta));
    // every frame is its own 1/60 s step; msPerFrame is only how long filming took
    const repeats = frames.filter((f, i) => i > 0 && f.h === frames[i - 1].h).length;
    const fps = { ...captureFps(frames), stepped: true, msPerFrame, repeats, soundJitterMs: +(offs[offs.length - 1] - offs[0]).toFixed(2) };
    if (!dump.audio.on) errors.push("the game's sound did not go through the stepped clock");
    fs.writeFileSync(path.join(outDir, "fps.json"), JSON.stringify(fps));
    log(`take ${clip.nn} ${clip.moment}: ${reason}, ${frames.length} frames, ${(audioFrames / (audioMeta.sr || 1)).toFixed(1)} s audio, stepped at 60 fps (${fps.min}–${fps.median} frames per game second), ${repeats} repeated picture(s), sound within ${fps.soundJitterMs} ms of the picture clock, filming took ${msPerFrame} ms a frame`);
    return { ok, reason, errors, fps };
  } finally {
    await browser.close();
  }
}

// lossless PNG by default; CLIP_FRAME_FMT=jpeg for JPEG 100 (smaller, a little faster)
const FMT = process.env.CLIP_FRAME_FMT === "jpeg" ? "jpeg" : "png";
export const EXT = FMT === "png" ? "png" : "jpg";

/* frames per whole second of game time in the take (stepped: always 60) */
export function captureFps(frames) {
  if (frames.length < 2) return { mean: 0, median: 0, min: 0, perSecond: [] };
  const t0 = frames[0].ts, secs = Math.floor((frames[frames.length - 1].ts - t0) / 1000);
  const per = Array(Math.max(secs, 1)).fill(0);
  for (const f of frames) { const k = Math.floor((f.ts - t0) / 1000); if (k < per.length) per[k]++; }
  const sorted = [...per].sort((a, b) => a - b);
  return { mean: +(per.reduce((a, b) => a + b, 0) / per.length).toFixed(1), median: sorted[Math.floor(sorted.length / 2)], min: sorted[0], perSecond: per };
}

/* which renderer the page got: the WebGL renderer string and chrome://gpu's feature list */
export async function gpuReport(browser) {
  const ctx = await browser.newContext();
  try {
    const p = await ctx.newPage();
    await p.goto("about:blank");
    const gl = await p.evaluate(() => {
      const c = document.createElement("canvas"), g = c.getContext("webgl2") || c.getContext("webgl");
      if (!g) return { renderer: "no WebGL" };
      const x = g.getExtension("WEBGL_debug_renderer_info");
      return { vendor: x ? g.getParameter(x.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.VENDOR), renderer: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) };
    });
    if (process.platform === "linux") {
      // the headless shell has no chrome://gpu page: ask the browser process itself
      const c = await browser.newBrowserCDPSession(), i = await c.send("SystemInfo.getInfo");
      const f = i.gpu.featureStatus || {}, aux = i.gpu.auxAttributes || {}, dev = (i.gpu.devices || [])[0] || {};
      await c.detach().catch(() => {});
      return { ...gl, canvas: f["2d_canvas"] || "?", webgl: f.webgl || "?", rasterization: f.rasterization || "?", gpu: /nvidia/i.test(gl.renderer || "") && /^enabled/.test(f["2d_canvas"] || ""),
        processRenderer: aux.glRenderer || "", driver: dev.driverVersion || "", browser: browser.version(), features: f };
    }
    let features = {};
    try {
      await p.goto("chrome://gpu");
      await p.waitForTimeout(1500);
      features = await p.evaluate(() => {
        // chrome://gpu nests its lists in shadow roots: walk them all
        const out = {}, walk = n => { if (!n) return;
          if (n.tagName === "LI") { const m = n.textContent.match(/^\s*([^:]+):\s*(.+)$/); if (m && !(m[1].trim() in out)) out[m[1].trim()] = m[2].trim(); }
          if (n.shadowRoot) walk(n.shadowRoot); for (const c of n.children || []) walk(c); };
        walk(document.documentElement);
        return out;
      });
    } catch (e) { features = { error: "chrome://gpu not available in this browser build; judged from the WebGL renderer" }; }
    const sw = /swiftshader|llvmpipe|software|basic render/i.test(gl.renderer || "");
    const canvas = features["Canvas"] || "?";
    return { ...gl, canvas, webgl: features["WebGL"] || "?", rasterization: features["Rasterization"] || "?", gpu: !sw && (canvas === "?" ? /nvidia|geforce|radeon|amd|intel|direct3d|d3d11/i.test(gl.renderer || "") : /hardware/i.test(canvas)), features };
  } finally { await ctx.close(); }
}

function summarize(events, now) {
  const last = type => { for (let i = events.length - 1; i >= 0; i--) if (events[i].type === type) return events[i]; return null; };
  const caps = events.filter(e => e.type === "capture");
  const c8 = caps.find(e => e.combo >= 8);
  const starts = events.map((e, i) => e.type === "start" ? i : -1).filter(i => i >= 0);
  return {
    maxCombo: Math.max(1, ...caps.map(e => e.combo)),
    has: type => !!last(type),
    deaths: events.filter(e => e.type === "death"),
    movingCaptures: caps.filter(e => e.moving && e.perfect).length,
    captures: caps.length,
    superLandings: caps.filter(e => e.sup).length,
    superLanding: (() => { const su = events.find(e => e.type === "super"); return su ? caps.filter(e => e.t <= su.t + 120).length : 0; })(),
    wordsBeforeSuper: (() => { const su = events.find(e => e.type === "super"); return su ? events.filter(e => e.type === "word" && e.t < su.t - 100).length : 0; })(),
    runCaptures: k => starts.length >= k ? events.slice(starts[k - 1]).filter(e => e.type === "capture").length : 0,
    // time since the i-th landing of run k
    sinceRunCapture: (k, i) => { const c = starts.length >= k ? events.slice(starts[k - 1]).filter(e => e.type === "capture")[i - 1] : null; return c ? now - c.t : -1; },
    sinceStart: k => starts.length >= k ? now - events[starts[k - 1]].t : -1,
    since: what => {
      const e = what === "combo8" ? c8 : what === "lastCapture" ? caps[caps.length - 1] : what === "firstMoving" ? caps.find(c => c.moving) : what === "superland" ? caps.find(c => c.sup) : last(what);
      return e ? now - e.t : -1;
    },
  };
}
