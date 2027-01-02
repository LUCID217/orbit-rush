#!/usr/bin/env node
// LOOKS picker (2026-12-18), in real Chromium (Playwright, optional like test-layout):
//   · catalog (2026-12-19): Home → Looks opens Classic + 21 catalog orbs and Classic + 17 painted catalog worlds
//     (www/assets/catalog, in the JSON's order and colours); locked looks show their level; unlocks by level, coins
//     and the daily gift; a new player starts on the catalog's first world; thumbnails load only when the picker opens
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
import { fileURLToPath } from "node:url";
import { serveWww } from "./serve-www.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// catalog + assets on disk (always)
const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
const ids = re => [...(html.match(re)?.[1] || "").matchAll(/id:"([a-z_]+)"/g)].map(m => m[1]);
const skins = ids(/const LOOK_SKINS=\[([\s\S]*?)\];/), worlds = ids(/const LOOK_WORLDS=\[([\s\S]*?)\];/);
const cat = k => JSON.parse(fs.readFileSync(path.join(root, `www/assets/catalog/${k}.json`), "utf8"))[k];
const cSkins = cat("skins"), cWorlds = cat("worlds");
ok(JSON.stringify(skins) === JSON.stringify(cSkins.map(e => e.id)) && JSON.stringify(worlds) === JSON.stringify(cWorlds.map(e => e.id)),
  `code lists match the catalog order (${skins.length} orbs, ${worlds.length} worlds)`);
const colOk = cWorlds.every(w => html.includes(`{id:"${w.id}",outer:"${w.rings.outer}",middle:"${w.rings.middle}",inner:"${w.rings.inner}",trail:"${w.trail}"}`));
ok(colOk, "every world carries its catalog ring and trail colours");
const files = [...cSkins.map(e => e.file), ...cWorlds.map(e => e.file), ...skins.map(s => `thumbs/skins/${s}.webp`), ...worlds.map(w => `thumbs/worlds/${w}.webp`)];
const missing = files.filter(f => !fs.existsSync(path.join(root, "www/assets/catalog", f)));
ok(missing.length === 0, `catalog pictures and thumbnails on disk${missing.length ? " (missing " + missing.join(", ") + ")" : ""}`);
const big = cWorlds.map(e => e.file).concat(cSkins.map(e => e.file)).filter(f => fs.statSync(path.join(root, "www/assets/catalog", f)).size > 210_000);
ok(big.length === 0, `compressed: every picture under ~200 KB${big.length ? " (" + big.join(", ") + ")" : ""}`);
// 2026-12-28 (Eugene): a new player starts lit and warm: Sunstone planet, Pearl Moonlight shooter, Deep Blue Amber
const START = { planet: "sunstone", shooter: "pearl_moonlight", world: "deep_blue_amber" }, OLD_START = ["obsidian_gold", "violet_magenta_gold"];
const def = k => html.match(new RegExp(k + ':\\s*"([a-z_]+)"'))?.[1];
ok(def("PLANET_DEFAULT") === START.planet && def("SHOOTER_DEFAULT") === START.shooter && def("WORLD_DEFAULT") === START.world, "new-player starters: " + Object.values(START).join(", "));
const lvls = k => (html.match(new RegExp(k + ":\\s*\\[([\\d,]+)\\]"))?.[1] || "").split(",").map(Number);
const ls = lvls("LOOK_LVL_SKIN"), lw = lvls("LOOK_LVL_WORLD");
const open = [...skins.filter((_, i) => ls[i] === 0), ...worlds.filter((_, i) => lw[i] === 0)].sort();
ok(ls.length === skins.length && lw.length === worlds.length && [ls, lw].every(a => { const r = a.filter(v => v > 0); return r.every((v, i) => i === 0 || v >= r[i - 1]); }), "unlock schedule: one level per look, never going down");
ok(JSON.stringify(open) === JSON.stringify([...Object.values(START), ...OLD_START].sort()), "always open: the new starters and the ones before them, nothing else");
ok([...ls, ...lw].filter(v => v > 0 && v <= 12).length >= 12, "something new every level or two early on");

let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("looks browser test skipped: Playwright not installed"); console.log(fails ? "LOOKS TEST: FAIL" : "LOOKS TEST: OK"); process.exit(fails ? 1 : 0); }

