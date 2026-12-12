#!/usr/bin/env node
// Brief 008: ads policy test. Deterministic; no device needed.
// Boots the game with a fake Capacitor AdMob plugin (API as in the pinned
// @capacitor-community/admob 7.2.0 .d.ts: requestConsentInfo/showConsentForm
// return { status, isConsentFormAvailable, canRequestAds }) and checks:
//   · consent: nothing is initialized, shown or loaded unless canRequestAds;
//     a failed consent check retries and then starts ads (listeners once);
//     withdrawing consent in "Privacy & ad options" stops new requests
//   · cap: at most ADS_INTERSTITIAL_MAX_PER_SESSION interstitials a session
//   · hardware back on the game-over screen shows a pending interstitial,
//     like the Home button
//   · re-allowing consent brings ads back; the consent form never opens
//     during a run and a failed form isn't retried on a timer (review 011)
//   · (brief 018) the banner is hidden during a run (start, revive, resume)
//     and back on game over and home, with --banner-h in step; Remove Ads
//     and no consent mean no banner at all
//   · (brief 018) no interstitial before ADS_INTERSTITIAL_MIN_INTERVAL_S
//     from launch
//   · (brief 018) game-over CONTINUE / 2× XP follow the rewarded ad's state
//     (loaded, used, dismissed) while the game-over screen is up
//   · (brief 018) "Privacy & ad options" only when UMP says it's REQUIRED
// Usage: node tools/test-ads.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

const tick = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

// A stub document whose elements keep a real class list and `disabled`, and
// whose root style records CSS variables (--banner-h), so tests can read the UI.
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
function fakeDom() {
  const els = new Map(), vars = {};
  const el = id => {
    if (els.has(id)) return els.get(id);
    const cls = new Set(), e = stub();
    e.disabled = false;
    e.classList = {
      add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
      contains: c => cls.has(c),
      toggle: (c, on) => { on = on === undefined ? !cls.has(c) : !!on; on ? cls.add(c) : cls.delete(c); return on; },
    };
    els.set(id, e);
    return e;
  };
  const documentElement = stub();
  documentElement.style = Object.assign(stub(), { setProperty: (k, v) => { vars[k] = v; } });
  const document = Object.assign(stub(), { getElementById: el, createElement: () => stub(), addEventListener() {}, hidden: false, documentElement });
  return { document, el, vars, hidden: id => el(id).classList.contains("hidden") };
}

