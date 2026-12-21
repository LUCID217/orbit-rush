// Portal package (itch.io / CrazyGames Basic Launch): tools/build-portal.mjs makes an upload-ready zip.
// Checks: index.html at the zip root, relative paths only, ads off, the game boots, and in real Chromium
// (skipped when Playwright isn't installed) the unzipped game asks nothing of any other site and logs no errors.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { build } from "./build-portal.mjs";
import { boot } from "./boot-game.mjs";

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
    const page = await browser.newPage({ viewport: { width: 412, height: 732 } });
    const outside = [], errors = [];
    page.on("request", q => { if (!/^(file|data|blob):/.test(q.url())) outside.push(q.url()); });
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(r.folder, "index.html")).href);
    await page.waitForTimeout(800);
    await page.mouse.click(206, 500); await page.waitForTimeout(400);
    await page.mouse.click(206, 400); await page.waitForTimeout(1500);
    ok(outside.length === 0, "the portal build called other sites: " + outside.join(", "));
    ok(errors.length === 0, "console errors: " + errors.join(" | "));
    await browser.close();
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
if (fails) { console.log(`portal test: ${fails} failure(s)`); process.exit(1); }
console.log("portal test: OK (zip root index.html, relative paths, ads off, boots" + (chromium ? ", no outside requests, no console errors)" : ")"));
