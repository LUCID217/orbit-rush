// Daily Orbit + game-over sequence (2026-12-20): the same rings for everyone on a UTC day
// (any FX level, screen width, player level or way of playing), normal runs unchanged,
// the host's date (never the device clock) picks the day, one counted try a day, practice
// pays nothing, the share text, ?daily= links, replay, and the ghost marker never changes a score.
// Node only (boot-game.mjs stubs); the browser half is test-gameover-daily.mjs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { boot } from "./boot-game.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const start = (local = new Map(), o = {}) => { const g = boot(local, o); if (g.error) throw g.error; return g; };
const DAY = 86400000;
const D20 = Date.UTC(2026, 11, 20) / DAY;   // 2026-12-20 as a UTC day number

// the ring sequence a daily (or a seeded normal) run deals: geometry in the run's ring frame, flips,
// played `n` landings deep; `style(i)` picks a PERFECT (0) or an edge landing (else)
function rings(g, startCode, n = 40, style = () => 0) {
  g.run(startCode);
  const G = g.Game, out = [];
  for (let i = 0; i < n; i++) {
    const r = G.next;
    out.push([+(r.baseX - G.ringOX).toFixed(6), +r.y.toFixed(6), +r.r.toFixed(6), +r.moveAmp.toFixed(6), +r.movePhase.toFixed(6), G.dot.dir].join(","));
    G.capture(style(i) ? r.r * 0.95 : 0);
  }
  return out.join("|");
}

// 1. same day = same rings: FX level, screen width, player level and how it's played change nothing
{
  const base = rings(start(), `Game.startDaily(${D20})`);
  const lofx = start(); lofx.run("S.lowFX=true; Game.resize()");
  assert.equal(rings(lofx, `Game.startDaily(${D20})`), base, "low FX");
  const wide = start(new Map(), { globals: { innerWidth: 1366, innerHeight: 768 } });
  assert.ok(wide.run("Game.vw") > 480, "a wide screen has a wider play area");
  assert.equal(rings(wide, `Game.startDaily(${D20})`), base, "1366x768");
  const narrow = start(new Map(), { globals: { innerWidth: 360, innerHeight: 740 } });
  assert.equal(rings(narrow, `Game.startDaily(${D20})`), base, "360x740");
  const vet = start(); vet.run("S.level=60");
  assert.equal(rings(vet, `Game.startDaily(${D20})`), base, "a level-60 player");
  const sloppy = start(new Map(), { seed: 999 });
  assert.equal(rings(sloppy, `Game.startDaily(${D20})`, 40, i => i % 3), base, "edge landings, other Math.random");
  const sup = start(); sup.run("CONFIG.SUPER_CHANCE=CONFIG.SUPER_CHANCE.map(()=>1)");
  assert.equal(rings(sup, `Game.startDaily(${D20})`), base, "SUPER every time it can start");
  assert.notEqual(rings(start(), `Game.startDaily(${D20 + 1})`), base, "the next day deals other rings");
  console.log("ok: one day = one ring sequence (FX, 360/480/1366 wide, level 1/60, play style, SUPER); the next day differs");
}

// 2. After the opening lesson (best 100), normal runs deal exactly what the previous build dealt (same seed, same level, same screen)
{
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "or-main-")), "index.html");
  fs.writeFileSync(tmp, execFileSync("git", ["-C", root, "show", "d37b512:www/index.html"]));
  for (const lvl of [1, 25]) {
    const code = `S.level=${lvl}; S.best=100; Game.runSeed=4242; Game.startRun()`;
    const ringsOld = g => { g.run(code); const G = g.Game, out = []; for (let i = 0; i < 40; i++) { const r = G.next; out.push([r.x, r.y, r.r, r.moveAmp, r.movePhase, G.dot.dir].join(",")); G.capture(i % 2 ? r.r * 0.95 : 0); } return out.join("|"); };
    // 2026-12-20 balance: player level no longer changes difficulty, so the old build is compared with its level knobs at 0
    const old = start(new Map(), { file: tmp }); old.run("CONFIG.ORBIT_SPEED_LEVEL=0; CONFIG.TARGET_R_LEVEL=0; CONFIG.FLIP_CHANCE_LEVEL=0");
    assert.equal(ringsOld(start()), ringsOld(old), `normal run at level ${lvl}`);
  }
  const g = start(); g.run("Game.startRun()");
  assert.equal(g.Game.daily, null); assert.equal(g.run("Game.lvl()"), g.run("S.level"));
  console.log("ok: an unguided normal run deals the same rings as d37b512 (level 1 and 25); daily mode only when started as one");
}

