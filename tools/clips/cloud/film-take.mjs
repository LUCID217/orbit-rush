// Film ONE scripted take of the live game, clean (no words, no card), with its finished sound and timings.
//   node film-take.mjs <www> <script.json> <out dir> [--width 1080]
// Out: <name>.layers/clean.mp4, sfx.wav (the game's own sound), mix.wav (finished: -14 LUFS, plays on under the card), layers.json,
// <name>_strip.jpg, result.json. The script's `clip` says where the film starts, how long it plays, the hook and the card.
// Every picture is compared with the approved rough (scripts/next/look/<name>.mp4, 54x96, made with: ffmpeg -i ROUGH -vf scale=54:96:flags=area
// -c:v libx264 -pix_fmt yuv444p -crf 14). A film with wrongly drawn pictures, or with no rough to compare, fails; the film is kept to look at.
// Exit 0 ok, 1 failed (also when the run differs from the script in any event), 42 not on the NVIDIA card. One go, no retry.
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import crypto from "node:crypto"; import { execFileSync, spawnSync } from "node:child_process";
import { bootPage, startScripted, freshSave } from "../find-script.mjs"; import { serve } from "../planets/serve.mjs"; import { launchOpts, gpuReport, notNvidia } from "../record.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"), [www, sf, outRoot] = process.argv.slice(2), at = process.argv.indexOf("--width"), WIDTH = at > 0 ? +process.argv[at + 1] : 1080, HEIGHT = WIDTH * 16 / 9;
const j = JSON.parse(fs.readFileSync(sf)), C = j.clip, name = path.basename(sf, ".json"), out = path.resolve(outRoot), lay = path.join(out, `${name}.layers`), fr = path.join(out, "frames"), from = C.startFrame, play = C.playFrames, card = C.cardFrames, to = from + play - 1;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(fr, { recursive: true }); fs.mkdirSync(lay);
const T0 = Date.now(), sec = t => +((Date.now() - t) / 1000).toFixed(1), res = { id: name, ok: false, size: `${WIDTH}x${HEIGHT}`, pictures: play, seconds: {} }, log = m => console.log(`${new Date().toISOString().slice(11, 19)} ${name} ${m}`), ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: ["ignore", "pipe", "pipe"] });
let code = 1, b, srv;
try {
  srv = await serve(path.resolve(www)); b = await chromium.launch(launchOpts(["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${WIDTH / 390}`, "--window-size=390,693"]));
  const g = await gpuReport(b), stop = notNvidia(g); res.renderer = g.renderer; if (stop) throw Object.assign(new Error("NOT ON THE NVIDIA CARD: " + stop), { code: "NO_NVIDIA" });
  const { ctx, page, errors } = await bootPage(b, `http://127.0.0.1:${srv.address().port}/index.html?lang=en`, freshSave(j.save));
  const late = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`${what} did not return in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };
  let k = 0; const step = () => late(page.evaluate(() => window.__clock.step()), 30000, `step ${k}`); await startScripted(page, j.seed, step);
  const WK = fs.readFileSync(new URL("../record.mjs", import.meta.url), "utf8").match(/const WORKLET = `([\s\S]*?)`;/)[1], pcm = []; await page.exposeFunction("__pcm", (f0, s) => pcm.push({ f0, b: Buffer.from(s, "base64") }));
  const sr = await page.evaluate(async code => { const ac = Audio2.ctx; await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "application/javascript" })));
    const n = new AudioWorkletNode(ac, "clip-tap", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" }), z = ac.createGain(); z.gain.value = 0; n.connect(z); z.connect(ac.destination); Audio2.master.connect(n);
    n.port.onmessage = e => { const { f0, L, R } = e.data, o = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; } const u = new Uint8Array(o.buffer); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); window.__pcm(f0, btoa(s)); }; return ac.sampleRate; }, WK);
  await page.evaluate(c => window.__clipScript(c), { mode: "play", taps: j.taps });
  const cdp = await ctx.newCDPSession(page), hash = []; let t00 = 0, t1 = Date.now(), w = Promise.resolve(), t2;
  // a rehearsal size can come out a pixel wide and is trimmed; the real size must be exact or nothing is filmed
  for (k = 1; k <= to; k++) { await step(); if (k < from) continue; if (k === from) { t00 = await page.evaluate(() => (performance.now() - __clock.audio().t0) / 1000); res.seconds.runup = sec(t1); t2 = Date.now(); }
    const s = await late(cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true }), 30000, `picture ${k - from}`), q = Buffer.from(s.data, "base64"), pw = q.readUInt32BE(16), ph = q.readUInt32BE(20); if (k === from && (WIDTH === 1080 ? pw !== WIDTH || ph !== HEIGHT : pw < WIDTH || ph < HEIGHT)) throw new Error(`pictures are ${pw}x${ph}, wanted ${WIDTH}x${HEIGHT}`); hash.push(crypto.createHash("sha1").update(q).digest("hex")); const f = path.join(fr, `${String(k - from).padStart(5, "0")}.png`); w = w.then(() => fs.promises.writeFile(f, q)); }
  await w; res.seconds.film = sec(t2); res.msPerPicture = Math.round((Date.now() - t2) / play);
  for (; k <= to + card + 20; k++) await step();                      // sound only: the music plays on under the card
  await page.waitForTimeout(300); const ev = await page.evaluate(() => window.__script.events), end = Math.min(to, j.endFrame), cut = e => e.filter(x => x.type !== "toast" && x.f <= end).map(x => JSON.stringify(x)), got = cut(ev), want = cut(j.expect), bad = want.length === got.length ? got.findIndex((x, i) => x !== want[i]) : Math.min(got.length, want.length);
  res.events = got.length; res.pageErrors = errors; if (bad >= 0) throw new Error(`RUN DIFFERS FROM THE SCRIPT at event ${bad}: got ${got[bad]}, script has ${want[bad]}`); if (errors.length) throw new Error("page error: " + errors[0]);
  let run = 0, most = 0; res.repeats = 0; hash.forEach((h, i) => { if (i && h === hash[i - 1]) { res.repeats++; most = Math.max(most, ++run); } else run = 0; }); if (most > 2) throw new Error(`picture stood still for ${most + 1} pictures`);
  const t3 = Date.now(), N = Math.round((play + card) / 60 * sr), pc = new Float32Array(N * 2), s0 = Math.round(t00 * sr); let heard = 0;
  for (const c of pcm) { const a = new Float32Array(c.b.buffer.slice(c.b.byteOffset, c.b.byteOffset + c.b.length)); for (let i = 0; i < a.length / 2; i++) { const p = c.f0 + i - s0; if (p >= 0 && p < N) { pc[p * 2] = a[i * 2]; pc[p * 2 + 1] = a[i * 2 + 1]; heard++; } } }
  if (heard < N) throw new Error(`sound has a hole: ${heard} of ${N} samples`); fs.writeFileSync(path.join(out, "s.f32"), Buffer.from(pc.buffer));
  ff("-f", "f32le", "-ar", String(sr), "-ac", "2", "-i", path.join(out, "s.f32"), "-ar", "48000", path.join(lay, "sfx.wav"));
  const loud = f => +[...spawnSync("ffmpeg", ["-i", f, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary").pop().matchAll(/I:\s+(-[\d.]+)/g)][0][1], S = (play + card) / 60; let gain = -14 - loud(path.join(lay, "sfx.wav")); const mix = path.join(lay, "mix.wav");
  for (let i = 0; i < 3; i++) { ff("-i", path.join(lay, "sfx.wav"), "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.87:attack=4:release=80:level=false,afade=t=out:st=${(S - .5).toFixed(3)}:d=0.5`, "-ar", "48000", mix); res.lufs = loud(mix); if (Math.abs(-14 - res.lufs) < .3) break; gain += -14 - res.lufs; }
  const clean = path.join(lay, "clean.mp4"); ff("-framerate", "60", "-i", path.join(fr, "%05d.png"), "-vf", `crop=${WIDTH}:${HEIGHT}:0:0,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p`, "-c:v", "libx264", "-preset", "medium", "-crf", "10", "-profile:v", "high", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", clean);
  const n = execFileSync("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v", "-show_entries", "stream=width,height,r_frame_rate,nb_read_packets", "-of", "csv=p=0", clean], { encoding: "utf8" }).trim(); if (n !== `${WIDTH},${HEIGHT},60/1,${play}`) throw new Error(`film is ${n}, wanted ${WIDTH},${HEIGHT},60/1,${play}`);
  fs.writeFileSync(path.join(lay, "layers.json"), JSON.stringify({ hook_line: { text: C.hook.text, frames: C.hook.frames, y: C.hook.y }, card: { frames: [play, play + card] }, big_finish: C.bigFinish }, null, 1));
  ff(...[0, .25, .5, .9, 1.4, 2.2, 3, 4, 5.1, 5.9].flatMap(s => ["-ss", String(s), "-i", clean]), "-filter_complex", [...Array(10).keys()].map(i => `[${i}]scale=216:384[a${i}];`).join("") + [...Array(10).keys()].map(i => `[a${i}]`).join("") + "hstack=inputs=10", "-frames:v", "1", "-update", "1", path.join(out, `${name}_strip.jpg`));
  const look = path.join(path.dirname(sf), "look", `${name}.mp4`), soft = process.env.CLIP_GPU === "software";
  if (fs.existsSync(look)) { const q = spawnSync("python3", ["-I", fileURLToPath(new URL("same-as-rough.py", import.meta.url)), clean, look, path.join(lay, "look.json")], { encoding: "utf8" }); res.look = (q.stdout || q.stderr || String(q.error)).trim(); if (q.status !== 0) throw new Error(res.look); }
  else if (soft) res.look = "rehearsal, no rough yet"; else throw new Error(`NO APPROVED ROUGH TO COMPARE WITH (${look})`);
  res.seconds.pack = sec(t3); res.ok = true; code = 0;
} catch (e) { res.reason = String(e.message || e); if (e.code === "NO_NVIDIA") code = 42; }
if (b) await b.close().catch(() => {}); if (srv) srv.close(); if (!process.env.FILM_KEEP_FRAMES) fs.rmSync(fr, { recursive: true, force: true }); fs.rmSync(path.join(out, "s.f32"), { force: true });
res.seconds.total = sec(T0); fs.writeFileSync(path.join(out, "result.json"), JSON.stringify(res, null, 1)); log(`${res.ok ? "OK" : "FAILED " + res.reason} ${res.seconds.total} s, ${res.msPerPicture} ms a picture, ${res.events} events as scripted, ${res.repeats} repeats, ${res.lufs} LUFS, ${res.look}, ${res.renderer}`); process.exit(code);
