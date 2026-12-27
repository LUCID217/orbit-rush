// Portal package (itch.io / CrazyGames Basic Launch): tools/build-portal.mjs makes an upload-ready zip.
// Checks: index.html at the zip root, relative paths only, ads off, the game boots, and in real Chromium
// (skipped when Playwright isn't installed) the unzipped game runs as on a portal: from a sub-folder of one site,
// inside another site's frame, at phone size. It plays a run, loses, plays again, every planet, shooter and world
// loads, no way to buy or leave is on screen, and it asks nothing of any other site, misses no file, logs no errors.
// Usage: node tools/test-portal.mjs [--shots <folder>]
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { build } from "./build-portal.mjs";
import { boot } from "./boot-game.mjs";

const shots = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL: " + msg); fails++; } return cond; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "or-portal-"));
const r = build(tmp);

// The zip: index.html first and at the root, nothing in a sub-folder named after the game.
const z = fs.readFileSync(r.zipFile);
ok(z.readUInt32LE(0) === 0x04034b50, "the zip does not start with a zip header");
ok(r.files[0] === "index.html" && r.files.every(f => !f.startsWith("/") && !f.includes("..")), "zip entries: " + r.files.join(", "));
ok(r.files.length <= 1000 && r.totalBytes < 50 * 1024 * 1024, "over the portal limits");
const html = fs.readFileSync(path.join(r.folder, "index.html"), "utf8");
ok(!/\b(?:src|href)="\//.test(html), "an absolute path is left in index.html");
ok(!html.includes("manifest.webmanifest"), "the manifest link is still there");
for (const f of r.files) ok(fs.existsSync(path.join(r.folder, f)), "missing " + f);
for (const m of html.matchAll(/\bhref="(icons\/[^"]+)"/g)) ok(r.files.includes(m[1]), "page links " + m[1] + " but it is not in the zip");

const www = new URL("../www/", import.meta.url);
const art = d => fs.readdirSync(new URL(d, www), { withFileTypes: true }).flatMap(e => e.isDirectory() ? art(`${d}/${e.name}`) : [`${d}/${e.name}`]);
for (const f of art("assets")) if (!f.endsWith(".json")) ok(r.files.includes(f), "game art not in the zip: " + f);
ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(html), "a web address is left in index.html");

// The game boots from the portal copy with every ad switch off.
const g = boot(new Map(), { file: path.join(r.folder, "index.html") });
ok(!g.error, "portal index.html did not boot: " + (g.error && g.error.message));
if (!g.error) ok(g.CONFIG.ADS_ENABLED === false && g.CONFIG.WEB_ADS_ENABLED === false && g.CONFIG.CREW_ENABLED === false && g.CONFIG.WEB_ADS_SCRIPT_URL === "",
  "ad / invite switches not off: " + JSON.stringify({ a: g.CONFIG.ADS_ENABLED, w: g.CONFIG.WEB_ADS_ENABLED, c: g.CONFIG.CREW_ENABLED }));

// The source page is untouched (the portal build only reads it).
ok(/\bADS_ENABLED: true,/.test(fs.readFileSync(new URL("../www/index.html", import.meta.url), "utf8")), "www/index.html was changed");

