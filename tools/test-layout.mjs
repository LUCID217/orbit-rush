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
const CONFIG_PACKS = 4;   // coin packs in CONFIG.IAP_COIN_PACKS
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
      // home: 7 on the web since 2026-12-20 (the Shop button is app-only)
      ok(items.length >= (screen === "home" ? 7 : screen === "settings" ? 7 : 6), `${tag}: expected buttons not found (${items.length})`);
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
  for (const id of ["btn-gift", "btn-mchip", "btn-play", "btn-looks", "btn-missions", "btn-settings"])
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
// One Looks screen, real-money Shop (2026-12-20, or/looks-unify): on the web the nav is Looks, Missions,
// Settings (no Shop: nothing to buy there); the app build keeps a Shop with coin packs, Remove Ads and Restore.
// Nav and Looks fit 360 / 412 / 1366 in every language, tabs and tiles at least 44 px, no sideways scroll.
const fakeNative = () => {
  const fn = async () => ({ products: [], purchases: [] });
  window.Capacitor = { isNativePlatform: () => true, Plugins: { NativePurchases: new Proxy({}, { get: (t, k) => k === "then" ? undefined : fn }) } };
};
for (const native of [false, true]) {
  for (const [w, h] of [[360, 640], [412, 915], [1366, 768]]) {
    for (const lang of LANGS) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      if (native) await page.addInitScript(fakeNative);
      await page.goto(url);
      const tag = `${native ? "app" : "web"} ${w}×${h} ${lang}`;
      const r = await page.evaluate(lang => {
        Lang.set(lang); UI.home();
        const vis = e => e.offsetParent !== null;
        const nav = [...document.querySelectorAll(".homenav .navbtn")].filter(vis).map(b => { const q = b.getBoundingClientRect(); return { id: b.id, l: q.left, r: q.right, w: q.width, h: q.height }; });
        UI.showScreen("looks"); UI.lookTab("skin");
        const out = { nav, tabs: [], small: [], wide: document.documentElement.scrollWidth > innerWidth };
        for (const k of LOOK_TABS) {
          UI.lookTab(k);
          for (const b of document.querySelectorAll("#looks .tabs button, #" + LOOK_PANEL[k] + " button, #btn-lk-back")) {
            const q = b.getBoundingClientRect();
            if (q.width < 44 || q.height < 44) out.small.push(k + ":" + (b.dataset.lk || b.dataset.shop || b.dataset.look || b.id) + " " + Math.round(q.width) + "x" + Math.round(q.height));
            if (q.left < 0 || q.right > innerWidth + 0.5) out.small.push(k + ": off screen " + (b.dataset.lk || b.dataset.shop || b.dataset.look || b.id));
          }
          out.wide = out.wide || document.documentElement.scrollWidth > innerWidth || document.getElementById("looks").scrollWidth > innerWidth;
          out.tabs.push(k);
        }
        UI.home();
        return out;
      }, lang);
      const ids = r.nav.map(n => n.id).join(",");
      ok(errors.length === 0, `${tag}: page error ${errors[0]}`);
      ok(ids === (native ? "btn-looks,btn-unlocks,btn-missions,btn-settings" : "btn-looks,btn-missions,btn-settings"), `${tag}: nav is ${ids}`);
      ok(r.nav.every(n => n.h >= 44 && n.w >= 44 && n.l >= 0 && n.r <= w) && r.nav.every((n, i) => i === 0 || n.l >= r.nav[i - 1].r - 0.5), `${tag}: nav buttons ≥44 px, in a row, on screen`);
      ok(r.small.length === 0, `${tag}: Looks tabs and tiles ≥44 px and on screen (${r.small.slice(0, 4).join("; ")})`);
      ok(!r.wide, `${tag}: Looks has no sideways scroll`);
      if (lang === "en" && w === 412) {
        if (native) {
          await page.click("#btn-unlocks");
          const shop = await page.evaluate(() => ({ open: !document.getElementById("unlocks").classList.contains("hidden"), rows: document.querySelectorAll("#u-grid .packrow").length }));
          ok(shop.open && shop.rows === CONFIG_PACKS + 2, `${tag}: the app's Shop shows coin packs + Remove Ads + Restore (${shop.rows} rows)`);
          await page.keyboard.press("Escape");
          ok(await page.evaluate(() => !document.getElementById("start").classList.contains("hidden")), `${tag}: Escape leaves the Shop`);
        } else {
          ok(await page.evaluate(() => { document.getElementById("btn-unlocks").click(); return document.getElementById("unlocks").classList.contains("hidden"); }), `${tag}: no path opens an empty Shop on the web`);
        }
      }
      await page.close();
    }
  }
}
console.log("ok:   web/app nav and Looks layout checks ran");

await browser.close();
console.log(fails ? "LAYOUT TEST: FAIL" : "LAYOUT TEST: OK");
process.exit(fails ? 1 : 0);