function fakeAdMob(consent) {
  const calls = [], listeners = {};
  const emit = (ev, data) => (listeners[ev] || []).forEach(f => f(data));
  const call = (name, ret) => async (opts) => { calls.push(name); return typeof ret === "function" ? ret(opts) : ret; };
  const plugin = {
    calls, listeners, emit, consent,
    requestConsentInfo: async () => { calls.push("requestConsentInfo"); if (consent.fail) throw new Error("offline"); return consent.info; },
    showConsentForm: async () => { calls.push("showConsentForm"); return consent.afterForm; },
    showPrivacyOptionsForm: async () => { calls.push("showPrivacyOptionsForm"); },
    initialize: call("initialize"),
    addListener: (ev, f) => { calls.push("addListener:" + ev); (listeners[ev] ||= []).push(f); return { remove() {} }; },
    showBanner: call("showBanner"), removeBanner: call("removeBanner"),
    hideBanner: call("hideBanner"), resumeBanner: call("resumeBanner"),
    prepareInterstitial: async () => { calls.push("prepareInterstitial"); setImmediate(() => emit("interstitialAdLoaded")); },
    showInterstitial: async () => { calls.push("showInterstitial"); setImmediate(() => emit("interstitialAdDismissed")); },
    prepareRewardVideoAd: async () => { calls.push("prepareRewardVideoAd"); if (!consent.holdRewarded) setImmediate(() => emit("onRewardedVideoAdLoaded")); },
    showRewardVideoAd: call("showRewardVideoAd"),
  };
  return plugin;
}
const appListeners = {};
// opts.dom: a fakeDom(); opts.clock: { now } drives Date.now() and new Date()
async function bootWith(consent, { dom, clock, native = true } = {}) {
  const AdMob = fakeAdMob(consent);
  const Capacitor = {
    isNativePlatform: () => native,
    Plugins: { AdMob, App: { addListener: (ev, f) => { appListeners[ev] = f; return { remove() {} }; }, exitApp() {} } },
  };
  const globals = { Capacitor };
  if (dom) globals.document = dom.document;
  if (clock) globals.Date = class extends Date {
    constructor(...a) { if (a.length) super(...a); else super(clock.now); }
    static now() { return clock.now; }
  };
  const g = boot(new Map(), { globals });
  if (g.error) throw g.error;
  await tick();
  return { g, AdMob, Ads: g.run("Ads") };
}
const count = (calls, name) => calls.filter(c => c === name).length;
const REQUESTS = ["initialize", "showBanner", "prepareInterstitial", "prepareRewardVideoAd"];

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// 1. Consent required, player declines: no ads at all.
{
  const { AdMob } = await bootWith({
    info: { status: "REQUIRED", isConsentFormAvailable: true, canRequestAds: false },
    afterForm: { status: "OBTAINED", isConsentFormAvailable: true, canRequestAds: false },
  });
  ok(count(AdMob.calls, "showConsentForm") === 1, "consent form shown when required");
  ok(REQUESTS.every(r => count(AdMob.calls, r) === 0), "canRequestAds false: nothing initialized, shown or loaded");
}

// 2. Consent obtained: ads start once.
let main;
{
  main = await bootWith({
    info: { status: "REQUIRED", isConsentFormAvailable: true, canRequestAds: false },
    afterForm: { status: "OBTAINED", isConsentFormAvailable: true, canRequestAds: true },
  });
  const c = main.AdMob.calls;
  ok(count(c, "initialize") === 1 && count(c, "showBanner") === 1, "canRequestAds after the form: SDK initialized, banner shown");
  ok(count(c, "prepareInterstitial") === 1 && count(c, "prepareRewardVideoAd") === 1, "…and interstitial + rewarded loaded");
}

// 3. Consent check fails (offline): no ads, then a retry starts them, listeners added once.
{
  const consent = { fail: true, info: { status: "NOT_REQUIRED", isConsentFormAvailable: false, canRequestAds: true } };
  const { g, AdMob } = await bootWith(consent);
  ok(REQUESTS.every(r => count(AdMob.calls, r) === 0), "consent check failed: no ads requested");
  consent.fail = false;
  g.flushTimers(); await tick();
  ok(count(AdMob.calls, "initialize") === 1 && count(AdMob.calls, "showBanner") === 1, "the consent retry succeeds and starts ads");
  g.flushTimers(); await tick();
  ok(count(AdMob.calls, "initialize") === 1 && count(AdMob.calls, "addListener:interstitialAdLoaded") === 1, "ads start once: one initialize, listeners added once");
}

// 4. Session cap: many eligible game overs, at most MAX interstitials.
{
  const { g, AdMob, Ads } = main;
  const { S, Game, CONFIG } = g;
  const max = CONFIG.ADS_INTERSTITIAL_MAX_PER_SESSION;
  ok(Number.isInteger(max) && max > 0, `CONFIG.ADS_INTERSTITIAL_MAX_PER_SESSION is set (${max})`);
  Game.revived = true; S.coins = 0;                    // no revive on offer → resolves at once
  for (let i = 0; i < max + 5; i++) {
    Ads.lastInterstitialAt = 0;                        // past the minimum interval
    S.deaths = CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS * (i + 1);
    Ads.rewardedLoaded = false;
    Ads.onGameOver(); await tick();
  }
  ok(count(AdMob.calls, "showInterstitial") === max, `interstitials capped at ${max} a session (got ${count(AdMob.calls, "showInterstitial")})`);
}

