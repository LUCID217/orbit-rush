#!/usr/bin/env node
// The first seconds of a run and the screen after it (2026-12-28), in a real browser (skipped without Playwright):
//  - the opening is drawing only: the same run plays out identically with and without it, and it reads as over within
//    0.7 s (0.4 s on a replay), at once on a tap, never under prefers-reduced-motion
//  - the first run bakes nothing: no picture, gradient or sound buffer is made between PLAY and the first RUSH
//  - a governor resolution step mid-run keeps the lettering it has
//  - start-up: PLAY works before the big lettering is drawn, which is then all there within 3 s; the worn world is preloaded
//  - turning the phone mid-run and back redraws the whole sky
//  - game over: combo word, labels and the reward line fit in every language, clear of the gold corners
import { createRequire } from "node:module";
import { serveWww } from "./serve-www.mjs";
let chromium; try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { console.log("OPENING TEST: SKIPPED (no Playwright)"); process.exit(0); }
let bad = 0; const ok = (c, m) => { console.log((c ? "ok:   " : "FAIL: ") + m); if (!c) bad++; };
const site = await serveWww(), browser = await chromium.launch(), errors = [];
async function open(opts = {}, clock = true) {
  const p = await (await browser.newContext({ viewport: { width: 360, height: 640 }, ...opts })).newPage();
  p.on("pageerror", e => errors.push(e.message));
  if (clock) await p.addInitScript(() => {
    window.__cb = []; window.__made = []; const raf = requestAnimationFrame.bind(window), now = performance.now.bind(performance);
    window.requestAnimationFrame = f => window.__m ? (window.__cb.push(f), 1) : raf(f); performance.now = () => window.__m ? window.__t : now();
    window.__step = () => { window.__t += 1000 / 60; const c = window.__cb; window.__cb = []; for (const f of c) f(window.__t); };
    const ce = document.createElement.bind(document); document.createElement = (t, ...a) => { if (t === "canvas") window.__made.push("canvas"); return ce(t, ...a); };
    for (const k of ["createRadialGradient", "createLinearGradient"]) { const P = CanvasRenderingContext2D.prototype, o = P[k]; P[k] = function (...a) { window.__made.push(k); return o.apply(this, a); }; }
  });
  await p.goto(site.url + "?lang=en"); await p.waitForTimeout(1500);
  if (clock) await p.evaluate(async () => {
    await Look.applyLooks(); await Look.heroPending; CONFIG.LOOK_STEP_DOWN_WINDOWS = CONFIG.LOOK_STEP_UP_WINDOWS = 1e9; Look.setTier(0);
    window.__t = 1e5; window.__m = true; await new Promise(r => setTimeout(r, 60)); window.__cb = window.__cb.slice(-1);
    window.__play = n => { const o = []; for (let i = 0; i < n; i++) { if (Game.state === "playing" && Game.dot.mode === "orbit" && (Game.rushing || Game.predictRelease() === "perfect")) Game.onTap(); window.__step(); o.push([Game.rings, Game.score, Game.combo, +Game.dot.x.toFixed(6), +Game.dot.y.toFixed(6), +Game.dot.angle.toFixed(6)].join()); } return o; };
  });
  return p;
}
{
  const p = await open(), r = await p.evaluate(() => {
    const o = {}; window.__made.length = 0; Game.runSeed = 7; document.getElementById("btn-play").click();
    o.started = Opening.on; let n = 0; while (Opening.on && n < 200) { window.__step(); n++; } o.full = n / 60;
    window.__play(300); let k = 0; while (Game.rushEntries < 1 && k++ < 60) window.__play(20); window.__play(30);
    o.rush = Game.rushEntries; o.made = [...new Set(window.__made)];
    const f = Cele.cache.size, one = [...Cele.cache.values()][0]; window.__made.length = 0; Look.setTier(2); o.stepMade = window.__made.filter(x => x === "canvas").length; o.kept = Cele.cache.size === f && [...Cele.cache.values()][0] === one; Look.setTier(0);
    Game.state = "over"; Game.startRun(); n = 0; while (Opening.on && n < 200) { window.__step(); n++; } o.quick = n / 60;
    Game.state = "menu"; Game.startRun(); window.__step(); window.__step(); Game.onTap(); window.__step(); o.tap = !Opening.on;
    const run = skip => { Game.state = "menu"; Game.time = 0; Game.runSeed = 11; Game.startRun(); if (skip) Opening.on = false; return window.__play(500); };
    const a = run(false), b = run(true); o.same = a.every((v, i) => v === b[i]); o.rings = Game.rings; return o;
  });
  ok(r.started && r.full > 0.2 && r.full <= 0.7, `a run opens: rings light, orb swoops in, done in ${r.full.toFixed(2)} s`);
  ok(r.quick <= 0.4, `a replay gets the short one (${r.quick.toFixed(2)} s)`); ok(r.tap, "a tap ends it at once");
  ok(r.same && r.rings > 3, `the same 500 frames with and without it: orb, landings and score identical (${r.rings} rings)`);
  ok(r.rush > 0 && r.made.length === 0, `nothing is baked from PLAY through the first RUSH${r.made.length ? ": " + r.made.join(", ") : ""}`);
  ok(r.kept && r.stepMade === 0, `a resolution step mid-run keeps its lettering (${r.stepMade} new canvases)`);
  await p.context().close();
}
{ const p = await open({ reducedMotion: "reduce" }); ok(await p.evaluate(() => { Game.startRun(); return !Opening.on; }), "none under prefers-reduced-motion"); await p.context().close(); }
{
  const p = await (await browser.newContext({ viewport: { width: 412, height: 733 } })).newPage(); p.on("pageerror", e => errors.push(e.message));
  await p.addInitScript(() => { if (!localStorage.getItem("orbitRush.save.v1")) localStorage.setItem("orbitRush.save.v1", JSON.stringify({ v: 2, level: 12, best: 90, muted: true, lang: "en", looks: { skin: "", world: "indigo_cyan" } })); });
  await p.goto(site.url + "?lang=en", { waitUntil: "load" });
  const a = await p.evaluate(() => ({ left: Cele.after, play: Game.state === "menu", pre: [...document.querySelectorAll("link[rel=preload][as=image]")].map(l => l.getAttribute("href")).filter(h => /worlds/.test(h)) }));
  ok(a.play && a.left > 0, `PLAY is ready with ${a.left} big words still to draw`); ok(a.pre.length === 1 && /indigo_cyan/.test(a.pre[0]), "the worn world is asked for early, and only that one");
  await p.waitForTimeout(3000); ok(await p.evaluate(() => Cele.todo.length === 0 && Cele.cache.size > 8), "the big words are all drawn soon after");
  await p.evaluate(async () => { await Look.applyLooks(); Opening.on = false; document.getElementById("btn-play").click(); }); await p.waitForTimeout(700);
  const dark = () => p.evaluate(() => { const c = Look.board || Game.board, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0, k = 0; for (let i = 0; i < d.length; i += 4004) { k++; if (d[i + 3] < 250 || d[i] + d[i + 1] + d[i + 2] < 6) n++; } return n / k; });
  const before = await dark(); await p.setViewportSize({ width: 733, height: 412 }); await p.waitForTimeout(400); await p.setViewportSize({ width: 412, height: 733 }); await p.waitForTimeout(400);
  await p.evaluate(() => { if (Game.state === "paused") UI.resume(); }); await p.waitForTimeout(700); const after = await dark();
  ok(before < 0.05 && after < 0.05, `the sky is whole after turning the phone mid-run (blank ${(before * 100).toFixed(0)}% then ${(after * 100).toFixed(0)}%)`);
  await p.context().close();
}
for (const [w, h] of [[320, 568], [360, 641], [390, 844]]) {
  const p = await open({ viewport: { width: w, height: h } }, false);
  const out = await p.evaluate(() => {
    Game.startRun(); Game.score = 669; Game.rings = 28; Game.runPerfects = 28; UI.gameOver(); document.getElementById("over").classList.remove("seq");
    const out = [], $$ = id => document.getElementById(id), text = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
    $$("o-next").classList.remove("hidden");
    for (const l of Object.keys(STR)) {
      Lang.cur = l; document.querySelectorAll("#over [data-i18n]").forEach(e => { e.textContent = tr(e.dataset.i18n); });
      $$("o-next-t").textContent = tr("over_next", { n: 12, name: "Blue Lilac Starburst" }); $$("o-bd-perf").textContent = "128/128";
      tr("words").forEach((word, i) => {
        if (!word) return; $$("o-bd-combo").textContent = `×${i + 1} ${word}`;
        for (const c of document.querySelectorAll(".bcell")) { const b = c.getBoundingClientRect(), [x, y] = [...c.children].map(text); for (const q of [x, y]) if (q.left < b.left + 3 || q.right > b.right - 3) out.push(l + " cut: " + c.textContent); if (x.right > y.left && x.bottom > y.top + 4) out.push(l + " overlap: " + c.textContent); }
      });
      for (const [host, els] of [[$$("o-next"), [$$("o-next-t")]], [document.querySelector(".carry"), document.querySelectorAll(".carryrow>span")]]) {
        const b = host.getBoundingClientRect(); for (const e of els) { const q = text(e); if (q.width && (q.left < b.left + 25 || q.right > b.right - 25)) out.push(l + " on a corner: " + e.textContent.trim()); }
      }
    }
    return [...new Set(out)];
  });
  ok(out.length === 0, `game over fits at ${w}x${h} in every language${out.length ? ": " + out.slice(0, 4).join("; ") : ""}`); await p.context().close();
}
ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
await browser.close(); site.close(); console.log("OPENING TEST: " + (bad ? "FAIL" : "PASS")); process.exit(bad ? 1 : 0);
