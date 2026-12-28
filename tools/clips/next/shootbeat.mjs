// Films a frozen run (mkbeat.mjs) for an edit: pictures one by one, the run's sound as two stems, and, if the clip asks, one flight in true slow motion.
//   node shootbeat.mjs <www> <script.json> <out dir> [--width 540] [--closer 2.4] [--only main,slow] [--every 1]
// <out>/main/NNNNN.jpg    script frames startFrame..lastFrame          <out>/all.f32, music.f32  48 kHz stereo floats from the same moment
// <out>/slow/NNNNN.jpg    the flight tapFrame -> landFrame, drawn `closer` times larger, eased from full speed almost to a stop at the catch (slowPictures of them),
//                         then landing frames landFrame..landFrame+hold at the same size, for the pull back;  slow.json = where ball, planet and flight line are in each
// The game's rules are untouched: the slow pass only asks for more pictures between two frames, and draws the ball where the flight really is between two rule steps.
// Refuses if any event differs from the script. Same command at --width 1080 on a graphics card gives the full HD parts (needs CLIP_GPU, see cloud/film-hour.sh).
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { bootPage, startScripted, freshSave } from "../find-script.mjs"; import { serve } from "../planets/serve.mjs"; import { launchOpts, gpuReport, notNvidia } from "../record.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"), [www, sf, out] = process.argv.slice(2), opt = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const W = +opt("width", 540), CL = +opt("closer", 2.4), only = opt("only", "main,slow,open").split(","), every = +opt("every", 1), j = JSON.parse(fs.readFileSync(sf)), C = j.clip, srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
fs.mkdirSync(out, { recursive: true }); const CALM = path.join(out, "calm.js"); fs.writeFileSync(CALM, "{let a=12345;Math.random=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}");   // sparks and shake the same in every pass (the game's rules have their own dice)
async function open(width, taps) {
  const b = await chromium.launch(launchOpts(["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${width / 390}`, "--window-size=390,693"])), stop = notNvidia(await gpuReport(b)); if (stop) throw new Error(stop);
  const { ctx, page, errors } = await bootPage(b, url, freshSave(j.save), [CALM]), step = () => page.evaluate(() => window.__clock.step()); await startScripted(page, j.seed, step); const cdp = await ctx.newCDPSession(page);
  if (C.fitWords) await page.evaluate(m => { const o = Cele.word; Cele.word = function (ctx, e, x, y, scale, alpha, fx) { const sp = this.sprite(e.txt, e.st), peak = Math.max(1.08, CONFIG.CELE_OVERSHOOT + Math.max(0, CELE_TIER_KEYS.indexOf(e.st) - 2) * CONFIG.CELE_OVERSHOOT_STEP);
    return o.call(this, ctx, e, x, y, sp ? scale * Math.min(1, m * Game.vw / (Math.min(sp.w, Game.vw * CONFIG.CELE_FIT_W) * peak)) : scale, alpha, fx); }; }, C.fitWords);   // FILMING PAGE ONLY: a word that would run off the screen at its biggest is drawn a little smaller
  return { b, page, errors, step, play: () => page.evaluate(c => window.__clipScript(c), { mode: "play", taps }), shot: async f => fs.writeFileSync(f, Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 97, optimizeForSpeed: true })).data, "base64")) };
}
const dir = d => { d = path.join(out, d); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d); return i => path.join(d, String(i).padStart(5, "0") + ".jpg"); };
if (only.includes("main")) {
  const T = Date.now(), f = dir("main"), P = await open(W, j.taps), WK = fs.readFileSync(new URL("../record.mjs", import.meta.url), "utf8").match(/const WORKLET = `([\s\S]*?)`;/)[1], pcm = { all: [], music: [] };
  await P.page.exposeFunction("__pcm2", (w, f0, s) => pcm[w].push({ f0, b: Buffer.from(s, "base64") }));
  await P.page.evaluate(async code => { const ac = Audio2.ctx; await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "application/javascript" }))); const z = ac.createGain(); z.gain.value = 0; z.connect(ac.destination);
    for (const [w, src] of [["all", Audio2.master], ["music", Music.bus]]) { const n = new AudioWorkletNode(ac, "clip-tap", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" }); src.connect(n); n.connect(z);
      n.port.onmessage = e => { const { f0, L, R } = e.data, o = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; } const u = new Uint8Array(o.buffer); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); window.__pcm2(w, f0, btoa(s)); }; } }, WK);
  await P.play(); let t0 = 0; for (let k = 1; k <= C.lastFrame; k++) { await P.step(); if (k === C.startFrame) t0 = await P.page.evaluate(() => (performance.now() - __clock.audio().t0) / 1000); if (k >= C.startFrame && (k - C.startFrame) % every === 0) await P.shot(f(k - C.startFrame)); }
  const tail = C.tailFrames || 0; for (let k = 0; k < tail + 20; k++) await P.step(); await P.page.waitForTimeout(400);
  const ev = await P.page.evaluate(() => window.__script.events), end = Math.min(C.lastFrame, j.endFrame), cut = e => JSON.stringify(e.filter(x => x.f <= end && x.type !== "toast")); if (cut(ev) !== cut(j.expect)) throw new Error("RUN DIFFERS FROM THE SCRIPT"); if (P.errors.length) throw new Error(P.errors[0]);
  const N = Math.round((C.lastFrame - C.startFrame + 1 + tail) * 800), s0 = Math.round(t0 * 48000); for (const w of ["all", "music"]) { const o = new Float32Array(N * 2); let heard = 0; for (const c of pcm[w]) { const a = new Float32Array(c.b.buffer.slice(c.b.byteOffset, c.b.byteOffset + c.b.length)); for (let i = 0; i < a.length / 2; i++) { const p = c.f0 + i - s0; if (p >= 0 && p < N) { o[p * 2] = a[i * 2]; o[p * 2 + 1] = a[i * 2 + 1]; heard++; } } } if (heard < N) throw new Error(`${w}: sound has a hole, ${heard} of ${N}`); fs.writeFileSync(path.join(out, w + ".f32"), Buffer.from(o.buffer)); }
  await P.b.close(); console.log("main", C.lastFrame - C.startFrame + 1, "pictures, events as scripted", ((Date.now() - T) / 1000).toFixed(0) + " s");
}
if (only.includes("slow") && C.tapFrame) {
  const T = Date.now(), taps = j.taps.filter(t => t <= C.tapFrame), rings = P => P.page.evaluate(() => Game.rings), to = async (P, k) => { for (let i = 0; i < k; i++) await P.step(); };
  let P = await open(200, taps); await P.play(); await to(P, C.tapFrame); let n0 = await rings(P), m = 0; await P.page.evaluate(() => { Look.capped = () => false; window.__sub = 20; }); while (await rings(P) === n0) { await P.step(); m++; } await P.b.close();
  const full = (m - .5) / 20, n = C.slowPictures, v = u => C.crawl + (1 - C.crawl) * Math.pow(1 - Math.min(1, u / C.brakeAt), 2), acc = [0]; for (let i = 1; i <= n; i++) acc.push(acc[i - 1] + v((i - .5) / n)); const at = i => acc[i] / acc[n] * full;   // flight time (in frames) of picture i; top speed = acc-scaled
  const f = dir("slow"), log = []; P = await open(Math.round(W * CL), taps); await P.play(); await to(P, C.tapFrame);
  await P.page.evaluate(() => { Look.capped = () => false; const o = Game.render; Game.render = function () { const d = this.dot; if (d.mode !== "fly" || !window.__sub) return o.apply(this, arguments); const x = d.x, y = d.y; d.x += d.vx * d.acc; d.y += d.vy * d.acc; try { o.apply(this, arguments);
      const c = this.camY, L = Look, k = this.scale, q = (x, y, up) => { L.pj(x, y - c); return [L.px * k, (L.py - (up ? CONFIG.VIEW_ORB_LIFT * L.ps * L.sinT : 0)) * k]; }, r = this.next, V = Math.hypot(d.vx, d.vy), ux = d.vx / V, uy = d.vy / V, s = (r.x - d.x) * ux + (r.y - d.y) * uy, nx = d.x + ux * s, ny = d.y + uy * s, D = Math.hypot(nx - r.x, ny - r.y);
      window.__see = { ball: q(d.x, d.y, 1), near: q(nx, ny, 1), edge: q(r.x + (nx - r.x) / D * r.r, r.y + (ny - r.y) / D * r.r, 1), planet: q(r.x, r.y), past: q(nx + ux * 150, ny + uy * 150, 1), gap: r.r - D, r: r.r }; } finally { d.x = x; d.y = y; } }; });
  let i = 1; for (; i <= n; i++) { await P.page.evaluate(s => { window.__sub = s; }, 1 / (at(i) - at(i - 1))); await P.step(); if (await rings(P) !== n0) break; log.push({ t: at(i), ...(await P.page.evaluate(() => window.__see)) }); await P.shot(f(i - 1)); }
  const drawn = i - 1; if (drawn < n - 2) throw new Error(`caught at slow picture ${drawn} of ${n}`); await P.b.close();
  // the landing itself, same size, from an ordinary pass so that it joins the main pictures exactly
  P = await open(Math.round(W * CL), j.taps); await P.play(); await to(P, C.landFrame - 1); const g = dir("close"); for (let k = 0; k < C.closePictures; k++) { await P.step(); await P.shot(g(k)); } await P.b.close();
  fs.writeFileSync(path.join(out, "slow.json"), JSON.stringify({ flight: full, drawn, log })); console.log("slow", drawn, "pictures over a flight of", full.toFixed(2), "frames, gap", log[log.length - 1].gap.toFixed(2), ((Date.now() - T) / 1000).toFixed(0) + " s");
}
if (only.includes("open") && C.openPictures) {      // the first pictures again, `closer` times larger, for a close opening that eases out
  const P = await open(Math.round(W * CL), j.taps); await P.play(); const f = dir("open"); for (let k = 1; k < C.startFrame; k++) await P.step(); for (let k = 0; k < C.openPictures; k++) { await P.step(); await P.shot(f(k)); } await P.b.close(); console.log("open", C.openPictures, "pictures");
}
srv.close();