// 3. the day comes from the host's Date on the web: device clock changes can't open another day
let host = Date.UTC(2026, 11, 20, 23, 30), device = host, mono = 10;
class WallClock extends Date { constructor(...a) { super(...(a.length ? a : [device])); } static now() { return device; } }
const web = {
  location: { protocol: "https:", search: "", hostname: "example.test", href: "https://example.test/orbit/?x=1#y" },
  Date: WallClock, performance: { now: () => mono }, AbortController,
  fetch: async () => ({ ok: true, headers: { get: () => new Date(host).toUTCString() } }),
};
{
  const store = new Map();
  let g = start(store, { globals: web });
  assert.equal(g.run("Daily.today()"), null, "no day before the host answers");
  assert.equal(g.run("Daily.open()"), false);
  await g.run("RewardClock.pending");
  assert.equal(g.run("Daily.today()"), D20);
  device += 3 * DAY; assert.equal(g.run("Daily.today()"), D20, "device clock +3 days");
  device -= 9 * DAY; assert.equal(g.run("Daily.today()"), D20, "device clock -6 days");
  device = host;
  // one counted try
  g.run(`Game.startDaily(${D20})`); assert.equal(g.run("Game.daily.counted"), true);
  assert.equal(g.run("S.daily.day"), D20, "the try is used the moment it starts");
  g.run("for(let i=0;i<6;i++) Game.capture(0); Game.die(30); UI.gameOver()");
  const counted = g.run("({score:S.daily.score,combo:S.daily.combo,perf:S.daily.perf,rings:S.daily.rings,best:S.daily.best})");
  assert.ok(counted.score > 0 && counted.score === g.Game.score && counted.perf === 6 && counted.rings === 6 && counted.best === counted.score);
  assert.equal(g.run("S.best"), 0, "a daily never sets the normal best");
  // device clock moved forward or back, page reloaded: still today, still used
  for (const shift of [2 * DAY, -2 * DAY, 40 * DAY]) {
    device = host + shift; g.fire("pagehide");
    g = start(store, { globals: web }); await g.run("RewardClock.pending");
    assert.equal(g.run("Daily.today()"), D20); assert.equal(g.run("Daily.open()"), false);
    g.run(`Game.startDaily(${D20})`); assert.equal(g.run("Game.daily.counted"), false, `second try is practice (device ${shift / DAY} d)`);
    g.run("Game.state='menu'");
  }
  device = host;
  // the real next UTC day (host time) opens the next try
  host += DAY; mono += DAY; await g.run("RewardClock.reset(); RewardClock.sync()");
  assert.equal(g.run("Daily.today()"), D20 + 1); assert.equal(g.run("Daily.open()"), true);
  console.log("ok: host-date day; device clock ±days and reloads never reopen a used day; the host's next day does");
}

// 4. practice pays nothing and never overwrites the counted try; a daily has no revives; replay stays on the day
{
  const g = start(new Map(), { globals: web }); await g.run("RewardClock.pending");
  const today = g.run("Daily.today()");
  g.run(`Game.startDaily(${today}); Game.capture(0); Game.die(30); UI.gameOver()`);
  const after1 = g.run("({coins:S.coins,xp:S.lifetimeXP,missions:JSON.stringify(S.missions),daily:S.daily.score,lastRun:S.lastRun})");
  assert.ok(after1.coins > 0 && after1.xp > 0, "the counted try pays like a normal run");
  g.run("S.coins=500; Game.coinRevive()"); assert.equal(g.Game.state, "over", "no coin continue in a daily");
  g.run("Game.revive(true)"); assert.equal(g.Game.state, "over", "no ad continue in a daily");
  g.run("Game.replay()");
  assert.equal(g.run("Game.daily.day"), today); assert.equal(g.run("Game.practice()"), true, "replay = practice of the same day");
  g.run("for(let i=0;i<12;i++) Game.capture(0); UI.pause(); Game.leaveRun(); Game.die(30); UI.gameOver()");
  const after2 = g.run("({coins:S.coins,xp:S.lifetimeXP,missions:JSON.stringify(S.missions),daily:S.daily.score,lastRun:S.lastRun})");
  assert.equal(after2.coins, 500, "practice: no coins"); assert.equal(after2.xp, after1.xp, "practice: no XP");
  assert.equal(after2.missions, after1.missions, "practice: no mission progress");
  assert.equal(after2.daily, after1.daily, "practice never replaces the counted score");
  assert.equal(after2.lastRun, after1.lastRun, "a daily leaves the normal last-run marker alone");
  assert.equal(g.run("Game.doubleXP()"), 0, "practice: 2x XP has nothing to double");
  g.run("Game.daily=null; Game.state='over'; Game.replay()"); assert.equal(g.Game.daily, null, "a normal game over replays a normal run");
  console.log("ok: counted try pays like a normal run; practice pays no coins/XP/missions; no continues; replay keeps the day");
}