const { url, close } = await serveWww();   // http, not file://: file:// can lose the save on a reload
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [], fetched = [];
page.on("request", r => { const m = r.url().match(/assets\/(catalog\/.*|skins\/.*|worlds\/.*)$/); if (m) fetched.push(m[1]); });
page.on("pageerror", e => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => typeof UI === "object");
const ids2 = () => page.evaluate(() => ({ skin: Look.skinArtId, world: Look.worldCol ? Look.worldCol.id : "" }));
const tab = (p, k) => p.click(`#looks .tabs button[data-lk="${k}"]`);   // Looks tabs: skin, world, trail, sound, fx
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("orbitRush.save.v1") || "{}"));

await page.waitForTimeout(300);
await page.waitForFunction(() => Look.worldArtId === CONFIG.WORLD_DEFAULT, null, { timeout: 5000 }).catch(() => {});
await page.waitForFunction(() => Look.planetArtId === CONFIG.PLANET_DEFAULT && Look.skinArtId === CONFIG.SHOOTER_DEFAULT, null, { timeout: 5000 }).catch(() => {});
ok(await page.evaluate(() => S.looks.world === CONFIG.WORLD_DEFAULT && Look.worldArtId === CONFIG.WORLD_DEFAULT && Look.worldArt.complete && S.looks.skin === CONFIG.SHOOTER_DEFAULT && Looks.lvl("skin", CONFIG.SHOOTER_DEFAULT) === 0 && Looks.lvl("world", CONFIG.WORLD_DEFAULT) === 0 && S.looks.peak === 1),
  "a new player starts on the default catalog world (decoded) with the painted shooter, level 1");
// 2026-12-21 (Eugene): a new player's first ring already holds a painted planet (the first orb, open from the start)
ok(await page.evaluate(() => S.looks.planet === CONFIG.PLANET_DEFAULT && Look.planetArtId === CONFIG.PLANET_DEFAULT && Looks.has("skin", CONFIG.PLANET_DEFAULT) && Looks.lvl("skin", CONFIG.PLANET_DEFAULT) === 0),
  "…and a painted planet (open from level 1), decoded before the first run");
// 2026-12-28 (Eugene): what the run needs comes first, then every Looks picture arrives in the background
ok(JSON.stringify([...new Set(fetched)].slice(0, 3).sort()) === JSON.stringify([`catalog/skins/${START.shooter}.webp`, `catalog/skins/${START.planet}.webp`, `catalog/worlds/${START.world}.webp`]), `the chosen world, planet and shooter are asked for before anything else (${fetched.slice(0, 3).join(", ")})`);
// The shelf also contains the hero orb. A count of 76 can include that orb
// while the last of the 76 catalog pictures is still in flight.
const catalogReady = () => [...LOOK_SKINS.map(e => ["planet", e.id]), ...LOOK_WORLDS.map(e => ["world", e.id])]
  .every(([k, id]) => Look.shelf.has(Look.thumbURL(k, id)) && Look.shelf.has(Look.artURL(k, id)));
