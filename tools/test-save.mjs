#!/usr/bin/env node
// Brief 005: save loading test. Deterministic; no browser needed.
// Boots every inline <script> of www/index.html in a node vm context that has
// NO structuredClone (like an old Android WebView), once per scenario:
//   1. no save            → the game boots with the default save
//   2. a valid old save    → progress kept, new fields filled from defaults
//   3. a corrupt save      → the game boots, the raw save is kept under SAVE_BACKUP_KEY
//   4. corrupt again later → the first backup is not overwritten
// Brief 017 (E4), two tabs on one save (two boots sharing one store):
//   5. an old save with no counter loads with every field as before; SAVE_KEY unchanged
//   6. tab B (opened before tab A's run) writes after it: tab A's best, coins and XP survive
//   7. the storage event: tab B reloads and redraws, and its own later change keeps A's run
//   8. a run in progress when the other tab writes finishes on the loaded save (paid once)
// Usage: node tools/test-save.mjs [path/to/index.html]   (exit 1 on failure)
import { boot as bootGame } from "./boot-game.mjs";
const FILE = process.argv[2];
const boot = (local, opts = {}) => bootGame(local, { file: FILE, ...opts });

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// 1. No save.
{
  const local = new Map();
  const r = boot(local);
  ok(!r.error, `boots with no structuredClone and no save${r.error ? ` (threw: ${r.error.message})` : ""}`);
  if (r.error) { console.log("SAVE TEST: FAIL"); process.exit(1); }
  ok(r.S.level === 1 && r.S.coins === 0, "a new player gets the default save");
  r.S.owned.trail.push(9);
  ok(!r.DEFAULT_SAVE.owned.trail.includes(9), "the save is a copy: changing it leaves DEFAULT_SAVE alone");
}

// 2. A valid old save from before newer fields existed.
const KEY = boot(new Map()).CONFIG.SAVE_KEY;
const BAK = boot(new Map()).CONFIG.SAVE_BACKUP_KEY;
ok(typeof BAK === "string" && BAK && BAK !== KEY, "CONFIG.SAVE_BACKUP_KEY is set and differs from SAVE_KEY");
{
  const old = { v: 1, level: 7, coins: 321, removeAds: true, owned: { trail: [0, 2] }, equip: { trail: 2 } };
  const local = new Map([[KEY, JSON.stringify(old)]]);
  const r = boot(local);
  ok(!r.error, "boots with an old valid save");
  ok(r.S.level === 7 && r.S.coins === 321 && r.S.removeAds === true, "old progress, coins and Remove Ads are kept");
  ok(Array.isArray(r.S.owned.fx) && r.S.equip.trail === 2 && Array.isArray(r.S.iapGranted), "new fields are filled in from the defaults");
  ok(!local.has(BAK), "a readable save makes no backup");
}

// 3. A corrupt save.
const corrupt1 = '{"level":42,"coins":9000,"removeAds":true,'; // cut off mid-write
{
  const local = new Map([[KEY, corrupt1]]);
  const r = boot(local);
  ok(!r.error, "boots with a corrupt save");
  ok(r.S.level === 1, "a corrupt save falls back to the default");
  ok(local.get(BAK) === corrupt1, "the raw corrupt save is kept under SAVE_BACKUP_KEY before anything overwrites it");

  // 4. Later the save is corrupt again: the first backup (the real progress) stays.
  local.set(KEY, "not json either");
  const r2 = boot(local);
  ok(!r2.error, "boots with a second corrupt save");
  ok(local.get(BAK) === corrupt1, "the first backup is never overwritten");
}