// 5. share text, challenge link, ?daily= links
{
  host = Date.UTC(2026, 11, 20, 12); device = host;
  const g = start(new Map(), { globals: web }); await g.run("RewardClock.pending");
  const txt = g.run(`Daily.shareText({day:${D20},score:1847,combo:8,perf:34,rings:40,practice:false})`);
  assert.equal(txt, "ORBIT RUSH: DAILY ORBIT 2026-12-20\n🏆 Score 1847\n🔥 Best combo ×8 LEGENDARY\n🎯 Perfects 34/40\nCan you beat me? https://example.test/orbit/?daily=20261220&beat=1847&ref=orb_friend");
  assert.match(g.run(`Daily.shareText({day:${D20},score:9,combo:2,perf:1,rings:3,practice:true})`), /^ORBIT RUSH: DAILY ORBIT 2026-12-20\n🏆 Score 9 \(practice\)\n🔥 Best combo ×2 PERFECT\n/);
  assert.match(g.run("Daily.shareText({day:null,score:12,combo:3,perf:2,rings:5})"), /^ORBIT RUSH\n🏆 Score 12\n🔥 Best combo ×3 GREAT\n🎯 Perfects 2\/5\nCan you beat me\? https:\/\/example\.test\/orbit\/$/);
  for (const lang of ["es", "pt-BR", "id", "fil"]) {
    g.run(`Lang.cur=${JSON.stringify(lang)}`);
    const t = g.run(`Daily.shareText({day:${D20},score:5,combo:8,perf:1,rings:2})`);
    assert.ok(t.includes("2026-12-20") && t.includes("?daily=20261220") && t.split("\n").length === 5, lang);
  }
  g.run("Lang.cur='en'");
  const app = start(); // the app (file:/native): no page address to link until DAILY_SHARE_URL is set
  assert.ok(!app.run(`Daily.shareText({day:${D20},score:5,combo:1,perf:0,rings:1})`).includes("http"));
  assert.equal(g.run("Daily.dayOf('20261220')"), D20); assert.equal(g.run("Daily.key(" + D20 + ")"), "20261220");
  for (const bad of ["20261340", "2026122", "abc", "20260230"]) assert.equal(g.run(`Daily.dayOf(${JSON.stringify(bad)})`), null, bad);
  const link = s => start(new Map(), { globals: { ...web, location: { ...web.location, search: s } } });
  const friend=link("?daily=20261220&beat=23&ref=orb_friend");
  await friend.run("RewardClock.pending");
  assert.equal(friend.run("Daily.comparison(UI.dailyShown,24)"),"You beat 23!");
  assert.equal(friend.run("Daily.comparison(UI.dailyShown,23)"),"Tied at 23");
  assert.equal(friend.run("Daily.comparison(UI.dailyShown,22)"),"Target · 23");
  assert.equal(friend.run("Daily.comparison(UI.dailyShown+1,24)"),"");
  assert.equal(friend.run("S.daily.day"),-1);
  assert.equal(friend.run("Daily.link(UI.dailyShown,42)"),"https://example.test/orbit/?daily=20261220&beat=42&ref=orb_friend");
  for(const bad of ["today&beat=3","20991231&beat=3","bad&beat=3","20261220&beat=1&daily=20261220",...["","-1","12x","1e4","1.1","1234567890","01","3&beat=8"].map(x=>"20261220&beat="+x)]){
    const other=link("?daily="+bad);
    await other.run("RewardClock.pending");
    assert.equal(other.run("Daily.target(UI.dailyShown)"),null,bad);
  }
  const live = link("?ref=orb_daily&daily=today&lang=es");
  assert.equal(live.run("Daily.linkDay"), "today", "permanent link is distinct from an invalid date");
  await live.run("RewardClock.pending");
  assert.equal(live.run("UI.sheet"), "sh-daily");
  assert.equal(live.run("UI.dailyShown"), D20);
  assert.equal(live.run("S.daily.day"), -1, "opening a link doesn't use the try");
  live.run("RewardClock.epoch+=864e5; UI.renderDaily()");
  assert.equal(live.run("UI.dailyShown"), D20+1, "a permanent link follows the host's next day");
  assert.equal(live.run("Daily.fromLink('?daily=nope')"), -1, "old invalid-date fallback");
  console.log("ok: permanent Daily Orbit invitation uses the current host day");
  let l = link("?daily=20261219"); await l.run("RewardClock.pending");
  assert.equal(l.run("Daily.linkDay"), D20 - 1);
  l.run("UI.renderDaily()"); assert.equal(l.run("UI.dailyShown"), D20 - 1, "a past day opens that day");
  l.run("Game.startDaily(UI.dailyShown)"); assert.equal(l.run("Game.practice()"), true, "a past day is practice only");
  assert.equal(l.run("S.daily.day"), -1, "and it doesn't use today's try");
  l = link("?daily=20261220"); await l.run("RewardClock.pending"); l.run("UI.renderDaily()");
  assert.equal(l.run("UI.dailyShown"), D20); l.run("Game.startDaily(UI.dailyShown)"); assert.equal(l.run("Game.daily.counted"), true, "today's link = today's counted try");
  for (const s of ["?daily=20991231", "?daily=nope", "?daily=20250101"]) {
    l = link(s); await l.run("RewardClock.pending"); l.run("UI.renderDaily()");
    assert.equal(l.run("UI.dailyShown"), D20, `${s} opens today`);
  }
  assert.equal(link("?lang=es").run("Daily.linkDay"), null, "no daily link, no sheet");
  console.log("ok: share text (5 languages, practice, normal run, app without link), ?daily= past/today/future/bad");
}