await page.waitForFunction(catalogReady, null, { timeout: 20000 }).catch(() => {});
ok(await page.evaluate(catalogReady), "every Looks picture, small and big, is in before the menu is opened");
ok(await page.evaluate(() => UI.trailColor() === "#FFE9A8" && Look.ringCol("outer", "x") === "#FFD34D" && Look.ringCol("middle", "x") === "#FF4FD8" && Look.ringCol("inner", "x") === "#7FF6FF"), "default world's ring and trail colours in use");
await page.evaluate(() => Look.setArt("world", "black_marble_gold"));
ok(await page.evaluate(() => !Look.worldCol && !Look.worldArt), "a removed world id falls back to the classic sky");
await page.click("#btn-looks");
ok(await page.isVisible("#looks"), "Home → Looks opens the picker");
// 2026-12-20 (or/looks-unify): one Looks screen, five tabs, one unlock rule (level, or coins early). The Shop sells only real-money things.
// 2026-12-21 (planets + shooters): six tabs, Planets and Shooters pick from the same painted orbs, separately
ok(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#looks .tabs button")].map(b => b.dataset.lk))) === JSON.stringify(["planet", "skin", "world", "trail", "sound", "fx"]), "Looks has six tabs: Planets, Shooters, Worlds, Trails, Sounds, Effects");
ok(await page.locator("#lk-planets button[data-look]").count() === 22 && await page.locator("#lk-planets button[data-look].lock").count() === 18 && await page.locator("#lk-planets button[data-shop]").count() === 0, "Planets: Classic + 21 painted orbs (three starters open), no shape orbs");
await tab(page, "skin");
ok(await page.evaluate(() => !document.querySelector("#unlocks .tabs")), "the Shop has no look tabs left");
ok(await page.locator("#lk-skins button[data-look]").count() === 22 && await page.locator("#lk-skins button[data-look].lock").count() === 18 && await page.locator("#lk-skins button[data-shop]").count() === 0, "Shooters: Classic + 21 orbs, all but Classic and the three starters locked with a level and a bar, no shape orbs");
const grp = await page.evaluate(() => [...document.querySelectorAll("#lk-skins .lksub")].map(e => e.textContent));
ok(JSON.stringify(grp) === JSON.stringify(await page.evaluate(() => [tr("looks_owned"), tr("looks_locked")])), `a new player's orbs: Owned, then Locked (${grp.join(" / ")})`);
ok(await page.locator("#lk-skins button.on").count() === 1, "exactly one orb marked worn");
await tab(page, "world");
ok(await page.isVisible("#lk-worlds") && !(await page.isVisible("#lk-skins")), "the Worlds tab shows only worlds");
ok(await page.locator("#lk-worlds button[data-look]").count() === 18 && await page.locator("#lk-worlds button[data-look].lock").count() === 15 && await page.locator("#lk-worlds button.on").count() === 1, "Worlds: Classic + 17 worlds, both starter worlds open, one worn");
for (const k of ["world", "trail", "sound", "fx"]) {   // tiers: shape orbs are retired (v2), so no orb tab has any
  await tab(page, k);
  const panel = await page.evaluate(k => { const el = document.getElementById(LOOK_PANEL[k]);
    const locks = [...el.querySelectorAll("button[data-shop].lock")];
    return { n: locks.length, lv: locks.map(b => b.querySelector(".lkl").textContent), want: locks.map(b => tr("lvl") + " " + tierLevel(+b.dataset.shop)), bars: locks.every(b => b.querySelector(".lkbar")),
      owned: el.querySelectorAll("button:not(.lock)").length, on: el.querySelectorAll("button.on").length }; }, k);
  ok(panel.n === 4 && JSON.stringify(panel.lv) === JSON.stringify(panel.want) && panel.bars && panel.owned >= 1 && panel.on === 1,
    `${k}: the next 4 tiers are Locked at their level with a bar (${panel.lv.join(", ")}), one worn`);
}
await tab(page, "trail");
await page.click('#lk-trail button[data-shop="1"]');
ok(/3/.test(await page.textContent("#lk-info-t")) && await page.isVisible("#lk-buy") && await page.evaluate(() => S.equip.trail === 0), "a locked trail says its level (3) and offers Buy early; nothing worn");
await tab(page, "skin");
await page.waitForTimeout(400);
const ready = await page.evaluate(async () => { const late = []; for (const k of ["world", "planet", "skin"]) { UI.lookTab(k); await new Promise(r => requestAnimationFrame(r)); for (const i of document.querySelectorAll("#" + LOOK_PANEL[k] + " img")) if (!i.complete || !i.naturalWidth) late.push(i.src); } return late; });
ok(ready.length === 0, `every tab's pictures are there on the first frame${ready.length ? ": waiting for " + ready.length : ""}`);

// a locked tile does not equip: it says how to get it
await page.click('#lk-skins button[data-look="lava_magma"]');
ok(await page.evaluate(() => S.looks.skin === CONFIG.SHOOTER_DEFAULT) && /3/.test(await page.textContent("#lk-info-t")), "tapping a locked orb says what it needs and equips nothing");
ok(await page.isVisible("#lk-buy") && await page.isDisabled("#lk-buy"), "buy is offered, disabled while the coins are short");

// unlock by level: the right look opens at the right level, with a toast
const r = await page.evaluate(() => {
  const out = {};
  S.level = 2; Looks.onLevel(); out.l2 = Looks.has("skin", "obsidian_gold") && !Looks.has("skin", "lava_magma") && !Looks.has("world", "purple_orange_sunset");
  S.level = 3; Looks.onLevel(); out.l3 = Looks.has("skin", "lava_magma") && Looks.has("world", "purple_orange_sunset");
  S.level = 1; Looks.onLevel(); out.keeps = Looks.has("skin", "lava_magma");   // rebirth/level reset never takes a look away
  out.toast = document.querySelectorAll("#toasts .toast").length > 0;
  return out;
});
ok(r.l2 && r.l3 && r.keeps && r.toast, "looks open at their level (2: Obsidian Gold, 3: Lava Magma + second world), stay after a level reset, and announce themselves");
// coins buy a look outright
const bought = await page.evaluate(() => { S.coins = 50000; UI.renderLooks(); UI.pickLook("skin", "tiger_eye"); document.getElementById("lk-buy").click(); return Looks.has("skin", "tiger_eye") && S.looks.skin === "tiger_eye" && S.coins === 50000 - Looks.price("skin", "tiger_eye"); });
ok(bought, "buying with coins unlocks and equips it, charging the price once");

// everything open for the rest: pick a code world and an orb
await page.evaluate(() => { S.looks.peak = 100; UI.renderLooks(); });
await page.click('#lk-skins button[data-look="aurora"]');
await tab(page, "world");
await page.click('#lk-worlds button[data-look="indigo_cyan"]');
await page.waitForFunction(() => Look.skinArtId === "aurora" && Look.worldCol && Look.worldCol.id === "indigo_cyan", null, { timeout: 5000 }).catch(() => {});
let now = await ids2();
ok(now.skin === "aurora" && now.world === "indigo_cyan", `orb and painted world swap in (${now.skin}, ${now.world})`);
ok(await page.evaluate(() => UI.trailColor() === "#FFE58A" && Look.ringCol("outer", "x") === "#FFD34D" && Look.ringCol("inner", "x") === "#FFFFFF"), "world's trail and ring colours in use");
await tab(page, "skin");
ok(await page.locator('#lk-skins button.on[data-look="aurora"]').count() === 1, "picked tile is marked");
await page.waitForTimeout(50);
let sv = (await saved()).looks;
ok(sv && sv.skin === "aurora" && sv.world === "indigo_cyan", "save remembers both");
await page.reload();
await page.waitForFunction(() => Look.skinArtId === "aurora" && Look.worldCol, null, { timeout: 5000 }).catch(() => {});
now = await ids2();
ok(now.skin === "aurora" && now.world === "indigo_cyan", "after a reload the saved orb and world come back");
// planets: picked apart from the shooter, any planet with any shooter, saved and back after a reload
await page.click("#btn-looks");
await tab(page, "planet");
await page.click('#lk-planets button[data-look="lava_magma"]');
await page.waitForFunction(() => Look.planetArtId === "lava_magma", null, { timeout: 5000 }).catch(() => {});
ok(await page.evaluate(() => S.looks.planet === "lava_magma" && Look.planetArtId === "lava_magma" && S.looks.skin === "aurora" && Look.skinArtId === "aurora"), "a planet is picked on its own: planet Lava Magma, shooter still Aurora");
ok(await page.locator('#lk-planets button.on[data-look="lava_magma"]').count() === 1 && await page.locator("#lk-planets button.on").count() === 1, "…one planet marked");
await page.click('#lk-planets button[data-look="aurora"]');
await page.waitForFunction(() => Look.planetArtId === "aurora", null, { timeout: 5000 }).catch(() => {});
ok(await page.evaluate(() => S.looks.planet === "aurora" && S.looks.skin === "aurora"), "the same orb can be planet and shooter at once");
await page.click('#lk-planets button[data-look="lava_magma"]');
await page.waitForTimeout(80);
await page.reload();
await page.waitForFunction(() => Look.planetArtId === "lava_magma" && Look.skinArtId === "aurora", null, { timeout: 5000 }).catch(() => {});
ok(await page.evaluate(() => Look.planetArtId === "lava_magma" && Look.skinArtId === "aurora"), "after a reload the saved planet and shooter come back");

// a broken picture keeps the current look
await page.click("#btn-looks");
await page.evaluate(async () => { const real = Look.artURL; Look.artURL = () => "assets/catalog/skins/missing.webp"; await UI.pickLook("skin", "ruby_fire"); Look.artURL = real; });
now = await ids2();
ok(now.skin === "" && await page.evaluate(() => Look.skinArt === null), `a picture that fails to load falls back to the procedural orb, never a blank one (${now.skin || "procedural"})`);

// keyboard: a tile is a button (Enter); Classic goes back
await tab(page, "skin");
await page.focus('#lk-skins button[data-look=""]');
await page.keyboard.press("Enter");
await tab(page, "world");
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
await page.evaluate(() => { S.gift.day = "2000-1-1"; S.gift.dn = -1; S.gift.t = 0; S.gift.n = 2; });   // a missed stretch: the calendar just carries on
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
const old = await pg2.evaluate(() => ({ skin: S.looks.skin, peak: S.looks.peak, has: Looks.has("skin", "tiger_eye"), starter: Looks.has("skin", "obsidian_gold") && Looks.has("skin", "lava_magma"), gift: S.gift.n }));
ok(old.skin === "tiger_eye" && old.has && old.starter && old.peak >= 4 && old.gift === 0, "an old save keeps its chosen orb, gets starter looks and a fresh gift calendar");

// a run with a catalog orb and a catalog world renders without errors
await pg2.evaluate(() => { S.looks.peak = 100; return Promise.all([UI.pickLook("skin", "lava_magma"), UI.pickLook("world", "magenta_gold")]); });
await pg2.evaluate(() => { UI.showScreen(null); Game.startRun(); });
await pg2.waitForTimeout(400);
ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);

