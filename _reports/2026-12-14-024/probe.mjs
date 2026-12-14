// Review 024 probe: real page in Chromium over a local HTTP server.
// "on" = temp copy of www/index.html with only WEB_ADS_ENABLED flipped; "off" = the real file.
// adsbygoogle.js is answered by a stand-in; beforeReward fires after DELAY ms (0 = same tick).
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = "/home/claude/orbit-rush", out = path.join(root, "_reports/2026-12-14-024");
const real = fs.readFileSync(path.join(root, "www/index.html"), "utf8");
if (!real.includes("WEB_ADS_ENABLED: false,")) throw new Error("shipped file not off");
const on = real.replace("WEB_ADS_ENABLED: false,", "WEB_ADS_ENABLED: true,");
const srv = http.createServer((q, r) => {
  const u = q.url.split("?")[0];
  if (u === "/on.html") { r.writeHead(200, {"content-type":"text/html"}); return r.end(on); }
  const f = path.join(root, "www", u === "/" ? "index.html" : u);
  if (!f.startsWith(path.join(root,"www")) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200); r.end(fs.readFileSync(f));
}).listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
const fake = delay => `(()=>{const log=window.__adLog=[]; const t=()=>Math.round(performance.now());
 function handle(o){ if(!o.type){log.push("adConfig@"+t());o.onReady&&setTimeout(o.onReady,30);return;}
  log.push("adBreak "+o.type+"@"+t()+" state="+Game.state);
  const done=st=>{log.push("done "+o.type+" "+st+"@"+t());o.adBreakDone&&o.adBreakDone({breakType:o.type,breakStatus:st});};
  if(o.type==="reward"){ if(window.__nofill){setTimeout(()=>done("unfilled"),${delay});return;}
    const f=()=>{ if(o.__dead)return; log.push("beforeReward@"+t()); o.beforeReward&&o.beforeReward(()=>{o.beforeAd&&o.beforeAd();o.adViewed&&o.adViewed();o.afterAd&&o.afterAd();o.__dead=true;done("viewed");}); };
    window.__lastReward=o; ${delay}?setTimeout(f,${delay}):f(); return; }
  if(window.__lastReward&&!window.__lastReward.__dead){const r=window.__lastReward;r.__dead=true;log.push("done reward ignored@"+t());r.adBreakDone&&r.adBreakDone({breakType:"reward",breakStatus:"ignored"});}
  o.beforeAd&&o.beforeAd(); log.push("INTERSTITIAL SHOWN state="+Game.state+"@"+t()); o.afterAd&&o.afterAd(); done("viewed"); }
 const q=window.adsbygoogle||[]; window.adsbygoogle={push:handle}; q.forEach(handle);})();`;
async function die(page){ await page.evaluate(()=>new Promise(res=>{const s=()=>{if(Game.state==="over")return res(); if(Game.state==="playing"&&Game.dot.mode==="orbit"&&Game.predictRelease()==="miss")Game.onTap(); requestAnimationFrame(s);};s();})); }
const vis = id => `(()=>{const e=document.getElementById("${id}");return !e.classList.contains("hidden")&&!e.disabled})()`;
const snap = async page => page.evaluate(`({shown:Ads.interstitialsShown,pending:Ads.interstitialPending,cont:${vis("btn-continue")},dbl:${vis("btn-doublexp")},state:Game.state})`);
const browser = await chromium.launch(); const res = {};
async function setup(page, delay, w=360, h=640){
  await page.setViewportSize({width:w,height:h});
  await page.route("**/pagead/js/adsbygoogle.js*", r=>r.fulfill({status:200,contentType:"application/javascript",body:fake(delay)}));
  await page.goto(base+"/on.html"); await page.waitForTimeout(9000);
  await page.click("#btn-play",{force:true}); await page.waitForTimeout(400);
  await page.evaluate("Ads.lastInterstitialAt-=61000; S.deaths=CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS-1; S.coins=0;");
}
// F1: cadence death, ad continue unused, 0 coins, beforeReward at 0/250/1000 ms
for (const delay of [0,250,1000]) for (const [w,h] of [[360,640],[412,915]]) {
  const page = await browser.newPage(); const errors=[]; page.on("pageerror",e=>errors.push(e.message));
  await setup(page, delay, w, h); await die(page);
  const r = { atOver: await snap(page) }; await page.waitForTimeout(delay+400);
  r.afterAnswer = await snap(page);
  if (w===360) await page.screenshot({path:path.join(out,`f1-gameover-${delay}ms-${w}x${h}.png`)});
  await page.waitForTimeout(3000); r.after3s = await snap(page);
  await page.click("#btn-retry",{force:true}); await page.waitForTimeout(500); r.afterRetry = await snap(page);
  r.log = await page.evaluate("window.__adLog.filter(x=>!x.startsWith('adConfig'))"); r.errors = errors;
  res[`F1 ${delay}ms ${w}x${h}`] = r; await page.close();
}
// F1 no fill at 250/1000 ms: held interstitial plays once request ends
for (const delay of [250,1000]) { const page = await browser.newPage(); await setup(page, delay);
  await page.evaluate("window.__nofill=true"); await die(page);
  const r = { atOver: await snap(page) }; await page.waitForTimeout(delay+400); r.afterEnd = await snap(page);
  r.log = await page.evaluate("window.__adLog.filter(x=>!x.startsWith('adConfig'))"); res[`F1 nofill ${delay}ms`] = r; await page.close(); }
