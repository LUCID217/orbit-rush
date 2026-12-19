#!/usr/bin/env node
// Audit fixes (20 Dec 2026), one block each. Deterministic; no browser needed.
//   1. score milestones: one landing that adds several points fires every threshold it crosses, once each
//   2. camera: the target ring is fully on screen at every release (412x915 and 360x740), fast releases included
//   3. gameplay stream: the same run seed deals the same rings, flips and SUPERs with FX high, FX low and reduced motion
//   4. game over: no best-score praise for a first run of 0; the miss line is early / late, never raw pixels
//   5. Space: a focused on-screen control keeps its Space, a held key never repeats a release
//   6. Looks picker: the Classic tile shows the orb the game draws
// Usage: node tools/test-audit.mjs [path/to/index.html]   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const file = process.argv[2];
const start = (w = 480, h = 800, seed = 12345) => {
  const g = boot(new Map(), { file, seed, globals: { innerWidth: w, innerHeight: h } });
  if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
  g.Game.resize();
  return g;
};
// what Game.frame() does, without the draw
const frame = (G, dt) => { if (G.fx.hitstop > 0) G.fx.hitstop -= dt; else { G.time += dt; G.update(dt); } };

/* ── 1. milestones ─────────────────────────────────────────────────── */
{
  const { Game: G, CONFIG } = start();
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(eq(G.milestonesCrossed(3, 12), [5, 10]), "3 → 12 crosses 5 and 10");
  ok(eq(G.milestonesCrossed(96, 160), [100, 150]), "96 → 160 crosses 100 and 150");
  ok(eq(G.milestonesCrossed(5, 9), []) && eq(G.milestonesCrossed(4, 5), [5]), "no repeat of a milestone already passed; landing exactly on one fires it");
  // through real landings: a PERFECT at a high combo adds several points at once
  G.startRun();
  const fired = [];
  const real = G.float.bind(G);
  G.float = (x, y, txt, ...rest) => { const m = /^— (\d+) —$/.exec(txt); if (m) fired.push(+m[1]); return real(x, y, txt, ...rest); };
  CONFIG.SUPER_CHANCE = CONFIG.SUPER_CHANCE.map(() => 0);
  for (let i = 0; i < 40; i++) { G.dot.mode = "orbit"; G.dot.x = G.next.x; G.dot.y = G.next.y; G.capture(0); G.fx.hitstop = 0; }
  const want = G.milestonesCrossed(0, G.score);
  ok(G.score > 100 && eq(fired, want), `40 PERFECT landings (score ${G.score}): every milestone fired once, in order (${fired.join(",")})`);
  G.float = real;
}

/* ── 2. camera keeps the target on screen at every release ─────────── */
for (const [w, h] of [[412, 915], [360, 740]]) {
  for (const policy of ["instant", "first-hit", "perfect"]) {
    const { Game: G, CONFIG, S } = start(w, h, 4242);
    CONFIG.SUPER_CHANCE = CONFIG.SUPER_CHANCE.map(() => 0);   // SUPER homes every shot; keep real aiming
    let releases = 0, visible = 0, worst = "";
    G.startRun();
    let since = 0;
    for (let f = 0; f < 60 * 60 * 4 && releases < 300; f++) {
      if (G.state === "over" || G.state === "menu") { S.best = 0; G.startRun(); since = 0; }
      if (G.state === "playing" && G.dot.mode === "orbit") {
        since++;
        const pred = G.predictRelease();
        const go = policy === "instant" ? since >= 1 : policy === "first-hit" ? pred !== "miss" : pred === "perfect" || since > 240;
        if (go) {
          releases++;
          if (G.targetInView()) visible++; else if (!worst) worst = `run ring ${G.rings}, ${since} frame(s) after landing`;
          G.onTap(); since = 0;
        }
      }
      frame(G, 1 / 60);
      if (G.state === "dying") { for (let i = 0; i < 400 && G.state === "dying"; i++) frame(G, 1 / 60); }
      if (G.state === "over") { G.state = "menu"; }
    }
    ok(releases >= 100 && visible === releases, `${w}x${h}, ${policy} releases: target fully on screen at ${visible}/${releases} releases${worst ? " (first miss: " + worst + ")" : ""}`);
  }
}

