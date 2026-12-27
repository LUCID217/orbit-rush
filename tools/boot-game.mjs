// Shared by the node tests: boots every inline <script> of www/index.html in a
// node vm with stub DOM / localStorage / canvas. Deterministic (seeded Math.random).
// boot(local, {file, structuredClone, seed, globals}) → { Game, S, CONFIG, DEFAULT_SAVE, flushTimers, run, fire, ctx } or { error }.
// Two boots sharing one `local` Map are two tabs on one save. fire(type, event, "window"|"document")
// calls the game's own listeners (resize, storage, pagehide, visibilitychange); ctx is the global object.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export function loadScripts(file = path.join(root, "www/index.html")) {
  const html = fs.readFileSync(file, "utf8");
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
}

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
export function boot(local = new Map(), { file, structuredClone: sc = false, seed = 12345, globals = {}, denyStorage = false } = {}) {
  const scripts = loadScripts(file);
  let s = seed;
  const rng = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; };
  const timers = [];
  const listeners = { window: {}, document: {} };
  const listen = where => (type, f) => { (listeners[where][type] ||= []).push(f); };
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    JSON, Date, Map, Set, Promise, Object, Array, Number, String, Symbol, Error,
    Math: Object.assign(Object.create(Math), { random: rng }),
    localStorage: { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) },
    document: Object.assign(stub(), { getElementById: () => stub(), createElement: () => stub(), addEventListener: listen("document"), hidden: false }),
    navigator: { language: "en-US", languages: ["en-US"], vibrate() {}, sendBeacon: () => true },
    location: { protocol: "file:", search: "", hostname: "", href: "file:///index.html" },
    performance: { now: () => 0 },
    requestAnimationFrame() {}, cancelAnimationFrame() {},
    setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    fetch: () => Promise.resolve({}),
    addEventListener: listen("window"), matchMedia: () => ({ matches: false, addEventListener() {} }),
    devicePixelRatio: 1, innerWidth: 480, innerHeight: 800,
    URLSearchParams,
  };
  if (sc) ctx.structuredClone = structuredClone;  // old WebViews (< 98) have none
  Object.assign(ctx, globals);                     // e.g. a fake window.Capacitor
  ctx.window = ctx; ctx.globalThis = ctx;
  if (denyStorage) Object.defineProperty(ctx, "localStorage", { get() { throw Error("Storage denied"); } });
  vm.createContext(ctx);
  try {
    vm.runInContext(scripts.join("\n;\n") + "\n;globalThis.__T={Game,S:()=>S,CONFIG,DEFAULT_SAVE};", ctx, { filename: "index.html" });
  } catch (e) {
    return { error: e };
  }
  const flushTimers = () => { while (timers.length) { const f = timers.shift(); try { f(); } catch {} } };
  flushTimers(); // run save()
  const fire = (type, ev = {}, where = "window") => { for (const f of listeners[where][type] || []) f(ev); };
  return { Game: ctx.__T.Game, S: ctx.__T.S(), CONFIG: ctx.__T.CONFIG, DEFAULT_SAVE: ctx.__T.DEFAULT_SAVE, flushTimers,
    run: code => vm.runInContext(code, ctx),  // evaluate in the game's scope (tests only)
    fire, ctx };
}

