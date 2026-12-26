// Rough preview or stills of a script from the real game, software drawing, small. Refuses to pass if the events differ from the script.
// node shoot.mjs <www> <script.json> <outdir> <from> <to> <scale> [planet:shooter:world] [every]
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
import { bootPage, startScripted, freshSave } from "../find-script.mjs"; import { serve } from "../planets/serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"); const [www, sf, out, from, to, scale, look, every = "1"] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(sf)), save = freshSave(j.save); if (look && look !== "-") { const [planet, skin, world] = look.split(":"); save.looks = { ...save.looks, planet, skin, world }; }
fs.mkdirSync(out + "/frames", { recursive: true }); const srv = await serve(www), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`, t0 = Date.now();
const b = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required", `--force-device-scale-factor=${scale}`, "--window-size=390,693"] });
const { ctx, page, errors } = await bootPage(b, url, save), step = () => page.evaluate(() => window.__clock.step());
await startScripted(page, j.seed, step);
const WK = fs.readFileSync(new URL("../record.mjs", import.meta.url), "utf8").match(/const WORKLET = `([\s\S]*?)`;/)[1], pcm = [];
await page.exposeFunction("__pcm", (f0, s) => pcm.push({ f0, b: Buffer.from(s, "base64") }));
const sr = await page.evaluate(async code => { const ac = Audio2.ctx; await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "application/javascript" })));
  const n = new AudioWorkletNode(ac, "clip-tap", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" }), k = ac.createGain(); k.gain.value = 0; n.connect(k); k.connect(ac.destination); Audio2.master.connect(n);
  n.port.onmessage = e => { const { f0, L, R } = e.data, o = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; } const u = new Uint8Array(o.buffer); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); window.__pcm(f0, btoa(s)); }; return ac.sampleRate; }, WK);
await page.evaluate(c => window.__clipScript(c), { mode: "play", taps: j.taps }); let t00 = 0;
for (let k = 1; k <= +to; k++) { await step(); if (k === +from) t00 = await page.evaluate(() => (performance.now() - __clock.audio().t0) / 1000); if (k >= +from && (k - from) % +every === 0) await page.screenshot({ path: `${out}/frames/${String(k - from).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 }); }
const ev = await page.evaluate(() => window.__script.events), end = Math.min(+to, j.endFrame), f = e => JSON.stringify(e.filter(x => x.f <= end)), ok = f(ev) === f(j.expect);
await page.waitForTimeout(300); const N = Math.round((to - from + 1) / 60 * sr), pcmOut = new Float32Array(N * 2), s0 = Math.round(t00 * sr);
for (const c of pcm) { const a = new Float32Array(c.b.buffer, c.b.byteOffset, c.b.length / 4); for (let i = 0; i < a.length / 2; i++) { const p = c.f0 + i - s0; if (p >= 0 && p < N) { pcmOut[p * 2] = a[i * 2]; pcmOut[p * 2 + 1] = a[i * 2 + 1]; } } }
fs.writeFileSync(out + "/audio.f32", Buffer.from(pcmOut.buffer)); console.log(path.basename(sf), look || "", "events", ok ? "MATCH" : "DIFFER", "errors", errors.length, "sr", sr, "audio chunks", pcm.length, ((Date.now() - t0) / 1000).toFixed(0) + "s");
await b.close(); srv.close(); process.exit(ok ? 0 : 1);
