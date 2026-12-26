// dump the run's state at script install for a seed (so the fast search starts from the game's own numbers)
import { createRequire } from "node:module";
import { bootPage, startScripted } from "../find-script.mjs"; import { planetsSave } from "../planets/lib.mjs"; import { serve } from "../planets/serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const srv = await serve(process.argv[2]), url = `http://127.0.0.1:${srv.address().port}/index.html?lang=en`;
const b = await chromium.launch({ headless: true, args: ["--force-device-scale-factor=0.7", "--window-size=390,693"] });
for (const seed of process.argv.slice(3).map(Number)) {
  const t=Date.now(); const { ctx, page } = await bootPage(b, url, planetsSave()); const step = () => page.evaluate(() => window.__clock.step());
  const ps = await startScripted(page, seed, step);
  console.log(JSON.stringify(await page.evaluate(() => { const g=Game,d=g.dot,r=x=>({x:x.x,y:x.y,bx:x.baseX,r:x.r,pf:x.pf,a:x.moveAmp,s:x.moveSpeed,p:x.movePhase}); return { seed:g.seedUsed, n:__clock.steps(), time:g.time, vw:g.vw, vh:g.vh, playW:g.playW, grng:GRng.s, rrng:RushRng.s, lap:g.lapAngle, d:{x:d.x,y:d.y,angle:d.angle,orbR:d.orbR,orbRT:d.orbRT,omega:d.omega}, cur:r(g.cur), next:r(g.next), inner:[innerWidth,innerHeight], tier:Look.tier, hs:g.fx.hitstop, last:g.lastT }})), ps, Date.now()-t);
  await ctx.close();
}
await b.close(); srv.close();
