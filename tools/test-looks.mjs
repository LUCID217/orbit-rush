#!/usr/bin/env node
// LOOKS picker (2026-12-18), in real Chromium (Playwright, optional like test-layout):
//   · 5x5: Home → Looks opens 25 orbs and 25 worlds; locked looks show their level; unlocks by level, coins and the daily gift
//   · picking an orb and a world swaps them in once decoded (Look ids), the
//     save remembers both, and a reload brings them back
//   · the world's ring and trail colours are in use; Classic goes back to the shop look
//   · a picture that fails to load falls back to the procedural look (no crash, no blank orb)
//   · every asset in the catalog exists on disk
// Old saves without `looks` load with the classic default: tools/test-save.mjs.
// Usage: node tools/test-looks.mjs   (exit 1 on failure)
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// catalog + assets on disk (always)
const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
const ids = re => [...(html.match(re)?.[1] || "").matchAll(/id:"([a-z_]+)"/g)].map(m => m[1]);
const skins = ids(/const LOOK_SKINS=\[([\s\S]*?)\];/), worlds = ids(/const LOOK_WORLDS=\[([\s\S]*?)\];/);
const missing = skins.map(s => `assets/skins/${s}.webp`).filter(f => !fs.existsSync(path.join(root, "www", f)));
ok(skins.length === 24 && worlds.length === 24 && missing.length === 0, `catalog: Classic + ${skins.length} orbs = 25, Classic + ${worlds.length} code worlds = 25, orb files present${missing.length ? " (missing " + missing.join(", ") + ")" : ""}`);
const lvls = k => (html.match(new RegExp(k + ":\\s*\\[([\\d,]+)\\]"))?.[1] || "").split(",").map(Number);
const ls = lvls("LOOK_LVL_SKIN"), lw = lvls("LOOK_LVL_WORLD");
ok(ls.length === 24 && lw.length === 24 && [ls, lw].every(a => a.every((v, i) => i === 0 || v >= a[i - 1])), "unlock schedule: 24 + 24 levels, never going down");
ok(Math.max(...[...ls, ...lw].filter(v => v <= 12).map(v => 1)) && [...ls, ...lw].filter(v => v <= 12).length >= 12, "something new every level or two early on");

let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("looks browser test skipped: Playwright not installed"); console.log(fails ? "LOOKS TEST: FAIL" : "LOOKS TEST: OK"); process.exit(fails ? 1 : 0); }

const url = pathToFileURL(path.join(root, "www/index.html")).href;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => typeof UI === "object");
const ids2 = () => page.evaluate(() => ({ skin: Look.skinArtId, world: Look.worldCol ? Look.worldCol.id : "" }));
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("orbitRush.save.v1") || "{}"));

await page.waitForTimeout(300);
ok(await page.evaluate(() => S.looks.world === "" && !Look.worldCol && !Look.worldArt && S.looks.peak === 1), "a new player starts on Classic, level 1");
await page.evaluate(() => Look.setArt("world", "black_marble_gold"));
ok(await page.evaluate(() => !Look.worldCol && !Look.worldArt), "a removed world id falls back to the classic sky");
await page.click("#btn-looks");
ok(await page.isVisible("#looks"), "Home → Looks opens the picker");
ok(await page.locator("#lk-skins button").count() === 25 && await page.locator("#lk-worlds button").count() === 25, "picker: 25 orbs and 25 worlds (5x5)");
ok(await page.locator("#lk-skins button.lock").count() === 24 && await page.locator("#lk-worlds button.lock").count() === 24, "a new player has everything but Classic locked, each with its level and a bar");

// a locked tile does not equip: it says how to get it
await page.click('#lk-skins button[data-look="ruby_fire"]');
ok(await page.evaluate(() => S.looks.skin === "") && /2/.test(await page.textContent("#lk-info-t")), "tapping a locked orb says what it needs and equips nothing");
ok(await page.isVisible("#lk-buy") && await page.isDisabled("#lk-buy"), "buy is offered, disabled while the coins are short");

// unlock by level: the right look opens at the right level, with a toast
const r = await page.evaluate(() => {
  const out = {};
  S.level = 2; Looks.onLevel(); out.l2 = Looks.has("skin", "ruby_fire") && !Looks.has("skin", "amethyst_crystal") && !Looks.has("world", "electric_violet");
  S.level = 3; Looks.onLevel(); out.l3 = Looks.has("skin", "amethyst_crystal") && Looks.has("world", "electric_violet");
  S.level = 1; Looks.onLevel(); out.keeps = Looks.has("skin", "amethyst_crystal");   // rebirth/level reset never takes a look away
  out.toast = document.querySelectorAll("#toasts .toast").length > 0;
  return out;
});
ok(r.l2 && r.l3 && r.keeps && r.toast, "looks open at their level (2: Ruby Fire, 3: Amethyst + first world), stay after a level reset, and announce themselves");
// coins buy a look outright
const bought = await page.evaluate(() => { S.coins = 5000; UI.renderLooks(); UI.pickLook("skin", "obsidian_gold"); document.getElementById("lk-buy").click(); return Looks.has("skin", "obsidian_gold") && S.looks.skin === "obsidian_gold" && S.coins === 5000 - Looks.price("skin", "obsidian_gold"); });
ok(bought, "buying with coins unlocks and equips it, charging the price once");

