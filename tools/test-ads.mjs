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
// Usage: node tools/test-ads.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

const tick = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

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
    prepareInterstitial: async () => { calls.push("prepareInterstitial"); setImmediate(() => emit("interstitialAdLoaded")); },
    showInterstitial: async () => { calls.push("showInterstitial"); setImmediate(() => emit("interstitialAdDismissed")); },
    prepareRewardVideoAd: async () => { calls.push("prepareRewardVideoAd"); setImmediate(() => emit("onRewardedVideoAdLoaded")); },
    showRewardVideoAd: call("showRewardVideoAd"),
  };
  return plugin;
}
const appListeners = {};
async function bootWith(consent) {
  const AdMob = fakeAdMob(consent);
  const Capacitor = {
    isNativePlatform: () => true,
    Plugins: { AdMob, App: { addListener: (ev, f) => { appListeners[ev] = f; return { remove() {} }; }, exitApp() {} } },
  };
  const g = boot(new Map(), { globals: { Capacitor } });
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

console.log(fails ? "ADS TEST: FAIL" : "ADS TEST: OK");
process.exit(fails ? 1 : 0);
