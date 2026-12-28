#!/usr/bin/env node
// Brief 021: web ads (AdSense H5 Games Ads, Ad Placement API). Deterministic.
// Boots the game (tools/boot-game.mjs) as the browser build with a fake
// `adsbygoogle` queue standing in for Google's script: the game's own shim
// `adBreak = adConfig = o => adsbygoogle.push(o)` pushes into it, and the fake
// answers like the API reference (beforeReward(showAdFn) only when a reward
// is on offer, adViewed / adDismissed, afterAd, adBreakDone({breakStatus})).
// It proves:
//   · no ad call (adConfig / adBreak) before Google's consent message says
//     consent data is ready; live mode with no consent message: never
//   · interstitial ("next") keeps the death cadence, first-minute grace and
//     ADS_INTERSTITIAL_MAX_PER_SESSION; one that opens over a run pauses it
//   · rewarded ("reward") is granted once, only in adViewed (never in
//     beforeReward or on dismiss); buttons show only while a reward is offered
//   · audio off in beforeAd, back in afterAd
//   · no fill and a blocked script leave the game playable
//   · the app (Capacitor native) never loads the AdSense script
// Brief 023: the fake answers on a LATER tick by default (Google's SDK works
// through iframes), with a 250 ms case; an open reward offer is marked
// "ignored" when another break is asked for. Adds:
//   · F1: the interstitial never fires over an unused ad continue while the
//     reward request is still waiting for an answer
//   · F3: an offer "ignored" by the interstitial is asked for again (2× XP kept)
//   · shipped off (CONFIG.WEB_ADS_ENABLED false): no Google script, no adConfig/adBreak
// The other cases boot a temp copy with WEB_ADS_ENABLED switched on.
// Usage: node tools/test-web-ads.mjs [path/to/index.html]   (exit 1 on failure)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { boot } from "./boot-game.mjs";

const SRC = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "www/index.html");
const ON_RE = /WEB_ADS_ENABLED:\s*(true|false)/;
// a temp copy of the game with web ads switched on (the shipped file has them off)
const ON_FILE = (() => {
  const html = fs.readFileSync(SRC, "utf8");
  if ((html.match(new RegExp(ON_RE, "g")) || []).length !== 1) throw new Error("WEB_ADS_ENABLED not found exactly once in CONFIG");
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "web-ads-")), "index.html");
  fs.writeFileSync(f, html.replace(ON_RE, "WEB_ADS_ENABLED: true"));
  return f;
})();

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// A stub DOM whose elements keep a real class list, `disabled` and attributes,
// and whose <head> records appended scripts.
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
  const els = new Map(), scripts = [];
  const mk = () => {
    const cls = new Set(), attrs = {}, e = stub();
    e.disabled = false; e.attrs = attrs;
    e.setAttribute = (k, v) => { attrs[k] = String(v); };
    e.classList = {
      add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
      contains: c => cls.has(c),
      toggle: (c, on) => { on = on === undefined ? !cls.has(c) : !!on; on ? cls.add(c) : cls.delete(c); return on; },
    };
    return e;
  };
  const el = id => { if (!els.has(id)) els.set(id, mk()); return els.get(id); };
  const head = Object.assign(stub(), { appendChild: s => { if (s.rel !== "preload") scripts.push(s); return s; } });
  const document = Object.assign(stub(), {
    getElementById: el, createElement: () => mk(), addEventListener() {}, hidden: false, head,
  });
  return { document, el, scripts, hidden: id => el(id).classList.contains("hidden") };
}