// 5. Hardware back on the game-over screen flushes a pending interstitial (like Home).
{
  const { g, AdMob, Ads } = await bootWith({ info: { status: "NOT_REQUIRED", isConsentFormAvailable: false, canRequestAds: true } });
  const { S, Game, CONFIG } = g;
  S.deaths = CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS; S.coins = 0;
  Ads.lastInterstitialAt = 0;                         // past the minimum interval (brief 018: it counts from launch)
  Game.revived = false;                               // ad continue on offer → interstitial waits
  Ads.onGameOver(); await tick();
  ok(Ads.interstitialPending && count(AdMob.calls, "showInterstitial") === 0, "interstitial waits while a revive is on offer");
  Game.state = "over";
  appListeners.backButton(); await tick();
  ok(count(AdMob.calls, "showInterstitial") === 1, "hardware back on the game-over screen shows it, like the Home button");
}

// 6. Withdrawing consent in "Privacy & ad options": banner down, nothing new loaded.
{
  const { g, AdMob, Ads } = main;
  AdMob.consent.info = { status: "OBTAINED", isConsentFormAvailable: true, canRequestAds: false };
  await Ads.showPrivacyOptions(); await tick();
  const before = count(AdMob.calls, "prepareInterstitial") + count(AdMob.calls, "prepareRewardVideoAd");
  Ads.prepInterstitial(); Ads.prepRewarded(); AdMob.emit("interstitialAdDismissed"); await tick();
  const after = count(AdMob.calls, "prepareInterstitial") + count(AdMob.calls, "prepareRewardVideoAd");
  ok(count(AdMob.calls, "removeBanner") >= 1, "consent withdrawn: banner removed");
  ok(after === before, "consent withdrawn: no new ads loaded");
}

// 7. Re-allowing consent in the same session brings ads back (review 011 #1).
{
  const { AdMob, Ads } = main;                         // consent was withdrawn in case 6
  const banners = count(AdMob.calls, "showBanner"), preps = count(AdMob.calls, "prepareInterstitial") + count(AdMob.calls, "prepareRewardVideoAd");
  AdMob.consent.info = { status: "OBTAINED", isConsentFormAvailable: true, canRequestAds: true };
  await Ads.showPrivacyOptions(); await tick();
  ok(count(AdMob.calls, "showBanner") === banners + 1, "consent given again: banner back without a restart");
  ok(count(AdMob.calls, "prepareInterstitial") + count(AdMob.calls, "prepareRewardVideoAd") >= preps + 2, "…and interstitial + rewarded reload");
  ok(count(AdMob.calls, "initialize") === 1, "…without initializing the SDK again");
}

// 8. Offline launch, then consent turns out to need the form mid-run (review 011 #2):
//    the form waits for the home / game-over screen; a failed form isn't retried on a timer.
{
  const consent = { fail: true, info: { status: "REQUIRED", isConsentFormAvailable: true, canRequestAds: false },
                    afterForm: { status: "OBTAINED", isConsentFormAvailable: true, canRequestAds: true } };
  const { g, AdMob, Ads } = await bootWith(consent);
  const { Game } = g;
  Game.startRun();                                     // playing
  consent.fail = false;
  g.flushTimers(); await tick();                       // consent retry fires mid-run
  ok(count(AdMob.calls, "showConsentForm") === 0, "consent form never opens during a run");
  ok(Ads.formPending && REQUESTS.every(r => count(AdMob.calls, r) === 0), "…it waits, and no ads are requested meanwhile");
  let form = 0;
  AdMob.showConsentForm = async () => { AdMob.calls.push("showConsentForm"); form++; throw new Error("form failed to load"); };
  Game.state = "over"; g.run('UI.showScreen("over")'); await tick();
  ok(form === 1, "on the game-over screen the waiting form opens");
  g.flushTimers(); await tick(); g.flushTimers(); await tick();
  ok(form === 1, "a form that failed to load isn't re-shown on a timer");
  AdMob.showConsentForm = async () => { AdMob.calls.push("showConsentForm"); form++; return consent.afterForm; };
  Game.state = "menu"; g.run('UI.showScreen("start")'); await tick();
  ok(form === 2 && count(AdMob.calls, "initialize") === 1 && count(AdMob.calls, "showBanner") === 1, "next home screen: form opens again, consent given, ads start");
}

