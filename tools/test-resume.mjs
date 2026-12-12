#!/usr/bin/env node
// Brief 017 (brief 012 #1): coming back to the game counts as opening it.
// Boots the game on day 1 with a fake clock and a fake Capacitor (App +
// NativePurchases, API as in the pinned @capacitor/app 7.1.2 and
// @capgo/native-purchases 7.19.3), then resumes it the way a phone does:
//   1. day 2, page visible again   → streak 2, the daily XP once
//   2. a second resume the same day → nothing changes
//   3. day 3, appStateChange isActive:true (native resume) → streak 3, daily XP once
//   4. every resume runs the silent purchase check: a coin pack whose payment
//      cleared while the game was in the background is paid once, silently
// Usage: node tools/test-resume.mjs [path/to/index.html]   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const tick = () => new Promise(res => setTimeout(res, 0));
// Let a resume's purchase check finish (Billing waits a timer tick for the save before each consume, brief 016).
const settle = async () => { for (let i = 0; i < 6; i++) { g.flushTimers(); await tick(); } };

// A clock the test moves: noon local time on 10 Dec 2026, then a day at a time.
let now = new Date(2026, 11, 10, 12, 0, 0).getTime();
class FakeDate extends Date {
  constructor(...a) { if (a.length) super(...a); else super(now); }
  static now() { return now; }
}
const nextDay = () => { now += 864e5; };

// Fake plugins. getPurchases returns whatever the store says right now.
let purchases = [], getPurchasesCalls = 0;
const NativePurchases = {
  getProducts: async () => ({ products: [] }),
  getPurchases: async () => { getPurchasesCalls++; return { purchases: purchases.slice() }; },
  consumePurchase: async () => { throw new Error("consume failed"); },   // the token stays: still paid once
};
const appListeners = {};
const Capacitor = {
  isNativePlatform: () => true,
  Plugins: { NativePurchases, App: { addListener: (ev, f) => { (appListeners[ev] ||= []).push(f); return Promise.resolve({ remove() {} }); }, exitApp() {} } },
};
const appState = isActive => { for (const f of appListeners.appStateChange || []) f({ isActive }); };

const g = boot(new Map(), { globals: { Date: FakeDate, Capacitor }, file: process.argv[2] });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
await settle();
const S = () => g.run("S"), CONFIG = g.CONFIG;
const toasts = [];
g.ctx.__toasts = toasts;
g.run("const __t=UI.toast.bind(UI); UI.toast=(txt,big)=>{ globalThis.__toasts.push(String(txt)); return __t(txt,big); }");
const visible = () => { g.ctx.document.hidden = true; g.fire("visibilitychange", {}, "document"); g.ctx.document.hidden = false; g.fire("visibilitychange", {}, "document"); };
const dailyXP = n => CONFIG.STREAK_DAILY_XP * Math.min(n, CONFIG.STREAK_DAILY_CAP);

ok(S().streak === 1, `day 1 boot: streak 1 (got ${S().streak})`);
const checks0 = getPurchasesCalls;
ok(checks0 >= 1, "boot runs the purchase check");

// 1. Day 2, the page becomes visible again (the app was only backgrounded).
nextDay();
const pack = CONFIG.IAP_COIN_PACKS[0];
purchases = [{ productIdentifier: pack.productId, purchaseState: "1", purchaseToken: "tok-cleared" }]; // cleared while away
let xp = S().lifetimeXP, coins = S().coins;
visible(); await settle();
ok(S().streak === 2, `day 2 resume: streak 2 (got ${S().streak})`);
const gained = S().lifetimeXP - xp;
ok(gained === dailyXP(2), `day 2 resume: the daily XP once (+${gained}, want ${dailyXP(2)})`);
ok(getPurchasesCalls > checks0, "a resume runs the purchase check");
ok(S().coins === coins + pack.coins, `…and pays a coin pack that cleared while away (+${S().coins - coins}, want ${pack.coins})`);
ok(!toasts.some(t => t.includes(String(pack.coins))), "…silently (no coin toast)");

// 2. A second resume the same day: nothing changes, the pack isn't paid again.
const snap = JSON.stringify({ streak: S().streak, xp: S().lifetimeXP, lvl: S().level, day: S().lastDay, coins: S().coins });
const checks1 = getPurchasesCalls;
visible(); await settle();
ok(JSON.stringify({ streak: S().streak, xp: S().lifetimeXP, lvl: S().level, day: S().lastDay, coins: S().coins }) === snap,
  "a second resume the same day changes nothing (streak, XP, coins)");
ok(getPurchasesCalls > checks1, "…though it still checks purchases");

// 3. Day 3, native resume (App appStateChange isActive:true, @capacitor/app 7.1.2).
nextDay();
xp = S().lifetimeXP;
appState(false); appState(true); await settle();
ok(S().streak === 3, `day 3 native resume: streak 3 (got ${S().streak})`);
ok(S().lifetimeXP - xp === dailyXP(3), `…and the daily XP once (+${S().lifetimeXP - xp}, want ${dailyXP(3)})`);
xp = S().lifetimeXP;
appState(true); visible(); await settle();          // Android sends both; same day → nothing
ok(S().streak === 3 && S().lifetimeXP === xp, "appStateChange and visibilitychange together count once");
ok(S().coins === coins + pack.coins, "the cleared pack is still paid exactly once");

console.log(fails ? "RESUME TEST: FAIL" : "RESUME TEST: OK");
process.exit(fails ? 1 : 0);
