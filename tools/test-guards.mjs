#!/usr/bin/env node
// Follow-up fixes to the 2026-12-20 release review. Deterministic node vm (no browser):
//   1. daily gift clock guard: moving the device clock forward and back gives one claim per new day,
//      never a second claim for a day already passed (F1); a far jump forward gives exactly one claim
//   2. the daily streak XP has the same guard; an honest next day still continues the streak
//   3. an old gift save (day key only) keeps its claimed day
//   4. first boot: the daily streak is counted before the home strip draws (F4)
//   5. the home hero falls back to the default orb for a look id the catalog dropped (F2)
//   6. two tabs: only one plays; PLAY HERE takes over and pauses the other; a write that races
//      keeps progress that only goes up (best, items, purchase tokens, gift/streak clocks)
// Usage: node tools/test-guards.mjs [path/to/index.html]   (exit 1 on failure)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { boot } from "./boot-game.mjs";

const FILE = process.argv[2];
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

let now = new Date(2026, 11, 10, 12, 0, 0).getTime();
class FakeDate extends Date {
  constructor(...a) { if (a.length) super(...a); else super(now); }
  static now() { return now; }
}
const DAY = 864e5;
const g = boot(new Map(), { file: FILE, globals: { Date: FakeDate } });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const S = () => g.run("S");

// 1. Gift.
const claim = () => g.run("Looks.claimGift()");
let got = 0;
const tryClaim = () => { const r = claim(); if (r) got++; return !!r; };
ok(tryClaim(), "day 1: the gift opens");
ok(!tryClaim(), "day 1 again: no second gift");
now += DAY; ok(tryClaim(), "clock forward a day: one gift");
now -= DAY; ok(!tryClaim(), "clock back to day 1: no gift (that day is already claimed)");
now -= 3 * DAY; ok(!tryClaim(), "clock back further: still no gift");
now += 4 * DAY; ok(!tryClaim(), "clock back to day 2 (already claimed): no gift");
now += DAY; ok(tryClaim(), "day 3, honestly reached: the gift opens");
ok(got === 3 && S().gift.n === 3, `forward/back/forward: exactly one gift per new day (${got} claims, calendar at ${S().gift.n})`);
now += 365 * DAY; ok(tryClaim(), "a year forward: one gift");
ok(!tryClaim(), "…and only one");
now -= 365 * DAY; now += DAY;   // clock put right again (day 4): it reads earlier than the last claim
ok(!tryClaim(), "clock set back from the far future: no gift until real time passes the last claim");
ok(S().gift.n === 4, `the calendar moved one step per claim (${S().gift.n})`);
now += 400 * DAY; ok(tryClaim(), "once real time passes the last claim, the next day opens again");

// 2. Daily streak (Progress.checkDaily, at boot and on every resume).
{
  now = new Date(2027, 5, 1, 12).getTime();
  const t = boot(new Map(), { file: FILE, globals: { Date: FakeDate } });
  const T = () => t.run("S"), check = () => t.run("Progress.checkDaily()");
  ok(T().streak === 1, `streak day 1 at boot (${T().streak})`);
  now += DAY; check(); ok(T().streak === 2, `next day: streak 2 (${T().streak})`);
  const xp = T().lifetimeXP;
  now -= DAY; check(); now -= DAY; check(); now += 2 * DAY; check();
  ok(T().streak === 2 && T().lifetimeXP === xp, `clock moved back and forward: no streak XP and the streak holds (${T().streak}, +${T().lifetimeXP - xp} XP)`);
  now += DAY; check(); ok(T().streak === 3, `the honest next day continues the streak (${T().streak})`);
  now += 3 * DAY; check(); ok(T().streak === 1, `a missed day still restarts it (${T().streak})`);
}

// 3. An old gift save (day key only, before the clock guard).
{
  now = new Date(2027, 0, 5, 18).getTime();
  const KEY = g.CONFIG.SAVE_KEY;
  const local = new Map([[KEY, JSON.stringify({ v: 1, level: 3, saveCount: 4, gift: { day: "2027-1-5", n: 2 } })]]);
  const t = boot(local, { file: FILE, globals: { Date: FakeDate } });
  ok(!t.run("Looks.giftReady()"), "an old save claimed today: no second gift today");
  now += DAY; ok(t.run("Looks.giftReady()"), "…and tomorrow it opens");
}