const OK_INFO = { status: "NOT_REQUIRED", isConsentFormAvailable: false, canRequestAds: true, privacyOptionsRequirementStatus: "NOT_REQUIRED" };

// 9. Banner off during a run, back on game over and home (brief 018, review E3).
{
  const dom = fakeDom();
  const { g, AdMob, Ads } = await bootWith({ info: OK_INFO }, { dom });
  const { S, Game } = g;
  const n = name => count(AdMob.calls, name);
  AdMob.emit("bannerAdSizeChanged", { width: 320, height: 50 });
  ok(n("showBanner") === 1 && dom.vars["--banner-h"] === "50px", "home at launch: banner shown, its space reserved");
  Game.startRun(); await tick();
  ok(n("hideBanner") === 1 && dom.vars["--banner-h"] === "0px", "a run starts: banner hidden, its space given back at once");
  AdMob.emit("bannerAdSizeChanged", { width: 320, height: 50 }); await tick();
  ok(n("hideBanner") === 2 && dom.vars["--banner-h"] === "0px", "a banner that loads mid-run is hidden again, no space reserved");
  g.run("UI.pause()"); await tick();
  ok(n("resumeBanner") === 0, "paused: still no banner (the run is on screen)");
  g.run("UI.resume()"); await tick();
  ok(n("resumeBanner") === 0 && dom.vars["--banner-h"] === "0px", "resume from pause: no banner");
  g.run("UI.gameOver()"); await tick();
  ok(n("resumeBanner") === 1 && dom.vars["--banner-h"] === "50px", "game over: banner back, space reserved at once (no layout jump)");
  const hides = n("hideBanner");
  S.coins = 1e6; Game.coinRevive(); await tick();
  ok(Game.state === "playing" && n("hideBanner") === hides + 1 && dom.vars["--banner-h"] === "0px", "revive: banner hidden again");
  g.run("UI.gameOver()"); await tick();
  Ads.reviveDeclined(); g.run("UI.home()"); await tick();
  ok(n("resumeBanner") === 3 && dom.vars["--banner-h"] === "50px", "home: banner shown");
  ok(n("showBanner") === 1, "…the same banner resumed, never created twice");
  // Remove Ads: no banner on any later screen
  S.removeAds = true; await Ads.applyRemoveAds(); await tick();
  const before = n("showBanner") + n("resumeBanner");
  Game.startRun(); g.run("UI.gameOver()"); g.run("UI.home()"); await tick();
  ok(n("removeBanner") === 1 && n("showBanner") + n("resumeBanner") === before && dom.vars["--banner-h"] === "0px", "Remove Ads: banner gone and never back on game over or home");
}
{
  const { g, AdMob } = await bootWith({
    info: { status: "REQUIRED", isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: "REQUIRED" },
    afterForm: { status: "OBTAINED", canRequestAds: false, privacyOptionsRequirementStatus: "REQUIRED" },
  });
  const { Game } = g;
  Game.startRun(); g.run("UI.gameOver()"); g.run("UI.home()"); await tick();
  ok(["showBanner", "resumeBanner", "hideBanner"].every(c => count(AdMob.calls, c) === 0), "no consent: no banner calls on run, game over or home");
}

