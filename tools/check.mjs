#!/usr/bin/env node
// Orbit Rush deterministic check. Run: bash tools/check.sh
// Fails (exit 1) on anything that would break the game; prints WARN for things to know about.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
let fails = 0, warns = 0;
const fail = m => { fails++; console.log("FAIL:", m); };
const warn = m => { warns++; console.log("WARN:", m); };
const ok = m => console.log("ok:", m);

// 1. Every inline script parses.
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (scripts.length === 0) fail("no inline <script> blocks found in www/index.html");
scripts.forEach((s, i) => { try { new vm.Script(s, { filename: `index.html#script${i + 1}` }); } catch (e) { fail(`script block ${i + 1} does not parse: ${e.message}`); } });
// All blocks share one global scope in the browser, so they must also parse together.
try { new vm.Script(scripts.join("\n;\n"), { filename: "index.html#all" }); ok(`${scripts.length} script blocks parse`); }
catch (e) { fail(`script blocks clash when joined (duplicate const?): ${e.message}`); }

// 2. CONFIG: every CONFIG.X the code reads is defined.
const cfgSrc = html.match(/const CONFIG\s*=\s*(\{[\s\S]*?\n\});/);
let CONFIG = null;
if (!cfgSrc) fail("CONFIG block not found");
else {
  try { CONFIG = vm.runInNewContext("(" + cfgSrc[1] + ")"); } catch (e) { fail("CONFIG block does not evaluate: " + e.message); }
}
if (CONFIG) {
  const used = new Set([...html.matchAll(/CONFIG\.([A-Z0-9_]+)/g)].map(m => m[1]));
  const missing = [...used].filter(k => !(k in CONFIG));
  missing.length ? missing.forEach(k => fail(`CONFIG.${k} is read but not defined`)) : ok(`${used.size} CONFIG keys read, all defined`);
  // ADMOB_APP_ID is read by scripts/set-ad-ids.js and kept in sync with the
  // manifest, not by the game code, so it's expected to be "unused" here.
  const unused = Object.keys(CONFIG).filter(k => !used.has(k) && k !== "ADMOB_APP_ID");
  if (unused.length) warn(`CONFIG keys defined but never read: ${unused.join(", ")}`);
}