// F3: ad continue already used, 0 coins: interstitial at once, "ignored" offer re-asked once, 2× XP shows
for (const delay of [0,250,1000]) { const page = await browser.newPage(); await setup(page, delay);
  await page.evaluate("Game.revived=true"); await die(page); await page.waitForTimeout(delay+600);
  const r = await snap(page); r.log = await page.evaluate("window.__adLog.filter(x=>!x.startsWith('adConfig'))");
  r.rewardRequests = r.log.filter(x=>x.startsWith("adBreak reward")).length;
  if (delay===250) await page.screenshot({path:path.join(out,`f3-gameover-250ms-360x640.png`)});
  res[`F3 ${delay}ms`] = r; await page.close(); }
// blocked script (on copy)
{ const page = await browser.newPage({viewport:{width:360,height:640}}); const errors=[]; page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/pagead/js/adsbygoogle.js*", r=>r.abort("blockedbyclient")); await page.goto(base+"/on.html"); await page.waitForTimeout(9000);
  await page.click("#btn-play",{force:true}); await page.waitForTimeout(300); await die(page); await page.waitForTimeout(600);
  const over = await page.evaluate(`({blocked:Ads.web.blocked,cont:${vis("btn-continue")}})`);
  await page.click("#btn-retry",{force:true}); await page.waitForTimeout(300);
  res.blocked = { over, afterRetry: await page.evaluate("Game.state"), errors }; await page.close(); }
// Capacitor (on copy)
{ const page = await browser.newPage({viewport:{width:360,height:640}}); const reqs=[];
  page.on("request",r=>{ if(/googlesyndication/.test(r.url())) reqs.push(r.url()); });
  await page.addInitScript(()=>{ window.Capacitor={isNativePlatform:()=>true,Plugins:{}}; });
  await page.goto(base+"/on.html"); await page.waitForTimeout(9500);
  res.capacitor = { reqs, scriptTags: await page.evaluate("document.querySelectorAll('script[src*=adsbygoogle]').length"), adBreak: await page.evaluate("typeof window.adBreak") }; await page.close(); }
// Web ads OFF: the real shipped file, full network log, no stand-in route
{ const page = await browser.newPage({viewport:{width:360,height:640}}); const reqs=[], errors=[];
  page.on("request",r=>reqs.push(r.url())); page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/index.html"); await page.waitForTimeout(9500);
  await page.click("#btn-play",{force:true}); await page.waitForTimeout(300);
  await page.evaluate("Ads.lastInterstitialAt-=61000; S.deaths=CONFIG.ADS_INTERSTITIAL_EVERY_N_DEATHS-1;"); await die(page); await page.waitForTimeout(800);
  const over = await snap(page);
  await page.click("#btn-retry",{force:true}); await page.waitForTimeout(500); await die(page); await page.waitForTimeout(500);
  await page.click("#btn-home",{force:true}).catch(()=>{}); await page.waitForTimeout(500);
  res.off = { webOn: await page.evaluate("Ads.webOn()"), adBreak: await page.evaluate("typeof window.adBreak"), adConfig: await page.evaluate("typeof window.adConfig"),
    adsbygoogle: await page.evaluate("typeof window.adsbygoogle"), scriptTags: await page.evaluate("document.querySelectorAll('script[src*=adsbygoogle]').length"),
    over, external: reqs.filter(u=>!u.startsWith(base)), googleReqs: reqs.filter(u=>/google|doubleclick|fundingchoices|gstatic/.test(u)), totalReqs: reqs.length, errors };
  fs.writeFileSync(path.join(out,"off-network-log.txt"), reqs.map(u=>u.replace(base,"<local>")).join("\n")+"\n"); await page.close(); }
await browser.close(); srv.close(); console.log(JSON.stringify(res,null,1));
