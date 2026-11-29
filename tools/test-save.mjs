#!/usr/bin/env node
// Brief 005: save loading test. Deterministic; no browser needed.
// Boots every inline <script> of www/index.html in a node vm context that has
// NO structuredClone (like an old Android WebView), once per scenario:
//   1. no save            → the game boots with the default save
//   2. a valid old save    → progress kept, new fields filled from defaults
//   3. a corrupt save      → the game boots, the raw save is kept under SAVE_BACKUP_KEY
//   4. corrupt again later → the first backup is not overwritten
// Usage: node tools/test-save.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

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

console.log(fails ? "SAVE TEST: FAIL" : "SAVE TEST: OK");
process.exit(fails ? 1 : 0);
