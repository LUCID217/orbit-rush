// calm-hd pre-flight: which renderer Chromium gets with the GPU flags, and how many
// distinct frames per second the screencast delivers at 1080×1920 while the game plays.
//   CLIP_PROFILE=calm-hd node tools/clips/gpucheck.mjs <www dir>   → prints JSON, last line
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { launchOpts, gpuReport, captureFps, VIEW } from "./record.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const www = path.resolve(process.argv[2]);
const srv = http.createServer((q, r) => {
  const p = path.join(www, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!p.startsWith(www)) { r.writeHead(403); return r.end(); }
  fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" }); r.end(b); } });
});
await new Promise(res => srv.listen(0, "127.0.0.1", res));
const url = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch(launchOpts(["--autoplay-policy=no-user-gesture-required",
  `--force-device-scale-factor=${VIEW.scale}`, `--window-size=${VIEW.width},${VIEW.height}`]));
try {
  const gpu = await gpuReport(browser);
  const ctx = await browser.newContext({ viewport: null, hasTouch: true });
  await ctx.route(u => !u.href.startsWith(new URL(url).origin), r => r.abort());
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForFunction(() => typeof Game !== "undefined" && Game.state === "menu");
  const env = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", f => { frames.push({ ts: f.metadata.timestamp * 1000 }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  const fmt = process.env.CLIP_FRAME_FMT === "png" ? "png" : "jpeg";
  await cdp.send("Page.startScreencast", { format: fmt, ...(fmt === "jpeg" ? { quality: 100 } : {}), maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  const b = await page.locator("#btn-play").boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(6500);
  await cdp.send("Page.stopScreencast");
  const fps = captureFps(frames.slice(5));
  const { features, ...g } = gpu;
  console.log(JSON.stringify({ ...g, viewport: env, fps: { mean: fps.mean, median: fps.median, min: fps.min, perSecond: fps.perSecond } }));
} finally { await browser.close(); srv.close(); }