/* ── 3. gameplay stream is separate from presentation ──────────────── */
{
  const play = mode => {
    const g = start(412, 915, 999 + mode.length);   // a different Math.random seed per mode on purpose
    const { Game: G, S, CONFIG } = g;
    S.lowFX = mode === "low";
    G.lowFX = () => S.lowFX;
    g.run("Look").still = mode === "still";
    CONFIG.SUPER_CHANCE = CONFIG.SUPER_CHANCE.map(() => 0.5);
    G.runSeed = 20261220;
    G.startRun();
    const log = [];
    const ringOf = r => [r.x, r.y, r.r, r.moveAmp, r.movePhase].map(v => Math.round(v * 1000)).join("/");
    log.push(ringOf(G.next));
    for (let shot = 0; shot < 60 && G.state === "playing"; shot++) {
      // release on the first frame the light says PERFECT (presentation never affects that)
      for (let i = 0; i < 600 && G.predictRelease() !== "perfect"; i++) { G.time += 1 / 60; G.update(1 / 60); }
      G.onTap();
      for (let i = 0; i < 600 && G.dot.mode === "fly" && G.state === "playing"; i++) { G.time += 1 / 60; G.update(1 / 60); }
      if (mode !== "high") Math.random();             // presentation draws more or less: must not matter
      log.push(ringOf(G.next) + " dir" + G.dot.dir + " super" + G.superLeft);
    }
    return { log: log.join("|"), shots: log.length, seed: G.seedUsed };
  };
  const hi = play("high"), lo = play("low"), still = play("still");
  ok(hi.shots > 30 && hi.seed === 20261220, `the run uses the fixed gameplay seed (${hi.shots - 1} landings played)`);
  ok(hi.log === lo.log, "same seed, FX high vs FX low: identical rings, flips and SUPERs");
  ok(hi.log === still.log, "same seed, FX high vs reduced motion: identical rings, flips and SUPERs");
  // the SUPER odds and flip odds are unchanged: a roll is below the chance exactly as often as before
  const { Game: G, CONFIG, run } = start();
  const gr = run("GRng"); gr.seed(1);
  let n = 0, sum = 0; for (let i = 0; i < 20000; i++) { const v = gr.next(); if (v < 0 || v >= 1) n++; sum += v; }
  ok(n === 0 && Math.abs(sum / 20000 - 0.5) < 0.01, "the gameplay stream is uniform on [0, 1) (odds stay as configured)");
  const keys = Object.keys(G.constructor === Object ? run("DEFAULT_SAVE") : {});
  ok(!keys.some(k => /seed/i.test(k)), "the save gains no seed field");
}

