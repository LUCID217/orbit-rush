#!/usr/bin/env node
// Brief 018: layout test in real Chromium (Playwright). No button or headline
// under the banner or off the screen on small 16:9 phones.
// At 360×640 and 320×568 (also 412×915 and 768×1024), with --banner-h:60px (as on Android) and
// "Privacy & ad options" shown, in all five languages:
//   · home: the logo and every visible button sit fully inside the screen
//     and above the banner line
//   · settings sheet (home lobby, 2026-12-20): its title and every button the same
//   · game over with all three reward buttons (CONTINUE ad, CONTINUE coins,
//     2× XP) and the longest headline: the same for the headline and every
//     visible button
// Playwright is optional (not in package.json): without it the test prints
// "layout test skipped: Playwright not installed" and exits 0.
// Usage: node tools/test-layout.mjs [--shots DIR]   (exit 1 on failure)
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("layout test skipped: Playwright not installed"); process.exit(0); }

const shotsAt = process.argv.indexOf("--shots");
const shotsDir = shotsAt > 0 ? path.resolve(process.argv[shotsAt + 1]) : null;
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const BANNER_H = 60;
const SIZES = [[360, 640], [320, 568], [412, 915], [768, 1024]];  // 16:9 small phones (the brief), 20:9, 4:3 tablet
const LANGS = ["en", "es", "pt-BR", "id", "fil"];
const url = pathToFileURL(path.join(root, "www/index.html")).href;

let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL: " + msg); fails++; } return cond; };

let browser;
try { browser = await chromium.launch(); }
catch (e) { console.log("FAIL: Playwright is installed but Chromium didn't start: " + e.message.split("\n")[0]); process.exit(1); }

