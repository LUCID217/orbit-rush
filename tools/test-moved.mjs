#!/usr/bin/env node
// ADR 0011: the old address hands its save to the studio site's copy. Runs the real moved/index.html script, follows the
// address it opens, and boots the real game there.
import fs from "node:fs";
import vm from "node:vm";
import { boot } from "./boot-game.mjs";
const KEY = "orbitRush.save.v1", MOVED = "orbitRush.moved", HOME = "https://ebontidestudios.com/play/orbit-rush/";
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "ok:   " : "FAIL: ") + m); };
const page = fs.readFileSync(new URL("../moved/index.html", import.meta.url), "utf8");
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1], href = page.match(/id="go" href="([^"]+)"/)[1];

function handOver(store, address) {
  const u = new URL(address); let went = null; const before = JSON.stringify([...store]);
  vm.runInNewContext(script, { document: { getElementById: () => ({ href }) }, URLSearchParams, JSON, btoa, unescape, encodeURIComponent,
    localStorage: { getItem: k => store.get(k) ?? null }, location: { search: u.search, hostname: u.hostname, replace: x => { went = x; } } });
  ok(JSON.stringify([...store]) === before, "the old address changes nothing it stores");
  return went;
}
function arrive(store, address) {
  const u = new URL(address), loc = { protocol: u.protocol, hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, href: u.href };
  const seen = []; store.delete("orbitRush.tab"); // the last visit's tab has closed
  const g = boot(store, { globals: { location: loc, history: { replaceState: (a, b, x) => { seen.push(x); loc.hash = ""; } }, atob, btoa, escape, unescape, decodeURIComponent, encodeURIComponent } });
  if (g.error) { console.log(g.error); process.exit(1); }
  return { ...g, seen, offer: g.run("Moved.offer()"), news: g.run("Moved.news") };
}
const old = new Map(), first = boot(old); first.S.runsPlayed = 40; first.S.best = 87; first.S.coins = 1234; first.S.level = 9; first.S.lifetimeXP = 9000; first.S.lang = "";
first.S.looks.have = ["w:deep_blue_amber"]; first.run("saveNow()"); const raw = old.get(KEY);
ok(JSON.parse(raw).best === 87, "a real save was written by the game");

// A browser that has never played at the new address.
const to = handOver(old, "https://ets-orbit-rush.netlify.app/?lang=es&ref=ig&daily=20261230");
ok(to.startsWith(HOME + "?") && /lang=es/.test(to) && /ref=ig/.test(to) && /daily=20261230/.test(to) && /moved=1/.test(to), "it opens the new address and keeps the language, source and daily link");
let store = new Map(), g = arrive(store, to);
ok(g.S.best === 87 && g.S.coins === 1234 && g.S.level === 9 && g.S.looks.have.includes("w:deep_blue_amber"), "best, coins, level and looks arrive");
ok(g.news === "old_ok" && !g.offer && !/save=|moved=/.test(g.seen[0]) && /lang=es/.test(g.seen[0]), "it says so, drops the button, and clears the address bar");
g.S.coins += 5; g.S.runsPlayed++; g.run("saveNow()");
g = arrive(store, handOver(old, "https://ets-orbit-rush.netlify.app/"));
ok(g.S.coins === 1239 && g.S.runsPlayed === 41, "opening the old address again never pays or resets anything");

// Runs were played at the new address first.
for (const [xp, note] of [[50, "a new save with less XP"], [99999, "a new save with more XP"]]) {
  store = new Map(); g = arrive(store, HOME); ok(g.offer, "a new player sees the button");
  Object.assign(g.S, { runsPlayed: 3, best: 12, coins: 100, lifetimeXP: xp, level: xp > 9000 ? 20 : 2 }); g.run("saveNow()");
  g = arrive(store, to);
  ok(g.S.best === 87 && g.S.coins === 1334 && g.S.runsPlayed === 43 && g.S.level === (xp > 9000 ? 20 : 9), `${note}: the better one is kept, coins added, best kept`);
  ok(JSON.parse(store.get(KEY)).coins === 1334 && store.get(MOVED), "…and written");
  g = arrive(store, to); ok(g.S.coins === 1334, "…once");
}
// Nothing at the old address; damaged or invented saves.
g = arrive(store = new Map(), handOver(new Map(), "https://ets-orbit-rush.netlify.app/?back=1&lang=en"));
ok(g.news === "old_none" && !g.offer && g.S.best === 0, "the button with nothing to bring says so and goes");
ok(!handOver(new Map(), "https://ets-orbit-rush.netlify.app/").includes("#"), "a plain visit with no save just opens the game");
ok(!handOver(new Map([[KEY, "{broken"]]), "https://ets-orbit-rush.netlify.app/").includes("#"), "a damaged save stays where it is");
for (const h of ["#save=!!!", "#save=" + btoa("[1]"), "#save=" + btoa('{"best":"x"}'), "#other"]) {
  g = arrive(store = new Map(), HOME + h); ok(g.S.best === 0 && !store.get(MOVED), `${h.slice(0, 16)} is ignored`);
}
ok(!arrive(new Map(), "https://html.itch.zone/html/1/index.html").offer, "no button away from the studio site");
const prev = "https://deploy-preview-44--ets-games.netlify.app/play/orbit-rush/";
ok(handOver(old, "https://deploy-preview-9--ets-orbit-rush.netlify.app/?to=" + encodeURIComponent(prev)).startsWith(prev), "a preview hands over to a studio preview");
ok(handOver(old, "https://ets-orbit-rush.netlify.app/?to=" + encodeURIComponent(prev)).startsWith(HOME) && handOver(old, "https://deploy-preview-9--ets-orbit-rush.netlify.app/?to=https://evil.example/play/orbit-rush/").startsWith(HOME), "…and nowhere else, ever");
console.log(bad ? `MOVED TEST: ${bad} FAILED` : "MOVED TEST: OK"); process.exit(bad ? 1 : 0);