// 4. Boot order: the streak first, then the home strip.
{
  const html = fs.readFileSync(FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), "../www/index.html"), "utf8");
  const bootSec = html.slice(html.lastIndexOf("BOOT"));
  ok(bootSec.indexOf("Progress.checkDaily();") > 0 && bootSec.indexOf("Progress.checkDaily();") < bootSec.indexOf("UI.refreshHome();"),
    "boot counts the daily streak before the home strip draws (Day 1 shows Streak 1)");
}

// 5. Hero picture for a dropped look id.
{
  g.run('S.looks.skin="rose_pearl"');
  const u = g.run("UI.heroOrbURL()");
  ok(!/rose_pearl/.test(u), `a dropped orb id shows the default hero orb (${u})`);
  const id = g.run("LOOK_SKINS[0].id");
  g.run(`S.looks.skin="${id}"`);
  ok(g.run("UI.heroOrbURL()") === `assets/catalog/skins/${id}.webp`, "a catalog orb still shows its picture");
}

// 6. Two tabs.
{
  now = new Date(2027, 2, 1, 12).getTime();
  const local = new Map();
  const KEY = g.CONFIG.SAVE_KEY, LOCK = g.CONFIG.TAB_LOCK_KEY;
  const A = boot(local, { file: FILE, seed: 1, globals: { Date: FakeDate } });
  const B = boot(local, { file: FILE, seed: 2, globals: { Date: FakeDate } });
  A.flushTimers(); B.flushTimers();
  ok(A.run("Session.owner") === true && B.run("Session.owner") === false, "a second tab opened while the first plays shows \"open in another tab\"");
  A.Game.startRun();
  ok(A.Game.state === "playing", "tab A is playing");
  B.run("Session.takeOver()");
  A.fire("storage", { key: LOCK, newValue: local.get(LOCK) });
  ok(B.run("Session.owner") === true && A.run("Session.owner") === false, "PLAY HERE in tab B takes the game; tab A shows the notice");
  ok(A.Game.state === "paused", `…and tab A's run is paused, not lost (${A.Game.state})`);
  // a stale claim (tab closed or hidden for a while) never blocks a new tab
  now += 60e3;
  const C = boot(local, { file: FILE, seed: 3, globals: { Date: FakeDate } });
  ok(C.run("Session.owner") === true, "a claim from a tab gone quiet doesn't block a new tab");

  // racing writes: A (no storage event heard) bought a trail and opened the gift; B wrote a newer save meanwhile
  const local2 = new Map();
  const P = boot(local2, { file: FILE, seed: 4, globals: { Date: FakeDate } });
  const Q = boot(local2, { file: FILE, seed: 5, globals: { Date: FakeDate } });
  P.flushTimers(); Q.flushTimers();
  // Simulate a writer predating Session. A blocked modern Q cannot write.
  const olderBuild = coins => {
    const other=JSON.parse(local2.get(KEY));
    other.coins+=coins; other.saveCount++;
    local2.set(KEY,JSON.stringify(other));
  };
  olderBuild(100); olderBuild(1);
  P.run('S.best=99; S.owned.trail.push(5); S.iapGranted.push("tok-p"); save();'); P.flushTimers();
  let st = JSON.parse(local2.get(KEY));
  ok(st.best === 99 && st.owned.trail.includes(5) && st.iapGranted.includes("tok-p") && st.coins === 101,
    `a write that races keeps this tab's best, items and purchase tokens, and the other tab's coins (${st.coins})`);
  Q.fire("storage", { key: KEY, newValue: local2.get(KEY) });
  olderBuild(1);
  const gift = P.run("Looks.claimGift()").coins;
  st = JSON.parse(local2.get(KEY));
  ok(st.gift.n === 1 && st.coins === 102 + gift, `the gift opens on the newest save: claimed once, both tabs' coins kept (${st.coins} = 102 + ${gift})`);
  Q.fire("storage", { key: KEY, newValue: local2.get(KEY) });
  ok(!Q.run("Looks.giftReady()"), "the other tab, on loading it, can't open the same gift again");
}

console.log(fails ? "GUARDS TEST: FAIL" : "GUARDS TEST: OK");
process.exit(fails ? 1 : 0);