// 2026-12-20/21: an old (v1) save with shape orbs owned and one worn under a painted orb, a shop world owned:
// the shape orbs are refunded once with a notice, Looks shows no shape orbs, the shop world stays usable
const shopSave = { v: 1, level: 9, coins: 5000, lifetimeXP: 20000,
  owned: { trail: [0, 3], skin: [0, 1, 4], bg: [0, 2], sound: [0], fx: [0] }, equip: { trail: 3, skin: 4, bg: 2, sound: 0, fx: 0 },
  looks: { skin: "aurora", world: "magenta_gold", have: [], peak: 9 } };
await pg2.close();                    // one tab at a time: an open pg2 would (rightly) show "open in another tab" in pg3
const pg3 = await ctx.newPage();
pg3.on("pageerror", e => errors.push(e.message));
await pg3.addInitScript(raw => { if (!sessionStorage.seeded) { sessionStorage.seeded = "1"; localStorage.setItem("orbitRush.save.v1", raw); } }, JSON.stringify(shopSave));
await pg3.goto(url); await pg3.waitForFunction(() => typeof UI === "object");
await pg3.waitForFunction(() => Look.skinArtId === "aurora" && Look.worldArtId === "magenta_gold", null, { timeout: 5000 }).catch(() => {});
const refund = await pg3.evaluate(() => ({ shown: !document.getElementById("sh-refund").classList.contains("hidden"), text: document.getElementById("refund-t").textContent,
  coins: S.coins, want: 5000 + shapeRefund(1) + shapeRefund(4), stored: JSON.parse(localStorage.getItem("orbitRush.save.v1")) }));