// 5. An old save (every field of the format before brief 017, none at its
//    default, no saveCount) loads with every field as before. Checked on
//    loadSave() itself, before boot-time systems (streak, visits) touch it.
ok(KEY === "orbitRush.save.v1", `SAVE_KEY is unchanged (${KEY})`);
{
  const old = {
    v: 1, level: 12, xpInLevel: 345, lifetimeXP: 98765, rebirths: 2, best: 77, lastRun: 31,
    runsPlayed: 140, ringsTotal: 4321, perfectsTotal: 987, deaths: 150, streak: 6, lastDay: "2026-12-1",
    missions: [{ t: "runs", n: 5, p: 2, xp: 60 }, { t: "score", n: 40, p: 0, xp: 120 }], missionSeed: 42,
    coins: 1234, removeAds: true, iapGranted: ["tok-a", "tok-b"],
    owned: { trail: [0, 3], skin: [0, 1], bg: [0, 2], sound: [0], fx: [0, 4] },
    equip: { trail: 3, skin: 1, bg: 2, sound: 0, fx: 4 },
    shopSeen: { trail: 4, skin: 2, bg: 3, sound: 1, fx: 5 },
    muted: true, lowFX: true, musicOn: false, lang: "es",
    crew: { sess: 9, last: 6, closes: 1, done: false },
  };
  const local = new Map();
  const r = boot(local);
  local.set(KEY, JSON.stringify(old));
  const loaded = r.run("loadSave()");
  const same = Object.keys(old).filter(k => JSON.stringify(loaded[k]) === JSON.stringify(old[k]));
  ok(same.length === Object.keys(old).length,
    `an old save with no counter loads with every field as before (${same.length}/${Object.keys(old).length} same${same.length < Object.keys(old).length ? "; differ: " + Object.keys(old).filter(k => !same.includes(k)).join(", ") : ""})`);
  ok(loaded.saveCount === 0, "…and its save counter counts as 0");
  const keys = Object.keys(loaded).filter(k => !(k in old));
  // 2026-12-18: LOOKS added `looks` (painted orb/world); an old save gets the default (classic look)
  // 2026-12-18 (5x5): `gift` (daily gift calendar) too
  // 2026-12-20 (clock guard): `lastDn`/`lastT`, the daily streak's day number and time, taken from `lastDay`
  ok(keys.length === 5 && ["saveCount", "looks", "gift", "lastDn", "lastT"].every(k => keys.includes(k)), `…and the only new fields are saveCount, looks, gift, lastDn and lastT (${keys.join(", ")})`);
  const dec2 = r.run("dayNum(new Date(2026,11,2,9).getTime())");
  ok(loaded.lastDn === dec2 - 1 && loaded.lastT === 0, `…an old lastDay becomes its day number (${loaded.lastDn}), so the next day still continues the streak`);
  ok(loaded.looks.skin === "" && loaded.looks.world === "" && loaded.looks.have.length === 0 && loaded.looks.peak >= 4 && loaded.gift.n === 0, "…and its looks are the classic default with starter unlocks and a fresh gift calendar");
  // and once booted on it, the first write keeps the progress and starts counting
  const r2 = boot(local);
  const stored = JSON.parse(local.get(KEY));
  ok(stored.best === 77 && stored.coins === 1234 && stored.lifetimeXP >= 98765 && stored.removeAds === true && stored.saveCount >= 1,
    "booting on the old save writes the same progress back with a save counter");
}

// Two tabs. Tab helpers: play a run to a death, land rings, read the live save.
const land = (t, perfect) => t.Game.capture(perfect ? 0 : t.Game.next.r * 0.999);
const die = t => { t.Game.state = "dying"; t.run("UI.gameOver()"); };
const live = t => t.run("S");
const stored = local => JSON.parse(local.get(KEY));

