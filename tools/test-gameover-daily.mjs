#!/usr/bin/env node
// Game over sequence + Daily Orbit in real Chromium (2026-12-20), served over http so the
// daily day comes from the host's Date like on Netlify. Checks: the Daily Orbit chip fits the
// lobby at 360/412/1366; sheet → PLAY DAILY starts today's counted try; a miss shows the ghost
// marker in the slow-mo; the breakdown reveals, a tap skips it; after a Daily the primary is Home and PRACTICE is secondary (E2);
// Enter and Space go Home after a Daily, replay after a normal run; Share copies the text card (no navigator.share) with a toast; the PNG
// card draws; a ?daily= link for yesterday opens that day as practice; no console errors.
// Playwright is optional: without it the test prints "skipped" and exits 0.
// Usage: node tools/test-gameover-daily.mjs [--shots DIR]
import path from "node:path";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.log("game-over/daily browser test skipped: Playwright not installed"); process.exit(0); }
const shotsAt = process.argv.indexOf("--shots");
const shots = shotsAt > 0 ? path.resolve(process.argv[shotsAt + 1]) : null;
if (shots) fs.mkdirSync(shots, { recursive: true });

const www = path.join(root, "www");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
const server = http.createServer((req, res) => {
  const p = path.join(www, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!p.startsWith(www)) { res.writeHead(403).end(); return; }
  const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, "index.html") : p;
  if (!fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  res.end(req.method === "HEAD" ? undefined : fs.readFileSync(f));
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

let fails = 0;
const ok = (c, m) => { console.log((c ? "ok:   " : "FAIL: ") + m); if (!c) fails++; return c; };
const browser = await chromium.launch();
const errors = [];
async function open(w, h, search = "") {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {   // the share path without navigator.share: clipboard + toast (captured)
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    window.__copied = null;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async t => { window.__copied = t; } }, configurable: true });
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`${w}x${h}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error") errors.push(`${w}x${h}: ${m.text()}`); });
  await page.goto(base + search);
  await page.waitForFunction(() => typeof Daily !== "undefined" && Daily.today() !== null, null, { timeout: 10000 });
  await page.evaluate(() => { if (Game.state === "menu") UI.refreshHome(); });
  return { page, ctx };
}
const shot = async (page, name, clip) => { if (!shots) return; await page.evaluate(() => { $("toasts").innerHTML = ""; }); await page.screenshot({ path: path.join(shots, name + ".png"), clip }); };
// a sure miss: the release points straight away from the target; no free save, no SUPER
const forceMiss = page => page.evaluate(() => {
  Game.savesLeft = 0; Game.superLeft = 0;
  const d = Game.dot, n = Game.next; d.orbR = d.orbRT;
  d.angle = Math.atan2(n.y - Game.cur.y, n.x - Game.cur.x) + Math.PI * 0.62 * (d.dir > 0 ? 1 : -1);   // well off the line: wide miss
  d.x = Game.cur.x + Math.cos(d.angle) * d.orbR; d.y = Game.cur.y + Math.sin(d.angle) * d.orbR;
  Game.onTap(performance.now());
});

try {
  // Permanent directory link. Keep fixed score links separate. Use a real touch
  // context and a mouse, including the second-tab handoff and a UTC rollover.
  for (const [width,height,touch] of [[390,844,true],[1366,768,false]]) {
    const ctx = await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch});
    const p = await ctx.newPage();
    p.on("pageerror", e => errors.push(e.message));
    const addr = base + "?daily=today&ref=orb_daily";
    await p.goto(addr);
    await p.waitForSelector("#btn-d-play:visible");
    const result = await p.evaluate(() => [Daily.linkDay, UI.dailyShown===Daily.today(), S.daily.day, location.search]);
    ok(result[0]==="today" && result[1] && result[2]===-1 && result[3].includes("ref=orb_daily"), width+": direct link opens today's unspent challenge with source intact");
    await shot(p,"today-"+width);
    const q=await ctx.newPage();
    q.on("pageerror",e=>errors.push(e.message));
    await q.goto(addr);
    await q.click("#btn-tabs-here",{timeout:5000});
    await q.waitForSelector("#btn-d-play:visible");
    const play=q.locator("#btn-d-play");
    if(touch) await play.tap(); else await play.click();
    ok(await q.evaluate(()=>Game.daily?.counted && Game.daily.day===Daily.today()),width+": PLAY HERE retains challenge and starts a scored run");
    await q.reload();
    await q.waitForSelector("#btn-d-play:visible");
    ok((await play.textContent()).trim()==="PRACTICE",width+": same-day reload is practice");
    await q.evaluate(()=>{RewardClock.epoch+=86400000; document.getElementById("btn-d-play").click()});
    ok(await q.evaluate(()=>Game.state==="menu" && UI.dailyShown===Daily.today() && Daily.open()),width+": a stale practice tap only refreshes the next day's offer");
    await ctx.close();
  }

  // 1. the chip fits the lobby
  for (const [w, h] of [[360, 740], [412, 915], [1366, 768]]) {
    const { page, ctx } = await open(w, h);
    const r = await page.evaluate(() => {
      const box = id => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width }; };
      const row = document.querySelector(".rewards");
      return { d: box("btn-daily"), g: box("btn-gift"), m: box("btn-mchip"), play: box("btn-play"), over: row.scrollWidth - row.clientWidth,
        txt: document.getElementById("s-daily").textContent, ready: document.getElementById("btn-daily").classList.contains("ready"), vw: innerWidth, vh: innerHeight };
    });
    ok(r.d.l >= 0 && r.d.r <= r.vw && r.d.b <= r.vh && r.d.w >= 60 && r.m.w >= 120 && r.over <= 0, `${w}x${h}: Daily chip on screen, ${Math.round(r.d.w)} px wide (missions chip keeps room), row doesn't overflow`);
    ok(r.d.l >= r.g.r - 0.5 && (r.m.l >= r.d.r - 0.5 || r.m.t >= r.d.b - 0.5) && r.m.b <= r.play.t && r.d.b <= r.play.t, `${w}x${h}: chip after gift, missions beside or below it, all above PLAY`);
    ok(r.txt === "Daily" && r.ready, `${w}x${h}: chip reads "${r.txt}" and glows (today's try open)`);
    // review 2 F4: the first-open toasts (Day-1 streak) sit over the hero, never over the ORBIT RUSH crest
    const t = await page.evaluate(() => { const c = document.querySelector("#start .crest").getBoundingClientRect();
      const ts = [...document.querySelectorAll("#toasts .toast")].map(e => e.getBoundingClientRect());
      return { n: ts.length, hit: ts.some(b => b.top < c.bottom && b.bottom > c.top && b.left < c.right && b.right > c.left) }; });
    ok(t.n > 0 && !t.hit, `${w}x${h}: ${t.n} first-open toast(s), none over the crest`);
    if (w < 1000) await shot(page, `home-${w}`, { x: 0, y: 0, width: w, height: h });
    await ctx.close();
  }

  // 2. sheet → counted try → miss → ghost → breakdown → skip → replay
  const { page, ctx } = await open(412, 915);
  // review 2 F1: keyboard can't spend the counted try by accident: open → Esc → Space (reopens) → Space (Close), held Enter on PLAY DAILY
  await page.click("#btn-daily");
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains("sheetclose")), "the Daily sheet opens with Close focused, not PLAY DAILY");
  await page.keyboard.press("Escape"); await page.keyboard.press(" "); await page.waitForTimeout(150); await page.keyboard.press(" "); await page.waitForTimeout(150);
  ok(await page.evaluate(() => Game.state === "menu" && S.daily.day === -1), "Esc, Space, Space: no run started, today's try still open");
  await page.click("#btn-daily"); await page.focus("#btn-d-play");
  const blocked = await page.evaluate(() => ["Enter", " "].every(key => { const e = new KeyboardEvent("keydown", { key, repeat: true, bubbles: true, cancelable: true }); $("btn-d-play").dispatchEvent(e); return e.defaultPrevented; }));
  await page.waitForTimeout(150);
  ok(blocked && await page.evaluate(() => Game.state === "menu" && S.daily.day === -1), "a key-repeat (Enter/Space) on PLAY DAILY is swallowed: no try started");
  await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  await page.click("#btn-daily");
  ok(await page.isVisible("#sh-daily"), "chip opens the Daily Orbit sheet");
  ok((await page.textContent("#btn-d-play")).trim() === "PLAY DAILY", "today: PLAY DAILY");
  await shot(page, "sheet", { x: 0, y: 0, width: 412, height: 915 });
  await page.click("#btn-d-play");
  ok(await page.evaluate(() => Game.state === "playing" && Game.daily && Game.daily.counted && S.daily.day === Daily.today()), "PLAY DAILY starts today's counted try");
  for (let i = 0; i < 7; i++) { await page.evaluate(i => Game.capture(i === 3 ? Game.next.r * 0.9 : 0), i); await page.waitForTimeout(260); }   // a few landings: a score and a combo to break down
  await forceMiss(page);
  await page.waitForFunction(() => Game.state === "dying" && Game.dyingT > 0.4, null, { timeout: 5000 });
  ok(await page.evaluate(() => Game.ghost.on), "a miss shows the ghost release marker");
  await shot(page, "ghost", { x: 0, y: 0, width: 412, height: 915 });
  await page.waitForFunction(() => Game.state === "over", null, { timeout: 5000 });
  await page.waitForTimeout(250);
  await shot(page, "over-seq", { x: 0, y: 0, width: 412, height: 915 });
  ok(await page.evaluate(() => UI.overSeqOn()), "breakdown is revealing");
  const tag = await page.textContent("#o-tag");
  ok(/^DAILY ORBIT · \d{4}-\d{2}-\d{2}$/.test(tag), `tag "${tag}"`);
  await page.mouse.click(206, 40);   // an empty spot of the game-over screen
  ok(await page.evaluate(() => $("over").classList.contains("skip") && Game.state === "over"), "first tap skips the breakdown (no replay)");
  await page.waitForTimeout(300);
  await shot(page, "over-final", { x: 0, y: 0, width: 412, height: 915 });
  const combo = await page.textContent("#o-bd-combo"), perf = await page.textContent("#o-bd-perf");
  const peak = await page.evaluate(() => Game.peakCombo);   // 2026-12-20 balance: SUPER landings hold the combo, so the peak is the real-PERFECT peak
  ok(new RegExp(`^×${peak}( \\S+)?$`).test(combo) && perf === "6/7", `breakdown: combo "${combo}" = run peak ×${peak}, perfects "${perf}"`);
  ok(await page.evaluate(() => $("btn-continue").classList.contains("hidden") && $("btn-coinrevive").classList.contains("hidden")), "no continue offers on a daily");
  // share (no navigator.share here): clipboard + toast
  await page.click("#btn-share");
  await page.waitForFunction(() => window.__copied !== null, null, { timeout: 3000 });
  const copied = await page.evaluate(() => window.__copied);
  ok(/^ORBIT RUSH: DAILY ORBIT \d{4}-\d{2}-\d{2}\n🏆 Score \d+\n🔥 Best combo ×\d+.*\n🎯 Perfects \d+\/\d+\nCan you beat me\? http:\/\/localhost:\d+\/\?daily=\d{8}&beat=\d+&ref=orb_friend$/.test(copied), "Share copies the text card with the ?daily= link");
  ok(await page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].some(t => /Copied/.test(t.textContent))), "…and says so in a toast");
  // A second player opens the exact text link. Their own result replaces the target.
  const invite = new URL(copied.split(" ").pop());
  const score = await page.evaluate(()=>UI.lastResult.score);
  const friend = await open(360,740,invite.search);
  const f = friend.page;
  ok((await f.textContent("#d-target"))==="Beat "+score && await f.isVisible("#d-challenge") && await f.evaluate(()=>S.daily.day===-1),"friend sees the score before spending a try");
  await shot(f,"friend");
  await f.click("#btn-d-play");
  await forceMiss(f);
  await f.waitForFunction(()=>Game.state==="over");
  ok(await f.textContent("#o-head")==="Target · "+score,"miss shows the original target");
  await f.click("#btn-share");
  await f.waitForFunction(()=>window.__copied!==null);
  ok((await f.evaluate(()=>window.__copied)).endsWith("&beat=0&ref=orb_friend"),"return link carries the new player's score");
  await friend.ctx.close();
  // the PNG card
  const card = await page.evaluate(async () => {
    const f = UI.shareCard(UI.lastResult); if (!f) return null;
    const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    const img = new Image(); img.src = url; await img.decode();
    return { url, w: img.width, h: img.height, type: f.type };
  });
  ok(card && card.w === 1080 && card.h === 1350 && card.type === "image/png", "the picture card is a 1080x1350 PNG");
  if (shots && card) fs.writeFileSync(path.join(shots, "card.png"), Buffer.from(card.url.split(",")[1], "base64"));
  // review 3 E2: after a Daily the primary action is Home; practice is the secondary button; a stray tap starts nothing
  await page.waitForTimeout(500);
  ok((await page.textContent("#btn-retry")).trim() === "BACK TO HOME" && await page.isVisible("#btn-practice") && !(await page.isVisible("#btn-home")),
     "after a Daily: primary BACK TO HOME, PRACTICE secondary");
  await page.mouse.click(206, 40);
  ok(await page.evaluate(() => Game.state === "over"), "a tap on the screen after a Daily starts no unpaid practice");
  await page.click("#btn-practice");
  ok(await page.evaluate(() => Game.state === "playing" && Game.practice()), "PRACTICE replays the day, as practice");
  await page.waitForTimeout(300);
  await shot(page, "practice-hud", { x: 0, y: 0, width: 412, height: 915 });
  await forceMiss(page);
  await page.waitForFunction(() => Game.state === "over", null, { timeout: 5000 });
  ok(/PRACTICE/.test(await page.textContent("#o-tag")) && await page.isVisible("#o-prac"), "practice game over is marked");
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  ok(await page.evaluate(() => Game.state === "menu" && !$("start").classList.contains("hidden")), "Enter after a Daily goes Home (no practice loop)");
  await page.evaluate(() => Game.startDaily(Daily.today()));
  await forceMiss(page);
  await page.waitForFunction(() => Game.state === "over", null, { timeout: 5000 });
  await page.waitForTimeout(500);
  await page.keyboard.press("Space");
  ok(await page.evaluate(() => Game.state === "menu"), "Space after a Daily goes Home");
  ok(await page.evaluate(() => S.daily.day === Daily.today() && S.coins >= 0), "today's counted try kept");
  // a normal run's game over keeps one-tap replay
  await page.evaluate(() => Game.startRun());
  await forceMiss(page);
  await page.waitForFunction(() => Game.state === "over", null, { timeout: 5000 });
  await page.waitForTimeout(500);
  ok((await page.textContent("#btn-retry")).trim() === "TAP TO PLAY AGAIN" && await page.isVisible("#btn-home") && !(await page.isVisible("#btn-practice")), "normal game over: TAP TO PLAY AGAIN, Home");
  await page.keyboard.press("Space");
  ok(await page.evaluate(() => Game.state === "playing" && !Game.daily), "Space replays a normal run");
  // home: the chip shows today's score
  await page.evaluate(() => UI.home());
  ok(/^\d+$/.test((await page.textContent("#s-daily")).trim()) && !(await page.evaluate(() => $("btn-daily").classList.contains("ready"))), "after the try the chip shows today's score");
  await ctx.close();

  // 3. a ?daily= link for yesterday: that day's sheet, practice only
  const y = await (async () => { const { page: p, ctx: c } = await open(412, 915); const k = await p.evaluate(() => Daily.key(Daily.today() - 1)); await c.close(); return k; })();
  const L = await open(412, 915, "?daily=" + y);
  await L.page.waitForSelector("#sh-daily:not(.hidden)", { timeout: 5000 });
  const date = await L.page.textContent("#d-date"), btn = (await L.page.textContent("#btn-d-play")).trim();
  ok(date === `${y.slice(0, 4)}-${y.slice(4, 6)}-${y.slice(6)}` && btn === "PRACTICE", `link opens ${date} as ${btn}`);
  await L.page.click("#btn-d-play");
  ok(await L.page.evaluate(() => Game.practice() && S.daily.day === -1), "a past day is practice and leaves today's try open");
  await L.ctx.close();
  const old=await open(1366,768,"?daily="+y+"&beat=0&ref=orb_friend");
  await old.page.click("#btn-d-play");
  await old.page.evaluate(()=>Game.capture(0));
  await forceMiss(old.page);
  await old.page.waitForFunction(()=>Game.state==="over");
  ok(await old.page.textContent("#o-head")==="You beat 0!" && await old.page.evaluate(()=>Game.practice()&&S.daily.day===-1),"old challenge win is practice, today stays open");
  await old.ctx.close();
} catch (e) { ok(false, "threw: " + e.message.split("\n")[0]); }
ok(errors.length === 0, `no console errors${errors.length ? ": " + errors.join(" | ") : ""}`);
await browser.close(); server.close();
console.log(fails ? "GAME OVER / DAILY BROWSER TEST: FAIL" : "GAME OVER / DAILY BROWSER TEST: OK");
process.exit(fails ? 1 : 0);
