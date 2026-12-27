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
  // 2026-12-21 (save v2, planets + shooters): the retired shape orb (skin 1) is refunded once: v, coins, owned.skin
  // and equip.skin are the four fields the v1 → v2 step changes; everything else loads exactly as before
  const V2 = ["v", "coins", "owned", "equip"];
  const same = Object.keys(old).filter(k => V2.includes(k) || JSON.stringify(loaded[k]) === JSON.stringify(old[k]));
  ok(loaded.v === 2 && loaded.coins === 1234 + r.run("shapeRefund(1)") && loaded.owned.skin.join() === "0" && loaded.equip.skin === 0 &&
    JSON.stringify({ ...loaded.owned, skin: [0, 1] }) === JSON.stringify(old.owned) && JSON.stringify({ ...loaded.equip, skin: 1 }) === JSON.stringify(old.equip),
    "…the v1 → v2 step: shape orb 1 refunded (coins up by its price), Classic worn, every other owned and worn item kept");
  ok(same.length === Object.keys(old).length,
    `an old save with no counter loads with every field as before (${same.length}/${Object.keys(old).length} same${same.length < Object.keys(old).length ? "; differ: " + Object.keys(old).filter(k => !same.includes(k)).join(", ") : ""})`);
  ok(loaded.saveCount === 0, "…and its save counter counts as 0");
  const keys = Object.keys(loaded).filter(k => !(k in old));
  // 2026-12-18: LOOKS added `looks` (painted orb/world); an old save gets the default (classic look)
  // 2026-12-18 (5x5): `gift` (daily gift calendar) too
  // 2026-12-20 (clock guard): `lastDn`/`lastT`, the daily streak's day number and time, taken from `lastDay`
  // 2026-12-20 (Daily Orbit): `daily`, today's counted try (additive; an old save gets the default: today's try open)
  // 2026-12-21 (save v2): `refund`, the one-time refund record for retired shape orbs
  ok(keys.length === 7 && ["saveCount", "looks", "gift", "lastDn", "lastT", "daily", "refund"].every(k => keys.includes(k)), `…and the only new fields are saveCount, looks, gift, lastDn, lastT, daily and refund (${keys.join(", ")})`);
  ok(JSON.stringify(loaded.daily) === JSON.stringify({day:-1,t:0,score:0,combo:1,tier:0,perf:0,rings:0,best:0}), "…and an old save's daily is the safe default");
  const dec2 = r.run("dayNum(new Date(2026,11,2,9).getTime())");
  ok(loaded.lastDn === dec2 - 1 && loaded.lastT === 0, `…an old lastDay becomes its day number (${loaded.lastDn}), so the next day still continues the streak`);
  ok(loaded.looks.skin === "" && loaded.looks.world === "" && loaded.looks.have.length === 0 && loaded.looks.peak >= 4 && loaded.gift.n === 0, "…and its looks are the classic default with starter unlocks and a fresh gift calendar");
  // Reopen as the owner. A blocked second tab must not migrate the save.
  r.run("Session.release()");
  const r2 = boot(local);
  const stored = JSON.parse(local.get(KEY));
  ok(stored.best === 77 && stored.coins === 1234 + r.run("shapeRefund(1)") && stored.v === 2 && stored.lifetimeXP >= 98765 && stored.removeAds === true && stored.saveCount >= 1,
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
  B.run("Session.takeOver()");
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
  B.run("Session.takeOver(); S.coins+=500; save();"); B.flushTimers();     // a coin pack bought in tab B
  A.fire("storage", { key: KEY, newValue: local.get(KEY) });
  ok(live(A).coins === coins0 + 500, "tab A, mid-run, loads tab B's newer save");
  A.run("Session.takeOver()");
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

// 10. One equipped orb and one equipped world (2026-12-20, Looks is the one picker). No migration: the save
//     keeps its fields and what is worn is derived the way the renderer draws it, so every save keeps the
//     look its player sees, and main (before Looks) still reads a save written by this build.
{
  const mainShaped = {
    v: 1, level: 9, coins: 800, lifetimeXP: 20000,
    owned: { trail: [0, 3], skin: [0, 1, 4], bg: [0, 2], sound: [0], fx: [0] },
    equip: { trail: 3, skin: 4, bg: 2, sound: 0, fx: 0 },
  };
  const local = new Map([[KEY, JSON.stringify(mainShaped)]]);
  const r = boot(local);
  ok(!r.error && r.run('Looks.worn("skin")') === "s:0" && r.run('Looks.worn("world")') === "s:2" && r.S.looks.ownTrail === false,
    "a save from main wears its shop world (s:2); its retired shape orb falls back to Classic (v2)");
  ok(r.run("UI.trailColor()") === r.run("trailItem(3).c"), "…and its shop trail colour");
  // PR #10 shape: a painted orb and world worn over owned shop items
  const pr10 = { ...mainShaped, looks: { skin: "aurora", world: "magenta_gold", have: [], peak: 60 } };
  const l2 = new Map([[KEY, JSON.stringify(pr10)]]);
  const r2 = boot(l2);
  ok(r2.run('Looks.worn("skin")') === "p:aurora" && r2.run('Looks.worn("world")') === "p:magenta_gold", "a PR #10 save wears its painted orb and world (painted wins, as drawn)");
  ok(r2.run('Looks.wear("skin","s:1")') === false && r2.S.looks.skin === "aurora" && r2.S.equip.skin === 0,
    "a retired shape orb can't be worn any more, even one the save owned (v2)");
  ok(r2.run('Looks.wear("skin","s:0")') === true && r2.S.looks.skin === "" && r2.run('Looks.worn("skin")') === "s:0", "wearing Classic takes the painted shooter off: one shooter worn");
  ok(r2.run('Looks.wear("world","s:2")') === true && r2.S.looks.world === "" && r2.run('Looks.worn("world")') === "s:2", "…and the same for worlds");
  ok(r2.run('Looks.wear("skin","s:200")') === false && r2.run('Looks.worn("skin")') === "s:0", "a shop orb the player neither owns nor has reached can't be worn");
  r2.run('Looks.wear("skin","p:lava_magma"); S.looks.ownTrail=true; Looks.wear("world","p:indigo_cyan");');
  ok(r2.S.equip.skin === 0 && r2.S.owned.bg.join() === "0,2" && r2.S.looks.ownTrail === false,
    "wearing a painted look keeps every shop item owned; a painted world brings back its own trail");
  // a painted id a later build dropped: the shop orb shows, and Looks marks that one
  const l3 = new Map([[KEY, JSON.stringify({ ...pr10, looks: { skin: "rose_pearl", world: "black_marble_gold", have: [], peak: 9 } })]]);
  const r3 = boot(l3);
  ok(r3.run('Looks.worn("skin")') === "s:0" && r3.run('Looks.worn("world")') === "s:2", "a dropped painted id wears Classic / the shop world, as the game draws");
  // round trip + rollback: a save written by this build loads in main's code (when git has main)
  r2.run("save();"); r2.flushTimers();
  const written = JSON.parse(l2.get(KEY));
  ok(written.looks.ownTrail === false && written.equip.skin === 0 && written.looks.skin === "lava_magma" && written.v === 2, "the written save keeps both fields and the new trail flag");
  let mainFile = null;
  try {
    const { execSync } = await import("node:child_process");
    const os = await import("node:os"), fs = await import("node:fs"), path = await import("node:path");
    const html = execSync("git show origin/main:www/index.html", { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 });
    mainFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "or-main-")), "index.html"); fs.writeFileSync(mainFile, html);
  } catch { console.log("rollback check skipped: no origin/main in git"); }
  if (mainFile) {
    const lm = new Map([[KEY, l2.get(KEY)]]);
    const rm = bootGame(lm, { file: mainFile });
    ok(!rm.error && rm.S.equip.skin === 0 && rm.S.owned.bg.join() === "0,2" && rm.S.coins === written.coins && rm.S.v === 2 && rm.S.looks.skin === "lava_magma",
      `rolling back to main: main loads this build's v2 save (keeps v2), shop items and coins kept${rm.error ? " (threw: " + rm.error.message + ")" : ""}`);
  }
}