/* ── 4. game over wording ──────────────────────────────────────────── */
{
  const { Game: G, S, run } = start();
  // keep one stub per element id, so a written textContent can be read back
  run(`(()=>{ const m=new Map(), o=document.getElementById; document.getElementById=id=>{ if(!m.has(id)) m.set(id,o(id)); return m.get(id); }; })()`);
  const tr = run("tr"), $ = run("$");
  const text = id => String($(id).textContent);
  S.best = 0; G.startRun(); G.missMargin = 142; G.missEarly = false;
  run("UI").gameOver();
  ok(text("o-head") === tr("head_zero") && text("o-head") !== tr("head_tied"), "a first run that scored 0 gets no 'tied your best' praise");
  ok(!/px|\d/.test(text("o-miss")) && text("o-miss") === tr("too_late") + " · " + tr("tip_green"), `a wide miss says late plus how to line it up ("${text("o-miss")}")`);
  G.missMargin = 12; G.missEarly = true;
  ok(G.missText() === tr("just_early"), "a near miss says just early / just late");
  // early vs late from the release itself: orbiting with dir, the tangent turns toward a target just ahead
  G.startRun();
  const d = G.dot, n = G.next;
  const place = (ahead) => {                 // put the dot so the target sits slightly ahead of / behind the tangent
    d.mode = "orbit"; d.dir = 1;
    const ta = Math.atan2(n.y - G.cur.y, n.x - G.cur.x);
    d.angle = ta - Math.PI / 2 + (ahead ? -0.9 : 0.9);
    d.x = G.cur.x + Math.cos(d.angle) * d.orbR; d.y = G.cur.y + Math.sin(d.angle) * d.orbR;
    G.launch(d);
  };
  place(true); const e1 = G.releasedEarly();
  place(false); const e2 = G.releasedEarly();
  ok(e1 === true && e2 === false, "a release before the tangent reaches the target is early, after it late");
  // and against real shots: sweep one orbit; the misses right before the landing window are early, right after it late
  {
    G.startRun(); G.dot.dir = 1;
    const seq = [];
    for (let i = 0; i < 400; i++) { G.time += 1 / 120; G.update(1 / 120); const p = G.predictRelease(); G.launch(G.dot); seq.push([p, G.releasedEarly()]); }
    const firstHit = seq.findIndex(([p]) => p !== "miss");
    let lastHit = firstHit; while (lastHit + 1 < seq.length && seq[lastHit + 1][0] !== "miss") lastHit++;
    const before = seq[firstHit - 1], after = seq[lastHit + 1];
    ok(firstHit > 0 && before && after && before[1] === true && after[1] === false, `real sweep: the miss just before the landing window reads early, just after it late`);
  }
  // every language has the new words
  const STR = run("STR"), keys = ["head_zero", "just_early", "just_late", "too_early", "too_late", "tip_green", "tip_aim"];
  const langs = Object.keys(STR);
  ok(langs.length >= 5 && langs.every(l => keys.every(k => typeof STR[l][k] === "string" && STR[l][k].length > 0)), `the new lines are in every STR language (${langs.join(", ")})`);
  ok(langs.every(l => !("missed_by" in STR[l]) && !("near_px" in STR[l])), "no raw-pixel lines are left in STR");
}

/* ── 5. Space ──────────────────────────────────────────────────────── */
{
  const g = start();
  const { Game: G, fire } = g;
  G.startRun();
  let taps = 0; const real = G.onTap.bind(G); G.onTap = (...a) => { taps++; return real(...a); };
  const key = (target, repeat = false) => { let prevented = false; fire("keydown", { code: "Space", repeat, target, timeStamp: 0, preventDefault() { prevented = true; } }); return prevented; };
  const el = (tag, shown = true) => ({ tagName: tag, disabled: false, getClientRects: () => (shown ? [1] : []), closest: sel => (sel === "#crew" ? null : sel.split(",").some(s => s.trim().split(/[\[.#]/)[0] === tag) ? el(tag, shown) : null) });
  const body = { closest: () => null };
  key(body); ok(taps === 1, "Space on the page releases");
  key(body, true); ok(taps === 1, "a held Space (key repeat) doesn't release again");
  const p1 = key(el("button")); ok(taps === 1 && !p1, "Space on a focused, visible button is the button's (no release, default kept)");
  key(el("input")); key(el("select")); ok(taps === 1, "…same for a focused input and select");
  key(el("button", false)); ok(taps === 2, "a focused button that is hidden (a closed menu) doesn't swallow Space");
  G.onTap = real;
}

/* ── 6. Looks picker Classic tile ──────────────────────────────────── */
{
  const { S, run } = start();
  const UI = run("UI");
  S.equip.skin = 0;
  ok(/assets\/hero\/orb\.webp/.test(UI.classicOrbPic()), "default skin: the Classic tile shows the rendered Classic orb the game draws");
  // 2026-12-20: shop orbs have their own Looks tiles, so Classic is always shop orb 0 and a shop orb shows its own gem
  S.equip.skin = 3;
  ok(/assets\/hero\/orb\.webp/.test(UI.classicOrbPic()) && !/hero\/orb/.test(UI.shopPic("skin", 3)), "Classic is always the Classic orb; a shop orb's tile shows that orb's own gem");
}

console.log(fails ? "AUDIT TEST: FAIL" : "AUDIT TEST: OK");
process.exit(fails ? 1 : 0);