// 6. ghost marker: after a miss it finds a release that lands, from the same orbit, and never changes the score
{
  const g = start(); let found = 0, perfect = 0;
  for (let k = 0; k < 20; k++) {
    g.run(`Game.runSeed=${100 + k}; Game.startRun(); Game.savesLeft=0; for(let i=0;i<${k % 6};i++) Game.capture(0); Game.superLeft=0`);
    const G = g.Game;
    // release pointing straight away from the target: a sure miss
    g.run("(()=>{const d=Game.dot,n=Game.next; d.orbR=d.orbRT; d.angle=Math.atan2(n.y-Game.cur.y,n.x-Game.cur.x)+Math.PI+(d.dir>0?-Math.PI/2:Math.PI/2); d.x=Game.cur.x+Math.cos(d.angle)*d.orbR; d.y=Game.cur.y+Math.sin(d.angle)*d.orbR; Game.onTap(0);})()");
    const before = [G.score, G.combo, G.rings, G.runPerfects].join();
    for (let i = 0; i < 600 && G.state === "playing"; i++) G.update(1 / 60);
    assert.equal(G.state, "dying", "the shot missed");
    assert.equal([G.score, G.combo, G.rings, G.runPerfects].join(), before, "the ghost changes nothing");
    if (G.ghost.on) { found++; if (G.ghost.perfect) perfect++; }
    // re-fly the ghost's own release through the scoring code (launchFlight, flightStep, classifyShot): it lands as marked
    if (G.ghost.on) {
      const res = g.run(`(()=>{const gh=Game.ghost,r=Game.rel,ring=Game.next,h=CONFIG.FLIGHT_STEP_S,f={},top=Game.camTarget();
        launchFlight(f,gh.x,gh.y,gh.a,r.dir); f.home=false; f.offL=-CONFIG.FLIGHT_OFF_SIDE_PX; f.offR=Game.playW+CONFIG.FLIGHT_OFF_SIDE_PX;
        f.offT=top-CONFIG.FLIGHT_OFF_TOP_PX; f.offB=top+Game.vh+CONFIG.FLIGHT_OFF_BOTTOM_PX;
        let t=gh.t; for(let i=0;i<2000;i++){ t+=h; const q=flightStep(f,ring,t,h); if(q===FLIGHT_CAPTURE) return classifyShot(f.perp,ring); if(q===FLIGHT_MISS) return "miss"; } return "miss"; })()`);
      assert.equal(res, G.ghost.perfect ? "perfect" : "hit", "the ghost's release lands as marked");
      assert.ok(Math.abs(G.ghost.t - G.rel.t) <= g.CONFIG.GHOST_SCAN_S + 1e-9);
    }
    let t = 0; for (let i = 0; i < 200 && G.state === "dying"; i++) { G.update(1 / 60); t += 1 / 60; }
    assert.equal(G.state, "over");
    if (G.ghost.on) assert.ok(t >= g.CONFIG.GHOST_DYING_S - 0.05, "slow-mo long enough to read the ghost");
  }
  assert.ok(found >= 18 && perfect >= 15, `ghost found on ${found}/20 misses (${perfect} PERFECT)`);
  console.log(`ok: ghost after a miss on ${found}/20 (${perfect} PERFECT), score untouched, slow-mo holds it`);
}
console.log("DAILY TEST: OK");