// 6. Tab B is open before tab A's run and never hears about the run (its
//    storage event is lost), then writes a settings change: A's progress survives.
{
  const local = new Map();
  const A = boot(local);
  const B = boot(local);                       // second tab, same save
  A.flushTimers(); B.flushTimers();
  A.fire("storage", { key: KEY, newValue: local.get(KEY) });   // A hears B open (B's boot write)
  A.Game.startRun();
  for (let i = 0; i < 12; i++) land(A, i % 2 === 0);
  die(A); A.flushTimers();
  const a = live(A), best = a.best, coins = a.coins, xp = a.lifetimeXP;
  ok(best > 0 && coins > 0, `tab A's run is saved (best ${best}, coins ${coins}, XP ${xp})`);
  B.run("S.lowFX=!S.lowFX; save();"); B.flushTimers();   // tap FX in the older tab
  const st = stored(local);
  ok(st.best === best && st.coins === coins && st.lifetimeXP === xp,
    `tab B's older copy didn't overwrite tab A's run (stored best ${st.best}/${best}, coins ${st.coins}/${coins}, XP ${st.lifetimeXP}/${xp})`);
  ok(live(B).best === best && live(B).coins === coins, "tab B reloaded the newer save instead of writing its own");
}

// 7. With the storage event (what a browser sends the other tab): B reloads
//    at once, redraws, and its own later change is written on top of A's run.
{
  const local = new Map();
  const A = boot(local);
  const B = boot(local);
  A.flushTimers(); B.flushTimers();
  A.fire("storage", { key: KEY, newValue: local.get(KEY) });
  A.Game.startRun();
  for (let i = 0; i < 9; i++) land(A, true);
  die(A); A.flushTimers();
  const best = live(A).best, coins = live(A).coins;
  B.fire("storage", { key: KEY, newValue: local.get(KEY) });
  ok(live(B).best === best && live(B).coins === coins, `the storage event reloads tab B's save (best ${live(B).best}/${best})`);
  const fx = !live(B).lowFX;
  B.run("S.lowFX=!S.lowFX; save();"); B.flushTimers();
  const st = stored(local);
  ok(st.lowFX === fx && st.best === best && st.coins === coins, "tab B's own change is then saved on top of tab A's run");
  // an unreadable or unrelated storage event changes nothing
  const before = JSON.stringify(live(A));
  A.fire("storage", { key: "something.else", newValue: "x" });
  ok(JSON.stringify(live(A)) === before, "a storage event for another key is ignored");
}

// 8. Tab A is mid-run when tab B writes (B had A's save, then bought coins):
//    A loads B's save and finishes the run on it: B's coins kept, run paid once.
{
  const local = new Map();
  const A = boot(local);
  const B = boot(local);
  A.flushTimers(); B.flushTimers();
  A.fire("storage", { key: KEY, newValue: local.get(KEY) });
  A.Game.startRun(); A.flushTimers();
  for (let i = 0; i < 10; i++) land(A, i % 3 === 0);
  A.flushTimers();
  B.fire("storage", { key: KEY, newValue: local.get(KEY) });
  const coins0 = live(B).coins;
  B.run("S.coins+=500; save();"); B.flushTimers();     // a coin pack bought in tab B
  A.fire("storage", { key: KEY, newValue: local.get(KEY) });
  ok(live(A).coins === coins0 + 500, "tab A, mid-run, loads tab B's newer save");
  for (let i = 0; i < 4; i++) land(A, true);
  die(A); A.flushTimers();
  const G = A.Game, runPay = Math.round(G.score * A.CONFIG.COINS_PER_SCORE) + G.runPerfects * A.CONFIG.COINS_COMBO_BONUS;
  const st = stored(local);
  ok(st.coins === coins0 + 500 + runPay, `the run is paid once onto the loaded save (stored ${st.coins}, want ${coins0 + 500 + runPay})`);
  ok(st.best === G.score, `…and its best is kept (${st.best})`);
}

// 9. A save that became unreadable before our write is backed up, not lost.
{
  const local = new Map();
  const A = boot(local);
  local.set(KEY, "{broken");
  A.run("save();"); A.flushTimers();
  ok(local.get(BAK) === "{broken", "an unreadable stored save is backed up before a write replaces it");
}

console.log(fails ? "SAVE TEST: FAIL" : "SAVE TEST: OK");
process.exit(fails ? 1 : 0);
