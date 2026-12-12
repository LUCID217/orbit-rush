// Orbit Rush clip tool: record one real take (brief 014).
// A fresh browser context loads the live game (www/ of origin/main, served
// locally), starts from a test save a player could reach, taps PLAY, and the
// scripted player (bot.js) plays through the game's own input. We keep:
//   frames/NNNNN.jpg + frames.json  (the screen, 1080 px wide, with capture times)
//   audio.f32 + audio.json          (the game's own Web Audio output, tapped
//                                    from its master bus with an AudioWorklet)
//   log.json                        (per-frame game state + events, for the editor)
// All times are converted to one clock: epoch milliseconds.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));

export const VIEW = { width: 390, height: 693, scale: 1080 / 390 };   // 1080 × 1920 device px

/* What each moment asks the scripted player to do (see bot.js for intents),
   and when the take has what it needs. */
export const MOMENTS = {
  fever:    { intents: ["hold"], done: s => s.maxCombo >= 8 && s.since("combo8") > 7000 },
  record:   { intents: ["hold"], done: s => s.has("newbest") && s.since("newbest") > 6000 },
  nearmiss: { intents: ["m", "hold", "p", "p", "p", "p", "p", "n"], done: s => s.has("over") && s.since("over") > 4000, fail: s => s.deaths.some(d => d.margin > 12) },
  onemore:  { intents: ["m", "hold", "p", "p", "x", "restart"], done: s => s.runCaptures(2) >= 6 && s.sinceStart(2) > 9000 },
  perfects: { intents: ["p", "p", "p", "p", "p", "p", "p", "p", "p", "hold"], done: s => s.movingCaptures >= 10 && s.since("firstMoving") > 15000 },
};

/* A save a player can reach: level 10, every hand-made shop item unlocked by
   lifetime XP (item 8 costs 12 005 XP) and bought, today's streak already
   counted (no boot toast), the email card closed twice (never shown again). */
export function testSave(clip) {
  const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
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

export async function recordTake({ url, clip, outDir, timeoutMs = 75000, log = () => {} }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, "frames"), { recursive: true });
  const moment = MOMENTS[clip.moment];
  const origin = new URL(url).origin;
  // device scale via the browser flag, not page emulation: the CDP screencast only
  // returns device pixels (1080 × 1920) that way
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required",
    `--force-device-scale-factor=${VIEW.scale}`, `--window-size=${VIEW.width},${VIEW.height}`] });
  try {
    const ctx = await browser.newContext({ viewport: null, hasTouch: true });
    // nothing leaves the machine: no stats hits, no fonts, no ads
    await ctx.route(u => !u.href.startsWith(origin), r => r.abort());
    await ctx.addInitScript(save => { localStorage.setItem("orbitRush.save.v1", JSON.stringify(save)); }, testSave(clip));
    await ctx.addInitScript({ path: path.join(here, "bot.js") });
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
    await page.waitForFunction(() => typeof Game !== "undefined" && Game.state === "menu");
    await page.waitForTimeout(400);
    const env = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
    if (env.w !== VIEW.width || env.h !== VIEW.height || Math.abs(env.dpr - VIEW.scale) > 0.01) throw new Error("viewport is not 390×693 @1080 px: " + JSON.stringify(env));

    // video: CDP screencast, every 2nd compositor frame (60 → 30 fps), timestamps in epoch s
    const cdp = await ctx.newCDPSession(page);
    const frames = [];
    let writing = Promise.resolve();
    cdp.on("Page.screencastFrame", f => {
      const n = frames.length, file = String(n).padStart(5, "0") + ".jpg";
      frames.push({ file, ts: f.metadata.timestamp * 1000 });
      writing = writing.then(() => fs.promises.writeFile(path.join(outDir, "frames", file), Buffer.from(f.data, "base64")));
      cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 2 });

    // the player taps PLAY (a real touch: that is the gesture that starts the game's audio)
    const b = await page.locator("#btn-play").boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForFunction(() => Game.state === "playing" && Audio2.ctx);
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
    await page.evaluate(([intents]) => window.__clipBot(intents, { firstTapDelayMs: 300, restartDelayMs: 600, holdMs: 3200 }), [moment.intents]);

    // wait until the take has its moment
    const t0 = Date.now();
    let state, ok = false, reason = "timeout";
    while (Date.now() - t0 < timeoutMs) {
      await page.waitForTimeout(250);
      state = await page.evaluate(() => ({ events: window.__bot.events, now: performance.now() }));
      const s = summarize(state.events, state.now);
      if (moment.fail && moment.fail(s)) { reason = "moment failed: " + JSON.stringify(s.deaths); break; }
      if (moment.done(s)) { ok = true; reason = "ok"; break; }
    }
    await cdp.send("Page.stopScreencast");
    await page.waitForTimeout(300);
    const dump = await page.evaluate(() => ({
      frames: window.__bot.frames, events: window.__bot.events, timeOrigin: performance.timeOrigin,
    }));
    await writing;
    fs.closeSync(audio);
    // map the game's clocks to epoch ms: page perf → +timeOrigin; audio ctx → via the
    // (perf, ctx.currentTime) pairs the bot logged each frame (median offset)
    const offs = dump.frames.filter(f => f.ac !== null).map(f => f.t - f.ac * 1000).sort((a, b) => a - b);
    const acOffsetPerf = offs[Math.floor(offs.length / 2)];
    const toEpoch = t => dump.timeOrigin + t;
    const logOut = {
      clip, ok, reason, errors,
      frames: dump.frames.map(f => ({ ...f, t: toEpoch(f.t) })),
      events: dump.events.map(e => ({ ...e, t: toEpoch(e.t) })),
    };
    fs.writeFileSync(path.join(outDir, "log.json"), JSON.stringify(logOut));
    if (!ok) fs.writeFileSync(path.join(outDir, "..", `failed-${path.basename(outDir)}-${Date.now()}.json`), JSON.stringify({ reason, events: logOut.events }));
    fs.writeFileSync(path.join(outDir, "frames.json"), JSON.stringify(frames));
    // audio sample k of chunk c plays at ctx frame f0+k → epoch
    audioMeta.epochOfCtxFrame0 = toEpoch(acOffsetPerf);  // epoch ms of ctx time 0
    fs.writeFileSync(path.join(outDir, "audio.json"), JSON.stringify(audioMeta));
    log(`take ${clip.nn} ${clip.moment}: ${reason}, ${frames.length} frames, ${(audioFrames / (audioMeta.sr || 1)).toFixed(1)} s audio`);
    return { ok, reason, errors };
  } finally {
    await browser.close();
  }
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
    runCaptures: k => starts.length >= k ? events.slice(starts[k - 1]).filter(e => e.type === "capture").length : 0,
    sinceStart: k => starts.length >= k ? now - events[starts[k - 1]].t : -1,
    since: what => {
      const e = what === "combo8" ? c8 : what === "lastCapture" ? caps[caps.length - 1] : what === "firstMoving" ? caps.find(c => c.moving) : last(what);
      return e ? now - e.t : -1;
    },
  };
}