// everything open for the rest: pick a code world and an orb
await page.evaluate(() => { S.looks.peak = 100; UI.renderLooks(); });
await page.click('#lk-skins button[data-look="rose_pearl"]');
await page.click('#lk-worlds button[data-look="sunset_gold"]');
await page.waitForFunction(() => Look.skinArtId === "rose_pearl" && Look.worldCol && Look.worldCol.id === "sunset_gold", null, { timeout: 5000 }).catch(() => {});
let now = await ids2();
ok(now.skin === "rose_pearl" && now.world === "sunset_gold", `orb and code world swap in (${now.skin}, ${now.world})`);
ok(await page.evaluate(() => UI.trailColor() === "#FFB0F0" && Look.ringCol("outer", "x") === "#FF3FD0"), "world's trail and ring colours in use");
ok(await page.locator('#lk-skins button.on[data-look="rose_pearl"]').count() === 1, "picked tile is marked");
await page.waitForTimeout(50);
let sv = (await saved()).looks;
ok(sv && sv.skin === "rose_pearl" && sv.world === "sunset_gold", "save remembers both");
await page.reload();
await page.waitForFunction(() => Look.skinArtId === "rose_pearl" && Look.worldCol, null, { timeout: 5000 }).catch(() => {});
now = await ids2();
ok(now.skin === "rose_pearl" && now.world === "sunset_gold", "after a reload the saved orb and world come back");

// a broken picture keeps the current look
await page.click("#btn-looks");
await page.evaluate(async () => { const real = Look.artURL; Look.artURL = () => "assets/skins/missing.webp"; await UI.pickLook("skin", "ruby_fire"); Look.artURL = real; });
now = await ids2();
ok(now.skin === "" && await page.evaluate(() => Look.skinArt === null), `a picture that fails to load falls back to the procedural orb, never a blank one (${now.skin || "procedural"})`);

// keyboard: a tile is a button (Enter); Classic goes back
await page.focus('#lk-skins button[data-look=""]');
await page.keyboard.press("Enter");
await page.click('#lk-worlds button[data-look=""]');
await page.waitForTimeout(50);
now = await ids2(); sv = (await saved()).looks;
ok(now.skin === "" && now.world === "" && sv.skin === "" && sv.world === "", "Classic (keyboard and tap) goes back to the shop look and is saved");
ok(await page.evaluate(() => UI.trailColor() === trailItem(S.equip.trail).c), "…with the shop trail colour");

// daily gift: once per local day, a 7-day calendar, never resets on a missed day
await page.evaluate(() => { UI.home(); S.gift = { day: "", n: 0 }; S.coins = 0; UI.refreshHome(); });
ok(await page.isVisible("#gift-dot"), "home shows the gift is ready");
await page.click("#btn-gift");
ok(await page.locator("#g-cal .gcell").count() === 7, "gift screen: a 7-day calendar");
await page.click("#btn-gift-open");
let g = await page.evaluate(() => ({ coins: S.coins, n: S.gift.n, day: S.gift.day, open: !document.getElementById("btn-gift-open").classList.contains("hidden") }));
ok(g.coins === 120 && g.n === 1 && g.day && !g.open, "day 1 gives its coins once and the button goes away");
ok(await page.evaluate(() => Looks.claimGift() === null && S.coins === 120), "a second claim the same day gives nothing");
await page.evaluate(() => { S.gift.day = "2000-1-1"; S.gift.n = 2; });   // a missed stretch: the calendar just carries on
const look = await page.evaluate(() => { S.looks.peak = 1; S.looks.have = []; const before = Looks.locked().length; const o = Looks.claimGift(); return { got: !!o.look, locked: before - Looks.locked().length, n: S.gift.n }; });
ok(look.got && look.locked === 1 && look.n === 3, "a look day opens exactly one locked look; the calendar moves on, no reset");

// game over: the next unlock teaser
await page.evaluate(() => { S.looks.peak = 5; S.looks.have = []; S.level = 5; UI.showScreen("over"); UI.renderNext(); });
const t = await page.textContent("#o-next-t");
ok(await page.isVisible("#o-next") && /\d/.test(t) && await page.isVisible("#btn-retry"), `game over shows the next unlock ("${t}") above a one-tap Play Again`);

// an old save (no peak, no gift) loads: choices kept, starter looks, nothing lost
const oldSave = await saved(); delete oldSave.gift; oldSave.looks = { skin: "tiger_eye", world: "golden_core" }; oldSave.level = 1; oldSave.rebirths = 0;
await page.close();
const pg2 = await ctx.newPage();
pg2.on("pageerror", e => errors.push(e.message));
await pg2.addInitScript(raw => { if (!sessionStorage.seeded) { sessionStorage.seeded = "1"; localStorage.setItem("orbitRush.save.v1", raw); } }, JSON.stringify(oldSave));
await pg2.goto(url); await pg2.waitForFunction(() => typeof UI === "object");
const old = await pg2.evaluate(() => ({ skin: S.looks.skin, peak: S.looks.peak, has: Looks.has("skin", "tiger_eye"), starter: Looks.has("skin", "ruby_fire"), gift: S.gift.n }));
ok(old.skin === "tiger_eye" && old.has && old.starter && old.peak >= 4 && old.gift === 0, "an old save keeps its chosen orb, gets starter looks and a fresh gift calendar");

// a run with a painted orb and a code world renders without errors
await pg2.evaluate(() => { S.looks.peak = 100; return Promise.all([UI.pickLook("skin", "comet_ice"), UI.pickLook("world", "ice_fire")]); });
await pg2.evaluate(() => { UI.showScreen(null); Game.startRun(); });
await pg2.waitForTimeout(400);
ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);

await browser.close();
console.log(fails ? "LOOKS TEST: FAIL" : "LOOKS TEST: OK");
process.exit(fails ? 1 : 0);