// Fake Ad Placement API. mode: "fill" | "nofill"; reward outcome: "viewed" | "dismissed".
// rewardDelay: ms before the reward request is answered (beforeReward or no fill);
// 0 = the next tick (still async). Nothing answers until api.advance()/settle().
function fakeApi() {
  const api = { pushes: [], configs: [], breaks: [], mode: "fill", outcome: "viewed", audio: [], deferNext: false, pendingNext: null,
    rewardDelay: 0, now: 0, queue: [], open: [] };
  const done = (o, st) => o.adBreakDone?.({ breakType: o.type, breakName: o.name, breakFormat: o.type === "reward" ? "reward" : "interstitial", breakStatus: st });
  api.later = (ms, f) => api.queue.push({ at: api.now + ms, f });
  api.advance = ms => {
    const end = api.now + ms;
    for (;;) {
      const due = api.queue.filter(q => q.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      api.queue.splice(api.queue.indexOf(due), 1); api.now = Math.max(api.now, due.at); due.f();
    }
    api.now = end;
  };
  api.settle = () => api.advance(10000);
  api.push = o => {
    api.pushes.push(o);
    if (!o.type) { api.configs.push(o); if (o.onReady) o.onReady(); return; }
    // a new break replaces any reward offer still open: that one is "ignored"
    for (const r of api.open.splice(0)) done(r, "ignored");
    api.breaks.push(o);
    if (o.type === "reward") {
      api.open.push(o);
      const mode = api.mode;
      api.later(api.rewardDelay, () => {
        if (!api.open.includes(o)) return;                   // already ignored
        if (mode === "nofill") { api.open.splice(api.open.indexOf(o), 1); return done(o, "noAdPreloaded"); }
        // showAdFn plays the ad: beforeAd → adViewed|adDismissed → afterAd → adBreakDone
        o.beforeReward?.(() => {
          if (!api.open.includes(o)) return;
          api.open.splice(api.open.indexOf(o), 1);
          o.beforeAd?.(); api.audio.push(api.audioState());
          if (api.outcome === "viewed") o.adViewed?.(); else o.adDismissed?.();
          o.afterAd?.(); api.audio.push(api.audioState());
          done(o, api.outcome);
        });
      });
      return;
    }
    if (api.mode === "nofill") return done(o, "noAdPreloaded");
    const play = () => { o.beforeAd?.(); api.audio.push(api.audioState()); o.afterAd?.(); api.audio.push(api.audioState()); done(o, "viewed"); };
    if (api.deferNext) api.pendingNext = play; else play();
  };
  return api;
}

// Boot the browser build. native: a Capacitor app with a fake AdMob instead.
function bootWeb({ native = false, clock, enabled = true } = {}) {
  const dom = fakeDom(), api = fakeApi(), timers = [];
  const audio = { suspends: 0, resumes: 0 };
  api.audioState = () => audio.state;
  const globals = {
    document: dom.document,
    adsbygoogle: api,                  // the game keeps an existing adsbygoogle (`|| []`)
    setTimeout: f => { timers.push(f); return timers.length; },
  };
  if (clock) globals.Date = class extends Date {
    constructor(...a) { if (a.length) super(...a); else super(clock.now); }
    static now() { return clock.now; }
  };
  if (native) {
    const noop = async () => {};
    globals.Capacitor = { isNativePlatform: () => true, Plugins: { AdMob: {
      requestConsentInfo: async () => ({ status: "NOT_REQUIRED", canRequestAds: true }), initialize: noop, addListener: () => ({ remove() {} }),
      showBanner: noop, hideBanner: noop, resumeBanner: noop, removeBanner: noop, prepareInterstitial: noop, prepareRewardVideoAd: noop,
    } } };
  }
  const g = boot(new Map(), { globals, file: enabled ? ON_FILE : SRC });
  if (g.error) throw g.error;
  const Ads = g.run("Ads");
  // watch the game's audio context through Audio2 (a fake context)
  const actx = stub();                // "do anything" context, with a real running/suspended state
  Object.defineProperty(audio, "state", { get: () => actx.state, set: v => { actx.state = v; } });
  actx.state = "running";
  actx.suspend = () => { actx.state = "suspended"; audio.suspends++; };
  actx.resume = () => { actx.state = "running"; audio.resumes++; };
  g.run("Audio2").ctx = actx;
  const runTimers = () => { while (timers.length) { const f = timers.shift(); try { f(); } catch {} } };
  const consentReady = () => { for (const q of g.ctx.googlefc?.callbackQueue || []) q.CONSENT_DATA_READY?.(); };
  return { g, dom, api, Ads, audio, runTimers, consentReady };
}
const breaksOf = (api, type) => api.breaks.filter(b => b.type === type);
const adsenseScripts = dom => dom.scripts.filter(s => /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/.test(s.src || ""));

// 1. The browser build loads Google's script (test mode, placeholder client), and asks for nothing before consent.
{
  const { g, dom, api, Ads, consentReady } = bootWeb();
  const { Game, S, CONFIG } = g;
  const sc = adsenseScripts(dom);
  ok(sc.length === 1, "browser build: the AdSense script is loaded once");
  ok(sc[0] && sc[0].src.includes("client=" + CONFIG.WEB_ADS_CLIENT) && sc[0].attrs["data-ad-client"] === CONFIG.WEB_ADS_CLIENT && sc[0].crossOrigin === "anonymous",
    "…with ?client=, data-ad-client and crossorigin as in Google's snippet");
  ok(CONFIG.WEB_ADS_TEST === true && sc[0]?.attrs["data-adbreak-test"] === "on", "…in test mode (data-adbreak-test=\"on\")");
  ok(/^ca-pub-0+$/.test(CONFIG.WEB_ADS_CLIENT), "WEB_ADS_CLIENT is still the placeholder (agents never enter real IDs)");
  Game.startRun(); g.run("UI.gameOver()");
  S.deaths = CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS * 3; Ads.lastInterstitialAt = 0; Ads.onGameOver(); Ads.reviveDeclined();
  ok(api.pushes.length === 0, "before the consent message is ready: no adConfig, no adBreak (got " + api.pushes.length + ")");
  consentReady();
  ok(api.configs.length === 1 && api.configs[0].sound === "on", "consent data ready: adConfig once, sound on");
  // sound follows the game's mute
  S.muted = true; Ads.onSound();                   // what the sound button calls after toggling S.muted
  ok(api.configs.at(-1).sound === "off", "muting the game tells the API sound is off");
  S.muted = false;
}
{
  const { g, api, runTimers } = bootWeb();
  g.CONFIG.WEB_ADS_TEST = false;                    // live mode
  runTimers();                                      // consent wait runs out, no consent message
  g.Game.startRun(); g.run("UI.gameOver()"); g.run("Ads.reviveDeclined()");
  ok(api.pushes.length === 0, "live mode with no consent message: no ad calls at all");
}
{
  const { g, api, runTimers } = bootWeb();
  runTimers();                                      // test mode, no consent message: mock ads go on
  ok(api.configs.length === 1, "test mode with no consent message: mock ads configured after the wait");
}

// 2. Interstitial: death cadence, first-minute grace, session cap; never over a live run.
{
  const t0 = Date.UTC(2026, 11, 14, 6, 0, 0), clock = { now: t0 };
  const { g, api, Ads, consentReady } = bootWeb({ clock });
  const { S, Game, CONFIG } = g;
  consentReady();
  const N = CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS, gap = CONFIG.ADS_INTERSTITIAL_MIN_INTERVAL_S * 1000, max = CONFIG.ADS_INTERSTITIAL_MAX_PER_SESSION;
  api.mode = "nofill";                              // no reward on offer: the revive gate resolves at once
  const shown = () => api.breaks.filter(b => b.type === "next").length;
  const death = () => { Game.revived = true; S.coins = 0; Game.state = "over"; Ads.onGameOver(); };
  S.deaths = N; clock.now = t0 + gap / 2; death();
  ok(shown() === 0, `no interstitial in the first ${CONFIG.ADS_INTERSTITIAL_MIN_INTERVAL_S} s after launch`);
  api.mode = "fill";
  S.deaths = N + 1; clock.now = t0 + gap + 1000; death();
  ok(shown() === 0, "off-cadence death: no interstitial");
  let shows = 0;
  for (let i = 0; i < max + 4; i++) {
    clock.now += gap + 1000; S.deaths = N * (i + 2);
    api.breaks.length = 0; death(); shows += shown();
  }
  ok(shows === max, `interstitials capped at ${max} a session (got ${shows})`);
  ok(Ads.interstitialsShown === max, "…counted when an ad actually opens (beforeAd)");
}
{
  const clock = { now: Date.UTC(2026, 11, 14, 6, 0, 0) };
  const { g, api, Ads, audio, consentReady } = bootWeb({ clock });
  const { S, Game, CONFIG } = g;
  consentReady();
  clock.now += CONFIG.ADS_INTERSTITIAL_MIN_INTERVAL_S * 1000 + 1000;
  S.deaths = CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS - 1; S.coins = 0;   // UI.gameOver counts this death
  Game.startRun(); g.run("UI.gameOver()"); api.settle();
  ok(Ads.interstitialPending && breaksOf(api, "next").length === 0, "a reward on offer: the interstitial waits for the revive decision");
  api.deferNext = true;
  Ads.reviveDeclined(); Game.startRun();            // Retry: the run starts before the ad opens
  ok(Game.state === "playing", "Retry starts the next run");
  api.audio.length = 0;
  api.pendingNext?.();                              // the API opens the ad now
  ok(Game.state === "paused", "an interstitial that opens over the new run pauses it (no ad over live play)");
  ok(api.audio[0] === "suspended", "game audio off in beforeAd");
  ok(api.audio[1] === "suspended" && Game.state === "paused", "…and left off after the ad while the run is paused (Resume brings it back)");
  g.run("UI.resume()");
  ok(audio.state === "running" && Game.state === "playing", "Resume: run and audio back");
}

// 3. Rewarded: buttons only while offered, granted once and only in adViewed.
{
  const { g, dom, api, Ads, audio, consentReady } = bootWeb();
  const { S, Game } = g;
  consentReady();
  const cont = () => !dom.hidden("btn-continue"), dbl = () => !dom.hidden("btn-doublexp") && !dom.el("btn-doublexp").disabled;
  api.mode = "nofill";
  Game.startRun(); Game.runXPGained = 40; g.run("UI.gameOver()");
  ok(!cont() && !dbl(), "reward request not answered yet: CONTINUE and 2× XP hidden");
  api.settle();
  ok(!cont() && !dbl(), "no reward on offer (no fill): CONTINUE and 2× XP hidden");
  ok(Game.state === "over" && typeof Game.startRun === "function", "…game over screen still up and playable");
  api.mode = "fill";
  Game.startRun(); Game.runXPGained = 40; g.run("UI.gameOver()"); api.settle();
  ok(cont() && dbl(), "reward on offer (beforeReward, a later tick): CONTINUE and 2× XP show");
  const xp0 = S.lifetimeXP;
  ok(!Game.doubleXPUsed && Ads.pendingReward === null, "beforeReward alone grants nothing");
  api.outcome = "dismissed";
  Ads.rewardDoubleXP(); api.settle();
  ok(S.lifetimeXP === xp0 && !Game.doubleXPUsed, "ad dismissed before the end: no reward");
  ok(dbl(), "…a new offer brings 2× XP back");
  api.outcome = "viewed"; audio.state = "running"; api.audio.length = 0;
  Ads.rewardDoubleXP(); api.settle();
  ok(Game.doubleXPUsed && S.lifetimeXP > xp0, "ad viewed: 2× XP granted (adViewed)");
  ok(api.audio[0] === "suspended" && api.audio[1] === "running", "audio off during the rewarded ad, back after");
  const xp1 = S.lifetimeXP;
  Ads.rewardDoubleXP();
  ok(S.lifetimeXP === xp1, "2× XP once per run");
  ok(cont() && !dbl(), "CONTINUE still on offer; 2× XP used");
  Ads.rewardContinue();
  ok(Game.state === "playing" && Game.revived, "ad continue viewed: the run continues");
  g.run("UI.gameOver()");
  ok(!cont(), "second death in the run: no ad continue (once per run)");
  // a stale offer's late callbacks change nothing
  const stale = breaksOf(api, "reward")[0];
  stale.adViewed?.();
  ok(Game.state === "over", "a stale offer can't revive (pendingReward cleared)");
}

// 3b. F1 (review 022): the answer to the reward request comes late (250 ms).
// Cadence death after the first minute, ad continue unused, coins short of a
// coin revive. The interstitial must not fire over the ad continue.
function cadenceDeath({ revived = false, mode = "fill" } = {}) {
  const clock = { now: Date.UTC(2026, 11, 14, 6, 0, 0) };
  const w = bootWeb({ clock });
  const { g, api, consentReady } = w;
  const { S, Game, CONFIG } = g;
  consentReady();
  clock.now += CONFIG.ADS_INTERSTITIAL_MIN_INTERVAL_S * 1000 + 1000;
  S.deaths = CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS - 1; S.coins = 0;   // UI.gameOver counts this death
  api.rewardDelay = 250; api.mode = mode;
  Game.startRun(); Game.runXPGained = 40; Game.revived = revived; g.run("UI.gameOver()");
  return w;
}
{
  const { g, dom, api, Ads } = cadenceDeath();
  const { Game } = g;
  ok(breaksOf(api, "next").length === 0, "F1: reward request still waiting at game over: no interstitial yet");
  api.advance(250);
  ok(!dom.hidden("btn-continue") && breaksOf(api, "next").length === 0, "F1: beforeReward at 250 ms: CONTINUE shows, interstitial still held");
  ok(Ads.interstitialPending, "F1: …the interstitial waits for Retry / Home");
  Ads.reviveDeclined();
  ok(breaksOf(api, "next").length === 1, "F1: Retry / Home: the held interstitial plays then");
  ok(Game.state === "over", "…on the game-over screen it was asked for");
}
{
  const { api, Ads } = cadenceDeath({ mode: "nofill" });
  ok(breaksOf(api, "next").length === 0, "F1: no answer yet: interstitial held");
  api.advance(250);
  ok(breaksOf(api, "next").length === 1 && !Ads.interstitialPending, "F1: request ends with no offer (no fill): the held interstitial plays at once");
}

// 3c. F3: ad continue already used (no revive on offer): the interstitial
// plays at once, the open offer is marked "ignored", and is asked for again.
{
  const { g, dom, api } = cadenceDeath({ revived: true });
  const { Game } = g;
  ok(breaksOf(api, "next").length === 1, "F3: no revive on offer: the interstitial plays at game over");
  ok(breaksOf(api, "reward").length === 2, "F3: the offer it replaced (\"ignored\") is asked for again");
  api.settle();
  ok(!dom.hidden("btn-doublexp") && !dom.el("btn-doublexp").disabled, "F3: 2× XP is offered after the interstitial");
  ok(dom.hidden("btn-continue") && Game.revived, "…and no second ad continue");
  ok(breaksOf(api, "reward").length === 2, "F3: asked again once, not in a loop");
}

// 4. Blocked script / no API at all: the game goes on, no buttons.
{
  const { g, dom, Ads, consentReady } = bootWeb();
  const { Game } = g;
  g.ctx.adsbygoogle = [];                          // what an ad blocker leaves: the bare queue
  adsenseScripts(dom)[0].onerror?.();
  consentReady();
  Game.startRun(); Game.runXPGained = 40; g.run("UI.gameOver()");
  ok(dom.hidden("btn-continue") && dom.hidden("btn-doublexp"), "blocked script: no reward buttons");
  Ads.reviveDeclined(); Game.startRun();
  ok(Game.state === "playing", "blocked script: Retry starts a run as normal");
  ok(Ads.web.blocked && !Ads.webReady(), "…and web ads stay off");
}

// 5. The app (Capacitor native): never the AdSense script, never adBreak.
{
  const { g, dom, api, consentReady } = bootWeb({ native: true });
  consentReady();
  g.Game.startRun(); g.run("UI.gameOver()"); g.run("Ads.reviveDeclined()");
  ok(adsenseScripts(dom).length === 0, "Capacitor app: the AdSense script is never loaded");
  ok(api.pushes.length === 0, "Capacitor app: no adConfig / adBreak");
}

// 6. Shipped off (brief 023): the real file has WEB_ADS_ENABLED false.
{
  const { g, dom, api, runTimers, consentReady } = bootWeb({ enabled: false });
  ok(g.CONFIG.WEB_ADS_ENABLED === false, "shipped file: CONFIG.WEB_ADS_ENABLED is false");
  ok(g.CONFIG.WEB_ADS_TEST === true && /^ca-pub-0+$/.test(g.CONFIG.WEB_ADS_CLIENT), "…test mode kept, placeholder publisher ID kept");
  runTimers(); consentReady();
  g.Game.startRun(); g.Game.runXPGained = 40; g.run("UI.gameOver()"); g.run("Ads.reviveDeclined()"); api.settle();
  g.Game.startRun(); g.run("UI.gameOver()"); g.run("Ads.rewardDoubleXP()");
  ok(dom.scripts.length === 0 && adsenseScripts(dom).length === 0, "web ads off: Google's script is never loaded");
  ok(api.pushes.length === 0, "web ads off: no adConfig / adBreak (got " + api.pushes.length + ")");
  ok(typeof g.ctx.adBreak !== "function" && typeof g.ctx.adConfig !== "function", "web ads off: the adBreak / adConfig shim is never set up");
}

console.log(fails ? "WEB ADS TEST: FAIL" : "WEB ADS TEST: OK");
process.exit(fails ? 1 : 0);
