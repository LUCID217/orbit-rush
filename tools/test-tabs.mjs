#!/usr/bin/env node
// Follow-up to the 2026-12-20 release review, in real Chromium (Playwright; skipped without it, like test-layout):
//   · two tabs on one save: the second shows "open in another tab"; PLAY HERE moves the game across
//     and pauses a run in the other tab (real storage events between two pages of one browser)
//   · Escape on a desktop keyboard leaves Looks and the gift for home (F5; the app-only Shop: test-layout)
//   · phone emulation: menus allow pinch-zoom (no user-scalable=no; touch-action keeps pinch-zoom),
//     a run turns every browser gesture off and a tap on the playfield still plays at once
// Usage: node tools/test-tabs.mjs   (exit 1 on failure)
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("tabs browser test skipped: Playwright not installed"); console.log("TABS TEST: OK"); process.exit(0); }

const url = pathToFileURL(path.join(root, "www/index.html")).href;
const browser = await chromium.launch();
const errors = [];
const ready = p => p.waitForFunction(() => typeof UI === "object" && typeof Session === "object");
const shown = (p, id) => p.evaluate(i => !document.getElementById(i).classList.contains("hidden"), id);

// 1. Two tabs.
{
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const a = await ctx.newPage(); a.on("pageerror", e => errors.push(e.message));
  await a.goto(url); await ready(a);
  const b = await ctx.newPage(); b.on("pageerror", e => errors.push(e.message));
  await b.goto(url); await ready(b);
  ok(!(await shown(a, "tabs")) && await shown(b, "tabs"), "the second tab shows \"open in another tab\"; the first keeps playing");
  ok(await b.isVisible("#btn-tabs-here") && /\S/.test(await b.textContent("#tabs-t")), "…with a PLAY HERE button");
  await a.bringToFront();
  await a.evaluate(() => { UI.showScreen(null); Game.startRun(); });
  await b.bringToFront();
  await b.click("#btn-tabs-here");
  await a.waitForFunction(() => !document.getElementById("tabs").classList.contains("hidden"), null, { timeout: 4000 }).catch(() => {});
  ok(!(await shown(b, "tabs")) && await shown(a, "tabs"), "PLAY HERE moves the game to this tab; the other shows the notice");
  ok(await a.evaluate(() => Game.state) === "paused", "…and the other tab's run is paused, not lost");
  await b.keyboard.press("Space");   // the playing tab answers the keyboard; the blocked one doesn't
  const st = await a.evaluate(() => Game.state);
  await a.bringToFront(); await a.keyboard.press("Space");
  ok(await a.evaluate(() => Game.state) === st, "a blocked tab ignores the keyboard");
  await ctx.close();
}

// 2. Escape leaves Looks, the gift and the shop (desktop).
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message));
  await p.goto(url); await ready(p);
  for (const [btn, scr] of [["#btn-looks", "looks"], ["#btn-gift", "gift"]]) {   // the web build has no Shop (app only; test-layout covers its Escape)
    await p.evaluate(() => UI.home());
    await p.click(btn);
    const open = await shown(p, scr);
    await p.keyboard.press("Escape");
    ok(open && !(await shown(p, scr)) && await shown(p, "start"), `Escape leaves ${scr} for home`);
  }
  await p.evaluate(() => UI.home());
  await p.click("#btn-settings");
  await p.keyboard.press("Escape");
  ok(await shown(p, "start") && await p.evaluate(() => !UI.openSheetEl()), "Escape still closes a home sheet and stays home");
  await ctx.close();
}

// 3. Phone: zoomable menus, gesture-free runs.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message));
  await p.goto(url); await ready(p);
  const vp = await p.getAttribute('meta[name="viewport"]', "content");
  ok(!/user-scalable\s*=\s*no|maximum-scale/.test(vp), `the page allows pinch-zoom (${vp})`);
  const ta = sel => p.evaluate(s => getComputedStyle(document.querySelector(s)).touchAction, sel);
  const menu = { body: await ta("body"), screen: await ta("#start") };
  ok(/manipulation|pinch-zoom/.test(menu.body) && /pinch-zoom/.test(menu.screen), `menus keep pinch-zoom (body ${menu.body}, screen ${menu.screen})`);
  await p.tap("#btn-play");
  await p.waitForFunction(() => Game.state === "playing", null, { timeout: 4000 }).catch(() => {});
  const run = { body: await ta("body"), canvas: await ta("#game") };
  ok(run.body === "none" && run.canvas === "none", `a run turns browser gestures off (body ${run.body}, playfield ${run.canvas})`);
  const taps0 = await p.evaluate(() => Game.state === "playing");
  await p.touchscreen.tap(195, 600);
  const after = await p.evaluate(() => ({ s: Game.state, x: scrollX, y: scrollY, z: visualViewport.scale }));
  ok(taps0 && ["playing", "dying", "over"].includes(after.s) && after.x === 0 && after.y === 0 && after.z === 1, `a playfield tap plays without scrolling or zooming (${JSON.stringify(after)})`);
  await p.evaluate(() => UI.pause());
  ok((await ta("body")) !== "none", "pausing gives the menus their gestures back");
  await ctx.close();
}

// 4. Review 3 E4: pinch in on Home, then PLAY: the run never starts stuck zoomed in.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message));
  await p.goto(url); await ready(p);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Input.synthesizePinchGesture", { x: 195, y: 300, scaleFactor: 2.2, gestureSourceType: "mouse" }).catch(e => errors.push("pinch: " + e.message));
  await p.waitForTimeout(300);
  const z0 = await p.evaluate(() => visualViewport.scale);
  if (z0 > 1.05) {
    await p.evaluate(() => $("btn-play").click());
    await p.waitForFunction(() => Game.state === "playing", null, { timeout: 4000 }).catch(() => {});
    await p.waitForFunction(() => visualViewport.scale <= 1.01, null, { timeout: 2000 }).catch(() => {});
    const z1 = await p.evaluate(() => ({ s: Game.state, z: visualViewport.scale }));
    ok(z1.s === "playing" && z1.z <= 1.01, `pinched to ${z0.toFixed(2)}x on Home, PLAY starts the run at scale 1 (${JSON.stringify(z1)})`);
    await p.waitForTimeout(600);
    const vp = await p.getAttribute('meta[name="viewport"]', "content");
    ok(!/maximum-scale/.test(vp), `menus get pinch-zoom back after the reset (${vp})`);
  } else console.log(`skip: this Chromium did not pinch-zoom (scale ${z0}); the reset is covered by the code path only`);
  await ctx.close();
}

ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);
await browser.close();
console.log(fails ? "TABS TEST: FAIL" : "TABS TEST: OK");
process.exit(fails ? 1 : 0);
