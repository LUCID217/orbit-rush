// Review 022 probe: real page in Chromium, adsbygoogle.js answered by a stand-in.
// REWARD_DELAY: ms before beforeReward fires (0 = same tick, like tools/test-web-ads.mjs).
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = "/home/claude/orbit-rush", out = path.join(root, "_reports/2026-12-14-022");
const url = pathToFileURL(path.join(root, "www/index.html")).href;
const fake = delay => `(()=>{const log=window.__adLog=[];
 function handle(o){ if(!o.type){log.push("adConfig@"+Math.round(performance.now()));o.onReady&&setTimeout(o.onReady,30);return;}
  log.push("adBreak "+o.type+"@"+Math.round(performance.now()));
  const done=st=>{log.push("done "+o.type+" "+st);o.adBreakDone&&o.adBreakDone({breakType:o.type,breakStatus:st});};
  if(window.__nofill){done("noAdPreloaded");return;}
  if(o.type==="reward"){ const f=()=>{ if(o.__dead)return; o.beforeReward&&o.beforeReward(()=>{o.beforeAd&&o.beforeAd();o.adViewed&&o.adViewed();o.afterAd&&o.afterAd();done("viewed");}); };
    window.__lastReward=o; ${delay}?setTimeout(f,${delay}):f(); return; }
  // a "next" break while a reward offer is open marks that offer ignored (per Google's adBreak reference)
  if(window.__lastReward&&!window.__lastReward.__dead){const r=window.__lastReward;r.__dead=true;log.push("done reward ignored");r.adBreakDone&&r.adBreakDone({breakType:"reward",breakStatus:"ignored"});}
  o.beforeAd&&o.beforeAd(); log.push("INTERSTITIAL SHOWN state="+Game.state); o.afterAd&&o.afterAd(); done("viewed"); }
 const q=window.adsbygoogle||[]; window.adsbygoogle={push:handle}; q.forEach(handle);})();`;
async function die(page){ await page.evaluate(()=>new Promise(res=>{const s=()=>{if(Game.state==="over")return res(); if(Game.state==="playing"&&Game.dot.mode==="orbit"&&Game.predictRelease()==="miss")Game.onTap(); requestAnimationFrame(s);};s();})); await page.waitForTimeout(900); }
const vis = id => `(()=>{const e=document.getElementById("${id}");return !e.classList.contains("hidden")&&!e.disabled})()`;
const browser = await chromium.launch(); const res = {};
for (const [w,h] of [[360,640],[412,915]]) for (const delay of [0,250]) {
  const page = await browser.newPage({ viewport:{width:w,height:h} }); const errors=[], reqs=[];
  page.on("pageerror",e=>errors.push(e.message)); page.on("request",r=>{ if(/googlesyndication|doubleclick|googlefc|fundingchoices/.test(r.url())) reqs.push(r.url().slice(0,90)); });
  await page.route("**/pagead/js/adsbygoogle.js*", r=>r.fulfill({status:200,contentType:"application/javascript",body:fake(delay)}));
  await page.goto(url); const t0=Date.now();
  const before = await page.evaluate("({canRequest:Ads.canRequest,log:[...(window.__adLog||[])]})");
  await page.waitForTimeout(9000);
  if (delay===0) await page.screenshot({path:path.join(out,`home-${w}x${h}.png`)});
  // fresh run, cadence death past grace, revive unused, coins short
  await page.click("#btn-play",{force:true}); await page.waitForTimeout(500);
  await page.evaluate("Ads.lastInterstitialAt-=61000; S.deaths=CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS-1; S.coins=0;");
  await die(page); await page.waitForTimeout(500);
  if (delay===250) await page.screenshot({path:path.join(out,`gameover-cadence-async-${w}x${h}.png`)});
  if (delay===0) await page.screenshot({path:path.join(out,`gameover-cadence-sync-${w}x${h}.png`)});
  const r = { before, revived: await page.evaluate("Game.revived"), continueShown: await page.evaluate(vis("btn-continue")),
    dblShown: await page.evaluate(vis("btn-doublexp")), shown: await page.evaluate("Ads.interstitialsShown"),
    overflowX: await page.evaluate("document.documentElement.scrollWidth>innerWidth"), log: await page.evaluate("window.__adLog"), reqs, errors };
  // no fill: retry and die, game still playable
  await page.evaluate("window.__nofill=true"); await page.click("#btn-retry",{force:true}); await page.waitForTimeout(400);
  r.nofillRetry = await page.evaluate("Game.state"); await die(page);
  r.nofillOver = { state: await page.evaluate("Game.state"), cont: await page.evaluate(vis("btn-continue")) };
  await page.click("#btn-retry",{force:true}); await page.waitForTimeout(300); r.nofillPlay = await page.evaluate("Game.state");
  res[`${w}x${h} rewardDelay=${delay}`] = r; await page.close();
}
// blocked script
{ const page = await browser.newPage({viewport:{width:360,height:640}}); const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/pagead/js/adsbygoogle.js*", r=>r.abort("blockedbyclient")); await page.goto(url); await page.waitForTimeout(9000);
  await page.click("#btn-play",{force:true}); await page.waitForTimeout(300); await die(page);
  const over = await page.evaluate(`({blocked:Ads.web.blocked,cont:${vis("btn-continue")}})`);
  await page.click("#btn-retry",{force:true}); await page.waitForTimeout(300);
  res.blocked = { over, afterRetry: await page.evaluate("Game.state"), errors }; await page.close(); }
// Capacitor app: native flag set before boot, no AdMob plugin present
{ const page = await browser.newPage({viewport:{width:360,height:640}}); const reqs=[];
  page.on("request",r=>{ if(/googlesyndication/.test(r.url())) reqs.push(r.url()); });
  await page.addInitScript(()=>{ window.Capacitor={isNativePlatform:()=>true,Plugins:{}}; });
  await page.goto(url); await page.waitForTimeout(9500);
  res.capacitor = { reqs, scriptTags: await page.evaluate("document.querySelectorAll('script[src*=adsbygoogle]').length"), webOn: await page.evaluate("Ads.webOn()"), adBreak: await page.evaluate("typeof window.adBreak") }; await page.close(); }
// live mode (WEB_ADS_TEST false) with no consent message: never adConfig/adBreak
{ const page = await browser.newPage({viewport:{width:360,height:640}});
  await page.route("**/pagead/js/adsbygoogle.js*", r=>r.fulfill({status:200,contentType:"application/javascript",body:fake(0)}));
  await page.route("**/index.html", r=>r.fulfill({status:200,contentType:"text/html",body:fs.readFileSync(path.join(root,"www/index.html"),"utf8").replace("WEB_ADS_TEST: true","WEB_ADS_TEST: false")}));
  await page.goto(url); await page.waitForTimeout(9500); await page.click("#btn-play",{force:true}); await page.waitForTimeout(300); await die(page);
  res.liveNoConsent = { canRequest: await page.evaluate("Ads.canRequest"), log: await page.evaluate("window.__adLog") }; await page.close(); }
await browser.close(); console.log(JSON.stringify(res,null,1));