let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { chromium = null; }
if (!chromium) console.log("portal browser test skipped: Playwright not installed");
else {
  let browser;
  try { browser = await chromium.launch(); }
  catch (e) { ok(false, "Playwright is installed but Chromium didn't start: " + e.message.split("\n")[0]); }
  if (browser) {
    const TYPES = { ".html": "text/html", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
    const missing = [];
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split("?")[0]);
      if (url === "/portal") { res.setHeader("content-type", "text/html"); return res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe src="http://localhost:${server.address().port}/html/123/index.html" style="border:0;width:100vw;height:100vh;display:block" allow="autoplay; fullscreen"></iframe>`); }
      const f = url.startsWith("/html/123/") ? url.slice(10) : null;
      if (!f || !r.files.includes(f)) { if (url !== "/favicon.ico") missing.push(url); res.statusCode = 404; return res.end(); }
      res.setHeader("content-type", TYPES[path.extname(f)]); res.end(req.method === "HEAD" ? undefined : fs.readFileSync(path.join(r.folder, f)));
    });
    await new Promise(done => server.listen(0, done));
    const port = server.address().port, mine = new RegExp(`^http://(127\\.0\\.0\\.1|localhost):${port}/`);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const outside = [], errors = [];
    page.on("request", q => { if (!/^(data|blob):/.test(q.url()) && !mine.test(q.url())) outside.push(q.url()); });
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/portal`);   // the frame is on "localhost": another site, as on the portals
    const game = page.frames()[1];
    const shot = async name => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + ".png") }); } };
    const visible = () => game.evaluate(() => [...document.querySelectorAll("button,a")].filter(e => e.offsetParent && e.getClientRects().length).map(e => e.id || e.textContent.trim()));
    const banned = ["btn-unlocks", "btn-privacy", "btn-continue", "btn-doublexp", "crew-pv", "crew-go"];
    const noDeadEnds = async where => { const v = await visible(); ok(!v.some(id => banned.includes(id)), `${where}: a buy, ad or outside button is on screen: ` + v.join(", ")); };
    await game.waitForFunction(() => Game.state === "menu" && RewardClock.now() !== null, null, { timeout: 20000 })
      .catch(() => ok(false, "no home screen with a daily date (gift, streak and Daily would never open)"));
    ok(await game.evaluate(() => innerWidth) === 390, "the frame is not laid out at phone width");
    await page.waitForTimeout(1200);
    await noDeadEnds("home"); await shot("1-home");

    // Two runs: land 5 rings by tapping when the traffic light allows it, then let go at the wrong moment and lose.
    const landed = () => game.evaluate(n => new Promise(done => {
      const cv = document.getElementById("game"), t0 = performance.now();
      const tap = () => cv.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: 190, clientY: 600 }));
      (function step() {
        if (Game.state !== "playing" || performance.now() - t0 > 60000) return done({ rings: Game.rings, state: Game.state });
        if (Game.dot.mode === "orbit") {
          if (Game.rings >= n) return done({ rings: Game.rings, state: Game.state });
          if (Game.predictRelease() !== "miss") tap();
        }
        requestAnimationFrame(step);
      })();
    }), 5);
    const lose = () => game.evaluate(() => new Promise(done => {
      const cv = document.getElementById("game"), t0 = performance.now();
      (function step() {
        if (Game.state === "over" || performance.now() - t0 > 60000) return done(Game.state);
        // a gold RUSH shot can't miss: spend it, then let go at the wrong moment
        if (Game.state === "playing" && Game.dot.mode === "orbit" && (Game.rushing || Game.predictRelease() === "miss"))
          cv.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: 190, clientY: 600 }));
        requestAnimationFrame(step);
      })();
    }));
    await game.click("#btn-play");
    for (const run of [1, 2]) {
      const a = await landed();
      ok(a.rings >= 5 && a.state === "playing", `run ${run}: expected 5 landings, got ${JSON.stringify(a)}`);
      await shot(`${run === 1 ? 2 : 5}-run${run}`);
      const end = await lose();
      ok(end === "over", `run ${run}: losing did not reach game over (${end})`);
      await page.waitForTimeout(2500);
      await noDeadEnds("game over " + run); await shot(`${run === 1 ? 4 : 6}-over${run}`);
      if (run === 1) { await game.click("#btn-retry"); await page.waitForTimeout(400); ok(await game.evaluate(() => Game.state === "playing"), "play again did not start a run"); }
    }
    const link = await game.evaluate(() => Daily.shareText({ day: Daily.today(), score: 9, combo: 2, tier: 1, perf: 1, rings: 3 }));
    ok(!/https?:|localhost/.test(link), "the share text still carries a link: " + link);

    // Looks: every planet, shooter and world picture opens from the package.
    await game.evaluate(() => { UI.home(); });
    await page.waitForTimeout(400);
    await game.click("#btn-looks"); await page.waitForTimeout(1200);
    await noDeadEnds("Looks"); await shot("7-looks");
    const pics = r.files.filter(f => f.startsWith("assets/") && !f.endsWith(".woff2"));
    const bad = await game.evaluate(async list => (await Promise.all(list.map(u => { const i = new Image(); i.src = u; return i.decode().then(() => null, () => u); }))).filter(Boolean), pics);
    ok(bad.length === 0, "pictures that don't open: " + bad.join(", "));
    ok(missing.length === 0, "files asked for but not in the zip: " + missing.join(", "));
    ok(outside.length === 0, "the portal build called other sites: " + outside.join(", "));
    ok(errors.length === 0, "console errors: " + errors.join(" | "));
    server.close();
    await browser.close();
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
if (fails) { console.log(`portal test: ${fails} failure(s)`); process.exit(1); }
console.log(`portal test: OK (${r.files.length} files, zip root index.html, relative paths, ads off, boots` + (chromium ? ", plays, loses and replays in a portal frame, all art opens, no outside requests, no console errors)" : ")"));