// 11. One unlock rule (2026-12-20, or/looks-unify): every tier (trails, sounds, effects, the older orbs/worlds)
//     opens at a player level, mapped from its old lifetime-XP threshold so it never opens later than before;
//     nothing a save owned or had unlocked is lost, and nothing about the save's shape changes.
{
  const r = boot(new Map());
  // the mapping: reaching tierLevel(i) never needs more XP than the old threshold, for every tier
  const later = r.run("(()=>{ const o=[]; for(let i=1;i<=300;i++) if(xpToReach(tierLevel(i))>unlockCost(i)||tierLevel(i)<tierLevel(i-1)) o.push(i); return o; })()");
  ok(later.length === 0, `tier level never needs more XP than the old XP tier, tiers 1-300${later.length ? " (late: " + later.join() + ")" : ""}`);
  // a player who never reborn, at every level 1..80 with exactly the XP that level took: at least as many tiers open as before
  const fewer = r.run(`(()=>{ const o=[]; for(let L=1;L<=80;L++){ S.level=L; S.looks.peak=L; S.lifetimeXP=xpToReach(L)+xpForLevel(L)-1;
      let old=0; while(unlockCost(old+1)<=S.lifetimeXP) old++; if(unlockedCount()<old+1) o.push(L); } return o; })()`);
  ok(fewer.length === 0, `at every level 1-80 at least the old XP tiers are open${fewer.length ? " (fewer at " + fewer.join() + ")" : ""}`);
  ok(r.run("tierLevel(1)") === 3 && r.run("tierLevel(2)") === 4 && r.run("tierLevel(10)") === 12, "tier 1 at level 3, tier 2 at level 4, tier 10 at level 12");
}
{
  // an old save (main shape, XP tiers): a rebirth player at level 2 with 60,000 lifetime XP, items bought and worn
  const old = {
    v: 1, level: 2, rebirths: 1, coins: 900, lifetimeXP: 60000,
    owned: { trail: [0, 3, 9], skin: [0, 5], bg: [0, 2], sound: [0, 1], fx: [0, 4] },
    equip: { trail: 9, skin: 5, bg: 2, sound: 1, fx: 4 },
  };
  const local = new Map([[KEY, JSON.stringify(old)]]);
  const r = boot(local);
  const oldOpen = r.run("(()=>{ let i=0; while(unlockCost(i+1)<=60000) i++; return i; })()");
  const lost = r.run(`(()=>{ const o=[]; for(const c of SHOP_CATS) for(let i=0;i<=${oldOpen};i++) if(!tierHas(c,i)) o.push(c+i);
      for(const c of SHOP_CATS) for(const i of ${JSON.stringify(old.owned)}[c]) if(!tierHas(c,i)) o.push(c+i); return o; })()`);
  ok(!r.error && lost.length === 0, `old XP-tier save: every tier it had unlocked (0-${oldOpen}) and every item it owned is still usable${lost.length ? " (lost " + lost.join() + ")" : ""}`);
  ok(JSON.stringify(r.S.equip) === JSON.stringify({ ...old.equip, skin: 0 }) && r.S.coins === 900 + r.run("shapeRefund(5)") && r.run('Looks.worn("skin")') === "s:0" && r.run('Looks.worn("world")') === "s:2",
    "…it wears exactly what it wore, except the retired shape orb (Classic now, its price refunded)");
  ok(Object.keys(old.owned).every(c => c === "skin" || old.owned[c].every(i => r.S.owned[c].includes(i))), "…owned lists only ever grow (shape orbs retired)");
  // wearing a tier opened by level writes it into owned[], so main (before this) still wears it after a rollback
  const t = r.run("unlockedCount()-1");
  r.run(`UI.useTier("trail",${t}); UI.useTier("skin",${t});`); r.flushTimers();
  ok(r.S.equip.trail === t && r.S.owned.trail.includes(t) && r.S.equip.skin === 0 && !r.S.owned.skin.includes(t), `wearing an opened tier (${t}) records it as owned; shape orbs can't be worn (v2)`);
  let mainFile = null;
  try {
    const { execSync } = await import("node:child_process");
    const os = await import("node:os"), fs = await import("node:fs"), path = await import("node:path");
    const html = execSync("git show origin/main:www/index.html", { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 });
    mainFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "or-main-")), "index.html"); fs.writeFileSync(mainFile, html);
  } catch { console.log("rollback check skipped: no origin/main in git"); }
  if (mainFile) {
    const rm = bootGame(new Map([[KEY, local.get(KEY)]]), { file: mainFile });
    ok(!rm.error && rm.S.equip.trail === t && rm.S.equip.skin === 0 && rm.S.coins === r.S.coins,
      `rolling back to main: main wears the level-opened tiers this build wore, coins kept${rm.error ? " (threw: " + rm.error.message + ")" : ""}`);
  }
}

console.log(fails ? "SAVE TEST: FAIL" : "SAVE TEST: OK");
process.exit(fails ? 1 : 0);