ok(refund.shown && /Halo/.test(refund.text) && /Comet/.test(refund.text) && refund.text.includes(String(refund.want - 5000)), `the refund notice shows on home: what came back and why ("${refund.text}")`);
ok(refund.coins === refund.want && refund.stored.coins === refund.want && refund.stored.v === 2 && refund.stored.refund.seen === false, `…coins refunded once and written at boot (${refund.coins})`);
await pg3.click("#sh-refund .sheetclose");
ok(await pg3.evaluate(() => document.getElementById("sh-refund").classList.contains("hidden") && S.refund.seen === true), "OK closes it and marks it seen");
await pg3.reload(); await pg3.waitForFunction(() => typeof UI === "object" && typeof Session === "object" && Session.owner, null, { timeout: 10000 }).catch(() => {});   // the reloaded tab takes the game back (a loaded box can be slow)
ok(await pg3.evaluate(t => document.getElementById("sh-refund").classList.contains("hidden") && S.coins === t, refund.want), "after a reload: no second notice, no second refund");
await pg3.click("#btn-looks");
const on = () => pg3.evaluate(() => { UI.lkTab = "skin"; UI.renderLooks(); const a = [...document.querySelectorAll("#lk-skins .on")]; UI.lkTab = "world"; UI.renderLooks();
  const b = [...document.querySelectorAll("#lk-worlds .on")]; UI.lookTab(document.querySelector("#looks .tabs .on").dataset.lk); return [...a, ...b].map(b => b.dataset.look ?? "s" + b.dataset.shop); });