// 10. First-minute grace: the interval counts from launch (brief 018, review E6).
{
  const clock = { now: Date.UTC(2026, 11, 12, 6, 0, 0) };
  const { g, AdMob, Ads } = await bootWith({ info: OK_INFO }, { clock });
  const { S, Game, CONFIG } = g;
  const gap = CONFIG.ADS_INTERSTITIAL_MIN_INTERVAL_S * 1000;
  Game.revived = true; S.coins = 0; Ads.rewardedLoaded = false;   // no revive on offer → resolves at once
  for (const t of [5000, gap / 2, gap - 1000]) {
    clock.now += t - (clock.now - Date.UTC(2026, 11, 12, 6, 0, 0));
    S.deaths += CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS - (S.deaths % CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS);
    Ads.onGameOver(); await tick();
  }
  ok(count(AdMob.calls, "showInterstitial") === 0, `no interstitial in the first ${CONFIG.ADS_INTERSTITIAL_MIN_INTERVAL_S} s after launch, even on cadence deaths`);
  clock.now = Date.UTC(2026, 11, 12, 6, 0, 0) + gap + 1000;
  S.deaths += CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS;
  Ads.onGameOver(); await tick();
  ok(count(AdMob.calls, "showInterstitial") === 1, "after the gap from launch the cadence death shows one");
}

// 11. Game-over ad buttons follow the rewarded ad (brief 018, brief 012 #2).
{
  const dom = fakeDom();
  const consent = { info: OK_INFO, holdRewarded: true };
  const { g, AdMob, Ads } = await bootWith(consent, { dom });
  const { S, Game } = g;
  const cont = () => !dom.hidden("btn-continue"), dbl = () => !dom.el("btn-doublexp").disabled;
  Game.startRun(); Game.runXPGained = 40; S.coins = 0;
  g.run("UI.gameOver()"); await tick();
  ok(!cont() && !dbl(), "die before the rewarded ad loads: CONTINUE hidden, 2× XP off");
  AdMob.emit("onRewardedVideoAdLoaded"); await tick();
  ok(cont() && dbl(), "the ad loads on the game-over screen: CONTINUE shows, 2× XP on");
  Ads.rewardDoubleXP(); await tick();
  AdMob.emit("onRewardedVideoAdReward"); await tick();
  ok(!dbl(), "2× XP taken: 2× XP off");
  AdMob.emit("onRewardedVideoAdDismissed"); await tick();
  ok(!cont(), "…and CONTINUE hidden while the next ad loads (a tap would do nothing)");
  AdMob.emit("onRewardedVideoAdLoaded"); await tick();
  ok(cont() && !dbl(), "next ad loaded: CONTINUE back, 2× XP stays used (once per run)");
  AdMob.emit("onRewardedVideoAdFailedToLoad", { code: 3 }); await tick();
  ok(!cont(), "the ad fails to load: CONTINUE hidden");
  Ads.retryReset("rewarded");
  Game.startRun(); dom.el("btn-continue").classList.add("hidden");
  AdMob.emit("onRewardedVideoAdLoaded"); await tick();
  ok(!cont(), "during a run the buttons aren't touched (game-over screen only)");
}

// 12. "Privacy & ad options" only where a privacy form is required (brief 018, 30 Nov #6).
{
  for (const [status, shown] of [["REQUIRED", true], ["NOT_REQUIRED", false], ["UNKNOWN", false]]) {
    const dom = fakeDom();
    await bootWith({ info: { ...OK_INFO, privacyOptionsRequirementStatus: status } }, { dom });
    ok(!dom.hidden("btn-privacy") === shown, `privacy entry point ${status}: button ${shown ? "shown" : "hidden"}`);
  }
  const dom = fakeDom();
  await bootWith({ info: OK_INFO }, { dom, native: false });
  ok(dom.hidden("btn-privacy"), "web build (no plugin): button hidden as before");
}

console.log(fails ? "ADS TEST: FAIL" : "ADS TEST: OK");
process.exit(fails ? 1 : 0);
