// Review 024 follow-up: F3 2× XP button (hidden flag, not disabled) and the reward offer left open after Retry.
import fs from "node:fs";
const src = fs.readFileSync(new URL("./probe.mjs", import.meta.url), "utf8");
const cut = src.indexOf("// F1: cadence death");
const head = src.slice(0, cut);
const tail = `
const dblHidden = "document.getElementById('btn-doublexp').classList.contains('hidden')";
for (const delay of [0,250,1000]) { const page = await browser.newPage(); await setup(page, delay);
  await page.evaluate("Game.revived=true"); await die(page); await page.waitForTimeout(delay+600);
  res["F3 "+delay+"ms"] = { dblHidden: await page.evaluate(dblHidden), rewardedLoaded: await page.evaluate("Ads.rewardedLoaded"),
    runXPGained: await page.evaluate("Game.runXPGained"), dblDisabled: await page.evaluate("document.getElementById('btn-doublexp').disabled"), shown: await page.evaluate("Ads.interstitialsShown") };
  await page.close(); }
for (const delay of [250,1000]) { const page = await browser.newPage(); await setup(page, delay); await die(page); await page.waitForTimeout(delay+400);
  await page.click("#btn-retry",{force:true}); await page.waitForTimeout(delay+500);
  res["after Retry "+delay+"ms"] = { state: await page.evaluate("Game.state"), rewardOpen: await page.evaluate("Ads.web.rewardOpen"), rewardedLoaded: await page.evaluate("Ads.rewardedLoaded"),
    log: await page.evaluate("window.__adLog.filter(x=>!x.startsWith('adConfig'))").then(l=>l.slice(-4)) };
  await page.close(); }
await browser.close(); srv.close(); console.log(JSON.stringify(res,null,1));`;
fs.writeFileSync("/tmp/claude-0/probe-f3-run.mjs", head + tail);
await import("/tmp/claude-0/probe-f3-run.mjs");
