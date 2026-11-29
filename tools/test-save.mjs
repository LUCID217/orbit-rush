#!/usr/bin/env node
// Brief 005: save loading test. Deterministic; no browser needed.
// Boots every inline <script> of www/index.html in a node vm context that has
// NO structuredClone (like an old Android WebView), once per scenario:
//   1. no save            → the game boots with the default save
//   2. a valid old save    → progress kept, new fields filled from defaults
//   3. a corrupt save      → the game boots, the raw save is kept under SAVE_BACKUP_KEY
//   4. corrupt again later → the first backup is not overwritten
// Usage: node tools/test-save.mjs [path/to/index.html]   (exit 1 on failure)
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = process.argv[2] || path.join(root, "www/index.html");
const html = fs.readFileSync(file, "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);

// "Do anything" stub for the DOM, canvas and audio (same idea as test-revive.mjs).
function stub() {
  const store = {};
  const fn = function () { return stub(); };
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === "then") return undefined;
      if (k in store) return store[k];
      return (store[k] = stub());
    },
    set(t, k, v) { store[k] = v; return true; },
    has() { return true; },
  });
}

// Boots the game against `local` (a Map standing in for localStorage).
// Returns { S, CONFIG, error }; error is set if the scripts threw.
function boot(local) {
  const timers = [];
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    JSON, Date, Map, Set, Promise, Object, Array, Number, String, Symbol, Error, Math,
    // deliberately no structuredClone
    localStorage: { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) },
    document: Object.assign(stub(), { getElementById: () => stub(), createElement: () => stub(), addEventListener() {}, hidden: false }),
    navigator: { language: "en-US", languages: ["en-US"], vibrate() {}, sendBeacon: () => true },
    location: { protocol: "file:", search: "", hostname: "", href: "file:///index.html" },
    performance: { now: () => 0 },
    requestAnimationFrame() {}, cancelAnimationFrame() {},
    setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    fetch: () => Promise.resolve({}),
    addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    devicePixelRatio: 1, innerWidth: 480, innerHeight: 800,
    URLSearchParams,
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  try {
    vm.runInContext(scripts.join("\n;\n") + "\n;globalThis.__T={S:()=>S,CONFIG,DEFAULT_SAVE};", ctx, { filename: "index.html" });
  } catch (e) {
    return { error: e };
  }
  for (let i = 0; i < timers.length && i < 1000; i++) { try { timers[i](); } catch {} } // flush save()
  return { S: ctx.__T.S(), CONFIG: ctx.__T.CONFIG, DEFAULT_SAVE: ctx.__T.DEFAULT_SAVE };
}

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
