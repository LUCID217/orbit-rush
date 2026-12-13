// Brief 021 step 7: drive the web build in Chromium with web ads in test mode.
// Google's host is not reachable from this sandbox, so the adsbygoogle.js
// request is answered with a stand-in that follows the Ad Placement API
// (adConfig onReady; adBreak beforeReward(showAdFn) / beforeAd / adViewed /
// afterAd / adBreakDone) and draws a labelled overlay where Google's mock ad
// would be. Everything else is the real page.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = "/home/claude/orbit-rush";
const out = path.join(root, "_reports/2026-12-14-021");
fs.mkdirSync(out, { recursive: true });

const FAKE = `(()=>{
  const log=window.__adLog=[];
  const me=document.currentScript;
  window.__scriptAttrs={src:me&&me.src,test:me&&me.getAttribute("data-adbreak-test"),client:me&&me.getAttribute("data-ad-client"),hint:me&&me.getAttribute("data-ad-frequency-hint"),co:me&&me.crossOrigin};
  function overlay(label,onClose){
    const d=document.createElement("div");
    d.id="fake-ad";
    d.style.cssText="position:fixed;inset:0;z-index:99999;background:#222;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font:16px sans-serif;text-align:center;padding:16px";
    d.innerHTML="<div style='border:2px dashed #fc0;padding:24px'><b>TEST AD</b><br>"+label+"<br><small>(stand-in for Google's data-adbreak-test mock ad)</small></div><button id='fake-ad-close' style='margin-top:20px;padding:12px 24px;font-size:16px'>Close ad</button>";
    document.body.appendChild(d);
    d.querySelector("button").onclick=()=>{d.remove();onClose();};
  }
  function handle(o){
    if(!o.type){ log.push("adConfig "+JSON.stringify({sound:o.sound,preload:o.preloadAdBreaks})); o.onReady&&setTimeout(o.onReady,50); return; }
    log.push("adBreak "+o.type+" "+o.name);
    const done=st=>{log.push("done "+o.type+" "+st); o.adBreakDone&&o.adBreakDone({breakType:o.type,breakName:o.name,breakStatus:st});};
    if(o.type==="reward"){
      o.beforeReward&&o.beforeReward(()=>{ o.beforeAd&&o.beforeAd(); overlay("Rewarded ("+o.name+")",()=>{ o.adViewed&&o.adViewed(); o.afterAd&&o.afterAd(); done("viewed"); }); });
      return;
    }
    setTimeout(()=>{ o.beforeAd&&o.beforeAd(); overlay("Interstitial ("+o.name+")",()=>{ o.afterAd&&o.afterAd(); done("viewed"); }); },300);
  }
  const q=window.adsbygoogle||[];
  window.adsbygoogle={push:handle};
  q.forEach(handle);
})();`;


// land k rings (tap when the game's own traffic light says the release lands), then miss
async function autoplay(page, k) {
  await page.evaluate(k => new Promise(res => {
    let landed = 0, wait = 0;
    const step = () => {
      if (Game.state === "over") return res();
      if (Game.state === "playing" && Game.dot.mode === "orbit") {
        if (wait > 0) wait--;
        else if (landed >= k || Game.predictRelease() !== "miss") { Game.onTap(); landed++; wait = 30; }
      }
      requestAnimationFrame(step);
    };
    step();
  }), k);
}
const browser = await chromium.launch();
const results = [];
for (const [w, h] of [[360, 640], [412, 915]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/pagead/js/adsbygoogle.js*", r => r.fulfill({ status: 200, contentType: "application/javascript", body: FAKE }));
  await page.goto(pathToFileURL(path.join(root, "www/index.html")).href);
  const ev = s => page.evaluate(s);
  const shot = async n => page.screenshot({ path: path.join(out, `${n}-${w}x${h}.png`) });
  await page.waitForTimeout(9000);          // WEB_ADS_CONSENT_WAIT_S: no consent message here, test mode goes on
  const r = { size: `${w}x${h}`, attrs: await ev("window.__scriptAttrs") };
  await shot("01-home");
  // play a run and die (tap at a fixed rhythm until the run ends)
  await page.click("#btn-play", { force: true });
  await autoplay(page, 3);
  await page.waitForTimeout(800);
  r.overState = await ev("Game.state");
  r.buttons = await ev(`({cont:!document.getElementById("btn-continue").classList.contains("hidden"),dbl:!document.getElementById("btn-doublexp").classList.contains("hidden")&&!document.getElementById("btn-doublexp").disabled})`);
  await shot("02-gameover-reward-offered");
  // 2× XP
  const xp0 = await ev("S.lifetimeXP");
  await page.click("#btn-doublexp", { force: true });
  await page.waitForTimeout(300);
  await shot("03-rewarded-ad-2xxp");
  await page.click("#fake-ad-close", { force: true });
  await page.waitForTimeout(500);
  r.doubleXP = { before: xp0, after: await ev("S.lifetimeXP"), used: await ev("Game.doubleXPUsed") };
  await shot("04-after-2xxp");
  // revive by ad
  await page.click("#btn-continue", { force: true });
  await page.waitForTimeout(300);
  await page.click("#fake-ad-close", { force: true });
  await page.waitForTimeout(400);
  r.revive = { state: await ev("Game.state"), revived: await ev("Game.revived") };
  await shot("05-after-ad-continue");
  // die again; this death is a cadence death past the grace (test shortcut: launch moved 61 s back)
  await ev("Ads.lastInterstitialAt-=61000; S.deaths=CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS-1; S.coins=0;");
  await autoplay(page, 3);
  await page.waitForTimeout(800);
  r.pending = await ev("Ads.interstitialPending");
  await shot("06-interstitial-at-gameover");
  await page.click("#btn-retry", { force: true });
  await page.waitForTimeout(800);
  r.interstitial = { overlay: await page.$("#fake-ad") !== null, state: await ev("Game.state"), shown: await ev("Ads.interstitialsShown") };
  await page.click("#fake-ad-close", { force: true });
  await page.waitForTimeout(400);
  r.afterInterstitial = await ev("Game.state");
  await shot("07-gameover-after-interstitial");
  r.log = await ev("window.__adLog");
  r.errors = errors;
  results.push(r);
  await page.close();
}
// blocked script: same page, adsbygoogle.js aborted
{
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/pagead/js/adsbygoogle.js*", r => r.abort("blockedbyclient"));
  await page.goto(pathToFileURL(path.join(root, "www/index.html")).href);
  await page.waitForTimeout(9000);
  await page.click("#btn-play", { force: true });
  for (let i = 0; i < 60 && (await page.evaluate("Game.state")) !== "over"; i++) { await page.mouse.click(180, 320); await page.waitForTimeout(700); }
  await page.waitForTimeout(800);
  await page.click("#btn-retry", { force: true });
  await page.waitForTimeout(300);
  results.push({ blocked: true, blockedFlag: await page.evaluate("Ads.web.blocked"), stateAfterRetry: await page.evaluate("Game.state"), errors });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