// Runs in the page: puts the game on the given screen in the worst case
// (privacy button shown, all reward buttons, longest headline) and returns
// the boxes to check.
function setUp({ lang, screen, bannerH }) {
  /* global Lang, UI, Game, tr, $ */
  document.documentElement.style.setProperty("--banner-h", bannerH + "px");
  // pin the animations at rest so boxes are the same on every run
  const st = document.createElement("style");
  st.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}";
  document.head.appendChild(st);
  Lang.set(lang);
  if (screen === "home" || screen === "settings") {
    UI.home();
    $("btn-privacy").classList.remove("hidden");
    if (screen === "settings") UI.openSheet("sh-settings");
  } else {
    Game.startRun();
    Game.score = 0; Game.missMargin = 99; Game.missEarly = true;   // the longer, wide-miss line
    UI.gameOver();
    for (const id of ["btn-continue", "btn-coinrevive", "btn-doublexp", "btn-privacy"]) $(id).classList.remove("hidden");
    // the longest headline this language has, and the longer payout lines
    const heads = [tr("head_new_best"), tr("head_first"), tr("head_tied"), tr("head_zero"), tr("head_only", { n: 9999 }),
      tr("so_close"), tr("head_calm", { n: 9999 })];
    $("o-head").textContent = heads.reduce((a, b) => (b.length > a.length ? b : a));
    $("o-head").classList.remove("calm");
    Game.payouts = 2; Game.paidXP = 99999; Game.payoutXP = 9999; Game.payoutCoins = 999;
    UI.showPayout(true);
  }
  const el = $(screen === "home" ? "start" : screen === "settings" ? "sh-settings" : "over");
  const vis = e => e.offsetParent !== null && getComputedStyle(e).visibility !== "hidden";
  const box = (e, name) => { const r = e.getBoundingClientRect(); return { name, top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
  const items = [];
  const head = screen === "home" ? el.querySelector("h1.logo") : screen === "settings" ? $("sh-settings-h") : $("o-head");
  items.push(box(head, screen === "home" ? "logo" : screen === "settings" ? "sheet title" : "headline"));
  for (const b of el.querySelectorAll("button")) if (vis(b)) items.push(box(b, "#" + (b.id || b.textContent.trim().slice(0, 12))));
  return { items, w: innerWidth, h: innerHeight };
}

for (const [w, h] of SIZES) {
  for (const lang of LANGS) {
    for (const screen of ["home", "settings", "over"]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(url);
      const { items } = await page.evaluate(setUp, { lang, screen, bannerH: BANNER_H });
      const line = h - BANNER_H;
      const tag = `${w}×${h} ${lang} ${screen}`;
      ok(errors.length === 0, `${tag}: page error ${errors[0]}`);
      ok(items.length >= (screen === "home" ? 8 : screen === "settings" ? 7 : 6), `${tag}: expected buttons not found (${items.length})`);
      let bad = 0;
      for (const it of items) {
        const inside = it.top >= 0 && it.left >= 0 && it.right <= w && it.bottom <= line;
        if (!ok(inside, `${tag}: ${it.name} at ${Math.round(it.left)},${Math.round(it.top)}–${Math.round(it.right)},${Math.round(it.bottom)} (banner line ${line})`)) bad++;
      }
      if (!bad) console.log(`ok:   ${tag}: ${items.length} boxes inside the screen and above the banner`);
      if (shotsDir && w === 360 && (lang === "en" || lang === "fil")) {
        // draw the banner's reserved space so the screenshot shows the line
        // (and drop the launch toasts, which cover the layout for 3 s)
        await page.evaluate(bh => {
          document.getElementById("toasts").style.display = "none";
          const d = document.createElement("div");
          d.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${bh}px;z-index:99;background:#000c;color:#fff;font:12px sans-serif;display:flex;align-items:center;justify-content:center`;
          d.textContent = "banner space (" + bh + " px)";
          document.body.appendChild(d);
        }, BANNER_H);
        await page.screenshot({ path: path.join(shotsDir, `${screen}-${lang}-${w}x${h}.png`) });
      }
      await page.close();
    }
  }
}
// Home lobby (2026-12-20): keyboard reaches every control, Space/Enter press
// the focused button (not the game), Escape closes a sheet and focus returns.
{
  const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url);
  await page.evaluate(() => { /* global UI */ UI.home(); });
  const order = [];
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); order.push(await page.evaluate(() => document.activeElement.id)); }
  for (const id of ["btn-gift", "btn-mchip", "btn-play", "btn-looks", "btn-unlocks", "btn-missions", "btn-settings"])
    ok(order.includes(id), `keyboard: Tab reaches #${id} (${order.join(",")})`);
  ok(order.indexOf("btn-play") < order.indexOf("btn-looks"), "keyboard: PLAY comes before the nav row");
  await page.focus("#btn-settings"); await page.keyboard.press("Space");
  let st = await page.evaluate(() => ({ open: !document.getElementById("sh-settings").classList.contains("hidden"), state: Game.state, f: document.activeElement.id }));
  ok(st.open && st.state === "menu", "keyboard: Space on Settings opens the sheet and doesn't start a run");
  ok(st.f === "btn-sound", `keyboard: focus moves into the sheet (${st.f})`);
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  ok(await page.evaluate(() => !!document.activeElement.closest("#sh-settings")), "keyboard: Tab stays inside the open sheet");
  await page.keyboard.press("Escape");
  st = await page.evaluate(() => ({ open: !document.getElementById("sh-settings").classList.contains("hidden"), f: document.activeElement.id }));
  ok(!st.open && st.f === "btn-settings", `keyboard: Escape closes the sheet, focus back on Settings (${st.f})`);
  await page.focus("#btn-missions"); await page.keyboard.press("Enter");
  ok(await page.evaluate(() => document.querySelectorAll("#s-missions .mission").length > 0 && !document.getElementById("sh-missions").classList.contains("hidden")), "keyboard: Enter on Missions opens the missions sheet");
  await page.keyboard.press("Escape");
  await page.focus("#btn-play"); await page.keyboard.press("Enter");
  ok(await page.evaluate(() => Game.state === "playing"), "keyboard: Enter on PLAY starts a run");
  ok(errors.length === 0, `keyboard: page error ${errors[0]}`);
  console.log("ok:   home lobby keyboard checks ran");
  await page.close();
}
await browser.close();
console.log(fails ? "LAYOUT TEST: FAIL" : "LAYOUT TEST: OK");
process.exit(fails ? 1 : 0);