await tab(pg3, "skin");
ok(await pg3.locator("#lk-skins button[data-shop]").count() === 0, "no shape orbs left in Looks (the refunded 1 and 4 are gone)");
await tab(pg3, "world");
ok(await pg3.locator('#lk-worlds button[data-shop="2"]:not(.lock)').count() === 1, "…the owned shop world (2) is still there");
ok(JSON.stringify(await on()) === JSON.stringify(["aurora", "magenta_gold"]), `the painted orb and world worn are the ones marked (${(await on()).join(", ")})`);
await tab(pg3, "skin");
await pg3.click('#lk-skins button[data-look=""]');
await tab(pg3, "world");
await pg3.click('#lk-worlds button[data-shop="2"]');
await pg3.waitForFunction(() => !Look.skinArt && !Look.worldArt, null, { timeout: 5000 }).catch(() => {});
let st = await pg3.evaluate(() => ({ skin: S.looks.skin, world: S.looks.world, es: S.equip.skin, eb: S.equip.bg, art: !!Look.skinArt, wart: !!Look.worldCol, hero: UI.heroOrbURL() }));
ok(st.skin === "" && st.world === "" && st.es === 0 && st.eb === 2 && !st.art && !st.wart, "Classic shooter and the shop world: the painted ones come off, the shop world draws in play");
ok(/hero\/orb\.webp/.test(st.hero) && JSON.stringify(await on()) === JSON.stringify(["", "s2"]), "…the home hero shows the Classic orb and only those tiles are marked");
await tab(pg3, "skin");
// back to a painted orb
await pg3.click('#lk-skins button[data-look="aurora"]');
await pg3.waitForFunction(() => Look.skinArtId === "aurora", null, { timeout: 5000 }).catch(() => {});
ok(await pg3.evaluate(() => S.looks.skin === "aurora" && Look.skinArtId === "aurora" && UI.heroOrbURL().includes("aurora")), "wearing a painted orb again: drawn and in the hero");
// trail: a painted world's own trail until the player picks a shop colour; a painted world picked later brings its trail back
await tab(pg3, "world");
await pg3.click('#lk-worlds button[data-look="indigo_cyan"]');
await pg3.waitForFunction(() => Look.worldCol && Look.worldCol.id === "indigo_cyan", null, { timeout: 5000 }).catch(() => {});
ok(await pg3.evaluate(() => UI.trailColor() === Look.worldCol.trail), "a painted world brings its own trail colour");
await tab(pg3, "trail");
ok(await pg3.isVisible("#u-note") && await pg3.locator("#lk-trail button.on").count() === 0, "Looks Trails says the world's colour is on, and marks no colour");
await pg3.click('#lk-trail button[data-shop="3"]');
ok(await pg3.evaluate(() => UI.trailColor() === trailItem(3).c && S.looks.ownTrail) && !(await pg3.isVisible("#u-note")) && await pg3.locator('#lk-trail button.on[data-shop="3"]').count() === 1, "tapping an owned trail: that colour is drawn and marked");
await tab(pg3, "sound");
await pg3.click('#lk-sound button[data-shop="2"]');
ok(await pg3.evaluate(() => S.equip.sound === 2 && S.owned.sound.includes(2)) && await pg3.locator('#lk-sound button.on[data-shop="2"]').count() === 1, "a sound opened by level is worn, recorded and marked");
await tab(pg3, "fx");
await pg3.click('#lk-fx button[data-shop="1"]');
ok(await pg3.evaluate(() => S.equip.fx === 1 && S.owned.fx.includes(1)) && await pg3.locator('#lk-fx button.on').count() === 1, "an effect opened by level is worn, recorded and marked");
await pg3.evaluate(() => { UI.home(); });
ok(await pg3.evaluate(() => UI.heroOrbURL().includes("aurora")), "home hero still shows the worn orb");
await pg3.click("#btn-looks");
await tab(pg3, "world");
await pg3.click('#lk-worlds button[data-look="magenta_gold"]');
await pg3.waitForFunction(() => Look.worldCol && Look.worldCol.id === "magenta_gold", null, { timeout: 5000 }).catch(() => {});
ok(await pg3.evaluate(() => !S.looks.ownTrail && UI.trailColor() === Look.worldCol.trail), "picking a painted world later brings back its own trail");
ok(errors.length === 0, `no page errors (old shop save)${errors.length ? ": " + errors.join(" | ") : ""}`);

await browser.close(); close();
console.log(fails ? "LOOKS TEST: FAIL" : "LOOKS TEST: OK");
process.exit(fails ? 1 : 0);