// 3. STR: every tr("key") exists in English; report gaps in other languages.
const strSrc = html.match(/const STR\s*=\s*(\{[\s\S]*?\n\});/);
let STR = null;
if (!strSrc) fail("STR table not found");
else { try { STR = vm.runInNewContext("(" + strSrc[1] + ")"); } catch (e) { fail("STR table does not evaluate: " + e.message); } }
if (STR) {
  if (!STR.en) fail("STR.en missing");
  else {
    const code = html.replace(/\/\*[\s\S]*?\*\//g, "");
    const keys = new Set([...code.matchAll(/\btr\(\s*["']([A-Za-z0-9_.]+)["']\s*[,)]/g)].map(m => m[1]));
    const missing = [...keys].filter(k => !(k in STR.en));
    missing.length ? missing.forEach(k => fail(`tr("${k}") has no English text in STR.en`)) : ok(`${keys.size} tr() keys, all in STR.en`);
    // Static HTML text is filled by UI.applyLang() from data-i18n="key".
    const htmlKeys = new Set([...html.matchAll(/\bdata-i18n="([^"]+)"/g)].map(m => m[1]));
    const htmlMissing = [...htmlKeys].filter(k => !(k in STR.en));
    htmlMissing.length ? htmlMissing.forEach(k => fail(`data-i18n="${k}" has no English text in STR.en`)) : ok(`${htmlKeys.size} data-i18n keys, all in STR.en`);
    const listM = html.match(/LIST:\s*(\[[^\]]*\])/);
    const list = listM ? vm.runInNewContext(listM[1]) : [];
    for (const lang of list) {
      if (!STR[lang]) { fail(`Lang.LIST has "${lang}" but STR has no block for it`); continue; }
      const gaps = Object.keys(STR.en).filter(k => !(k in STR[lang]));
      if (gaps.length) warn(`${lang}: ${gaps.length} key(s) fall back to English: ${gaps.join(", ")}`);
    }
    // Keys built at runtime (tr("m_"+type)) can't be checked one by one; at least the family must exist.
    for (const pre of new Set([...code.matchAll(/\btr\(\s*["']([A-Za-z0-9_]+)["']\s*\+/g)].map(m => m[1])))
      Object.keys(STR.en).some(k => k.startsWith(pre)) ? ok(`dynamic tr("${pre}"+…) has English keys`) : fail(`tr("${pre}"+…) has no matching keys in STR.en`);
    ok(`languages: ${list.join(", ")}`);
  }
}

// 4. Release guard: report (not fail) while the game is pre-release.
if (CONFIG) {
  if (/ca-app-pub-3940256099942544/.test(JSON.stringify(CONFIG))) warn("AdMob IDs are Google's test IDs (fine before release; run scripts/set-ad-ids.js before the first Play upload)");
  if (CONFIG.ADS_TESTING_MODE) warn("ADS_TESTING_MODE is true");
}

// 5. Plugin API guards (ADR 0003). The plugins are pinned, so their event
// names and call shapes are fixed; a wrong name fails silently on device.
// All FAIL since brief 002 fixed the code (each was proven to catch the old code).
{
  // Every event name @capacitor-community/admob 7.2.0 emits (dist/esm/*/…-plugin-events.enum.d.ts).
  const ADMOB_V7_EVENTS = new Set([
    "bannerAdSizeChanged", "bannerAdLoaded", "bannerAdFailedToLoad", "bannerAdOpened", "bannerAdClosed", "bannerAdImpression",
    "interstitialAdLoaded", "interstitialAdFailedToLoad", "interstitialAdShowed", "interstitialAdFailedToShow", "interstitialAdDismissed",
    "onRewardedVideoAdLoaded", "onRewardedVideoAdFailedToLoad", "onRewardedVideoAdShowed", "onRewardedVideoAdFailedToShow",
    "onRewardedVideoAdDismissed", "onRewardedVideoAdReward",
    "onRewardedInterstitialAdLoaded", "onRewardedInterstitialAdFailedToLoad", "onRewardedInterstitialAdShowed",
    "onRewardedInterstitialAdFailedToShow", "onRewardedInterstitialAdDismissed", "onRewardedInterstitialAdReward",
    "consentInfoUpdate",
  ]);
  const listened = [...html.matchAll(/AdMob\.addListener\(\s*["']([^"']+)["']/g)].map(m => m[1]);
  const bad = listened.filter(e => !ADMOB_V7_EVENTS.has(e));
  bad.length ? fail(`AdMob listens for event(s) the pinned v7 plugin never emits: ${bad.join(", ")}`) : ok(`${listened.length} AdMob event names match v7`);

  // Every prepare*() needs its FailedToLoad listener, or one failed load
  // (offline at launch) leaves that format dead for the whole session.
  const PREPARE_FAIL_EVENT = {
    prepareInterstitial: "interstitialAdFailedToLoad",
    prepareRewardVideoAd: "onRewardedVideoAdFailedToLoad",
    prepareRewardInterstitialAd: "onRewardedInterstitialAdFailedToLoad",
  };
  const prepares = [...new Set([...html.matchAll(/AdMob\.(prepare[A-Za-z]*)\(/g)].map(m => m[1]))];
  for (const p of prepares) {
    const ev = PREPARE_FAIL_EVENT[p];
    if (!ev) fail(`AdMob.${p}() is not a known 7.2.0 prepare call (add it to PREPARE_FAIL_EVENT in check.mjs)`);
    else if (!listened.includes(ev)) fail(`AdMob.${p}() has no "${ev}" listener: a failed load is never retried`);
  }
  if (prepares.length) ok(`${prepares.length} AdMob prepare call(s), each with a FailedToLoad listener`);

  // @capgo/native-purchases 7.19.3 (brief 016): isConsumable:true makes the
  // plugin consume the token before purchaseProduct() resolves, so an app
  // killed in between charges the player and reconcile() can never pay it.
  // Coin packs are bought non-consumable, granted, then consumed by Billing.
  const billing = html.match(/const\s+Billing\s*=\s*\{([\s\S]*?)\n\};/);
  if (!billing) fail("Billing object not found");
  else if (/isConsumable\s*:\s*true/.test(billing[1])) fail("isConsumable:true is used in Billing: the plugin would consume a coin pack before the game grants it");
  else ok("Billing never asks the plugin to consume (isConsumable:true absent)");
  const coinBuy = html.match(/async\s+buyCoinPack\s*\([^)]*\)\s*\{([\s\S]*?)\n  \},/);
  if (!coinBuy) fail("Billing.buyCoinPack() not found");
  else {
    const body = coinBuy[1];
    const iBuy = body.indexOf("purchaseProduct("), iGrant = body.indexOf("grantPack("), iConsume = body.indexOf("consumePurchase(");
    if (iBuy < 0) fail("Billing.buyCoinPack purchaseProduct({...}) call not found");
    else if (iGrant < 0 || iConsume < 0 || !(iBuy < iGrant && iGrant < iConsume)) fail("buyCoinPack must call grantPack() before consumePurchase(): a pack consumed before it is granted can be lost");
    else ok("coin packs are granted before they are consumed");
  }
  // Brief 020 (review 019 F1): every consumePurchase( in Billing (buy and
  // boot/resume reconcile) waits for the grant to reach storage first:
  // `await this.saved()` earlier in the same method, after its grantPack(.
  // Text scan: comments blanked (newlines kept), a method starts at a
  // two-space-indented `name(...){` line.
  if (billing) {
    const start = html.indexOf(billing[0]);
    const src = billing[0].replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, c => c.replace(/[^\n]/g, " "));
    const lineAt = i => html.slice(0, start + i).split("\n").length;
    const methods = [...src.matchAll(/\n  (?:async\s+)?[A-Za-z_$][\w$]*\s*\([^)\n]*\)\s*\{/g)].map(m => m.index);
    let n = 0;
    for (const m of src.matchAll(/consumePurchase\(/g)) {
      n++;
      const from = Math.max(0, ...methods.filter(i => i < m.index));
      const before = src.slice(from, m.index);
      const iSaved = before.lastIndexOf("await this.saved()"), iGrant = before.lastIndexOf("grantPack(");
      if (iSaved < 0 || iSaved < iGrant) fail(`www/index.html:${lineAt(m.index)}: consumePurchase() in Billing without \`await this.saved()\` after the grant in the same method: a kill before the save loses a paid pack`);
    }
    if (n === 0) fail("no consumePurchase( found in Billing: update the save-before-consume rule in check.mjs");
    else ok(`${n} consumePurchase() call(s) in Billing each wait for the grant to be saved`);
  }
  // Remove Ads is non-consumable: consuming it would make it unrestorable.
  const raBuy = html.match(/async\s+buyRemoveAds\s*\([\s\S]*?\{[\s\S]*?purchaseProduct\(\s*\{([^}]*)\}/);
  if (raBuy && /isConsumable\s*:\s*true/.test(raBuy[1])) fail("Remove Ads is bought with isConsumable:true: it would be consumed and could never be restored");
  // restorePurchases() resolves to void in 7.x; owned items come from getPurchases().
  if (/=\s*await\s+NP\.restorePurchases\(\)/.test(html)) fail("Billing.restore reads the result of restorePurchases(), which returns nothing in native-purchases 7.x: Remove Ads can never be restored");
}

// 5b. Brief 020 (review 019 F3): a .screen is never centred with
// justify-content:center: when its content is taller than the space above
// the banner, the top is clipped out of reach (it centres with the
// ::before/::after auto-margin spacers instead). Checks every CSS rule whose
// selector targets a screen itself (.screen, #over, #over.screen…), not its children.
{
  const screenIds = [...html.matchAll(/<[a-z]+\s[^>]*\bclass="(?:[^"]*\s)?screen(?:\s[^"]*)?"[^>]*>/g)]
    .map(m => (m[0].match(/\bid="([^"]+)"/) || [])[1]).filter(Boolean);
  const targetsScreen = sel => {
    const last = sel.trim().split(/[\s>+~]+/).pop() || "";
    if (/::?(?:before|after)\b/.test(last)) return false;
    return /\.screen(?![\w-])/.test(last) || screenIds.some(id => new RegExp("#" + id + "(?![\\w-])").test(last));
  };
  let rules = 0, bad = 0;
  for (const st of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    const css = st[1].replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, " "));
    const base = st.index + st[0].indexOf(st[1]);
    for (const r of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!r[1].split(",").some(targetsScreen)) continue;
      rules++;
      const jc = r[2].match(/justify-content\s*:\s*center\b/);
      if (jc) { bad++; fail(`www/index.html:${html.slice(0, base + r.index + r[1].length + 1 + jc.index).split("\n").length}: justify-content:center on a .screen clips its top out of reach (keep flex-start and the centring spacers)`); }
    }
  }
  if (!rules) fail("no .screen CSS rule found: update the .screen centring rule in check.mjs");
  else if (!bad) ok(`${rules} .screen rule(s), none use justify-content:center`);
}

// 6. Old Android WebViews: structuredClone needs Chrome 98+. In loadSave() a
// ReferenceError there also hits the catch fallback, so the game can't boot.
if (/\bstructuredClone\(/.test(html)) fail("structuredClone() is used (needs WebView 98+; on older WebViews the save loader throws and the game doesn't start)");

// 7. One scoring function (review item 12): the perfect threshold (r × pf
// compared with a distance) may appear only in classifyShot(); the traffic
// light and capture() must call it, never copy it.
{
  const thresholds = html.match(/[<>]=?\s*[\w.]+\.r\s*\*\s*[\w.]+\.pf\b/g) || [];
  const cls = html.match(/function\s+classifyShot\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/);
  if (!cls) fail("classifyShot() not found: hit scoring must go through one function");
  else if (thresholds.length !== 1 || !cls[1].includes(thresholds[0])) fail(`the perfect threshold (…r*…pf) appears ${thresholds.length}× or outside classifyShot(): score through classifyShot() only`);
  if (!/predictRelease\s*\(\)\s*\{[\s\S]*?flightStep\([\s\S]*?classifyShot\(/.test(html)) fail("predictRelease() must run flightStep() and classifyShot(), the same code the real flight scores with");
}

// 8. Tuning lives in CONFIG (ADR 0002, review item 13): no numeric literals
// other than 0 and 1 in the difficulty, spawn, mission and daily-streak code.
// hash01(...) arguments are RNG salts, not tuning; 864e5 is one day in ms; π/180 converts degrees.
{
  const region = (from, to, after = "") => {
    const a = html.indexOf(from, after ? html.indexOf(after) : 0);
    const b = a < 0 ? -1 : html.indexOf(to, a + from.length);
    return a < 0 || b < 0 ? null : html.slice(a, b);
  };
  const regions = {
    "difficulty (perfectFrac…moveSpeed)": region("perfectFrac(n){", "makeRing("),
    "spawnNext()": region("spawnNext(){", "startRun(){"),
    "Missions.gen()/ensure()": region("gen(seed){", "save();", "const Missions"),
    "Progress.checkDaily()": region("checkDaily(){", "save();", "const Progress"),
    "Game.update() flight": region("}else{ // fly:", "// trail:"),
  };
  for (const [name, src] of Object.entries(regions)) {
    if (!src) { fail(`tuning check: couldn't find ${name}`); continue; }
    const code = src
      .replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")   // comments
      .replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, "\"\"")         // strings
      .replace(/hash01\([^)]*\)/g, "hash01()")                     // RNG salts
      .replace(/\b864e5\b/g, "")                                      // one day in ms
      .replace(/Math\.PI\s*\/\s*180\b/g, "");                          // degrees → radians
    const nums = [...code.matchAll(/(?<![\w.$])\d+(?:\.\d+)?(?:e\d+)?(?![\w.])/g)].map(m => m[0]).filter(n => +n !== 0 && +n !== 1);
    if (nums.length) fail(`tuning number(s) ${[...new Set(nums)].join(", ")} in ${name}: move them to CONFIG`);
  }
}

// 9. Every glossary entry names symbols that exist (review item 14): each
// `code` span in a GLOSSARY.md "In code" cell must appear in www/index.html.
// `X_*` matches any key starting X_; `a.b()` matches b; `Game.x` matches x.
// Matched against the script code only, with the STR table taken out (brief
// 011): otherwise an English word, an STR key or HTML markup ("streak",
// "paused") makes a renamed or deleted symbol look present.
{
  const code = scripts.join("\n").replace(/\nconst STR\s*=\s*\{[\s\S]*?\n\};\n/, "\n");
  if (code.length === scripts.join("\n").length) fail("glossary check: couldn't take the STR table out of the code");
  const gloss = fs.readFileSync(path.join(root, "GLOSSARY.md"), "utf8");
  const missing = [];
  for (const row of gloss.split("\n").filter(l => /^\|\s*\*\*/.test(l))) {
    const cell = row.split("|")[3] || "";
    for (const [, sym] of cell.matchAll(/`([^`]+)`/g)) {
      const name = sym.replace(/\(\)$/, "");
      const re = name.endsWith("_*") ? new RegExp("\\b" + name.slice(0, -1) + "\\w+")
        : new RegExp("\\b" + name.split(".").pop().replace(/[$]/g, "\\$") + "\\b");
      if (!re.test(code)) missing.push(sym);
    }
  }
  missing.length ? fail(`GLOSSARY.md names code that doesn't exist: ${missing.join(", ")}`) : ok("every glossary symbol exists in the code");
}

console.log(fails ? `CHECK: FAILED (${fails} fail, ${warns} warn)` : `CHECK: OK (${warns} warn)`);
process.exit(fails ? 1 : 0);
