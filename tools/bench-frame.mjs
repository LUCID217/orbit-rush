#!/usr/bin/env node
// What one frame of play costs, for comparing two builds on this machine (NOT a phone): the same run (seed 7, the
// same stepped clock) is drawn once per step; "layers" = how many full screens of pixels the canvas calls cover per
// frame (screen independent), "ms" = drawing time with the canvases flushed (software drawing here).
// Usage: node tools/bench-frame.mjs [WWW_DIR ...]   (default: this repo's www)
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), dirs = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)("playwright"), browser = await chromium.launch();
let port = 8740;
for (const www of dirs.length ? dirs : [path.join(root, "www")]) {
  const srv = spawn("python3", ["-m", "http.server", String(++port), "--bind", "127.0.0.1"], { cwd: www, stdio: "ignore" });
  await new Promise(r => setTimeout(r, 800));
  for (const tier of [0, 3]) {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
    await page.addInitScript(() => {
      localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 2, level: 60, best: 400, muted: true, musicOn: false, lang: "en", saveCount: 1, looks: { skin: "pearl_moonlight", planet: "obsidian_gold", world: "violet_magenta_gold", have: [], peak: 60 } }));
      window.__cb = []; const raf = requestAnimationFrame.bind(window), now = performance.now.bind(performance); window.__now = now;
      window.requestAnimationFrame = f => window.__m ? (window.__cb.push(f), 1) : raf(f); performance.now = () => window.__m ? window.__t : now();
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForTimeout(1500);
    const r = await page.evaluate(async tier => {
      await Look.applyLooks(); CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; CONFIG.LOOK_STEP_UP_WINDOWS = 1e9; Look.setTier(Math.min(tier, CONFIG.LOOK_TIERS.length - 1));
      window.__t = 1e5; window.__m = true; await new Promise(r => setTimeout(r, 50));
      UI.showScreen(null); Game.runSeed = 7; Game.startRun();
      const P = CanvasRenderingContext2D.prototype; let px = 0;
      const area = (c, w, h) => { const m = c.getTransform(), W = c.canvas.width, H = c.canvas.height; return c.canvas.isConnected ? Math.min(Math.abs(w * m.a) + Math.abs(w * m.b), W) * Math.min(Math.abs(h * m.d) + Math.abs(h * m.c), H) : 0; };
      const di = P.drawImage; P.drawImage = function (i, ...a) { px += a.length >= 8 ? area(this, a[6], a[7]) : a.length >= 4 ? area(this, a[2], a[3]) : 0; return di.call(this, i, ...a); };
      const fr = P.fillRect; P.fillRect = function (x, y, w, h) { px += area(this, w, h); return fr.call(this, x, y, w, h); };
      const cv = ["board", "lamps", "game"].map(i => document.getElementById(i)).filter(Boolean).map(c => c.getContext("2d")), full = Game.canvas.width * Game.canvas.height, ms = [], layers = [];
      const render = Game.render; Game.render = function () { const t = window.__now(); px = 0; render.apply(this, arguments); for (const c of cv) c.getImageData(0, 0, 1, 1); ms.push(window.__now() - t); layers.push(px / full); };
      for (let k = 0; k < 900 && Game.state === "playing"; k++) {
        window.__t += 1000 / 60; const c = window.__cb; window.__cb = []; for (const f of c) f(window.__t);
        if (Game.dot.mode === "orbit" && (Game.rushing || Game.predictRelease() === "perfect")) Game.onTap();
        await 0;
      }
      const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)].toFixed(1);
      return `tier ${Look.tier}: ms median ${q(ms, .5)}, p95 ${q(ms, .95)} · full screens drawn median ${q(layers, .5)}, p95 ${q(layers, .95)}, worst ${q(layers, .9999)} · ${ms.length} frames, ${Game.rings} rings` + (Look.boardDraws ? `, sky redrawn ${Look.boardDraws}×` : "");
    }, tier);
    console.log(www, "\n  ", r); await page.context().close();
  }
  srv.kill();
}
await browser.close();
