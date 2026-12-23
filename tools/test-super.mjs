#!/usr/bin/env node
// SUPER (ADR 0008, 2026-12-18): a visible streak reward.
//   · starts only when a PERFECT lifts the combo to a SUPER_TRIGGER_COMBOS value
//   · lasts SUPER_HITS_MIN..SUPER_HITS_MAX landings (both ends reached)
//   · can't fail: real flights released at any moment of the orbit all land PERFECT, no free save used
//   · each SUPER landing scores combo × SUPER_SCORE_MULT
//   · respects SUPER_COOLDOWN_S after it ends
//   · the save gains no SUPER field
// Usage: node tools/test-super.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const g = boot(new Map(), { seed: 7, globals: { location: { protocol: "file:", search: "?classic=1" } } });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const { Game, S, CONFIG } = g;
const step = n => { for (let i = 0; i < n; i++) { Game.time += 1 / 60; Game.update(1 / 60); } };
const forcedPerfect = () => { const d = Game.dot; d.mode = "orbit"; d.x = Game.next.x; d.y = Game.next.y; Game.capture(0); Game.fx.hitstop = 0; };
const saveKeys = () => Object.keys(S).join(",");

// 1. triggers only at the configured combos
CONFIG.SUPER_CHANCE = [1, 1];
Game.startRun();
const keys0 = saveKeys();
const startedAt = [];
for (let c = 2; c <= 12; c++) {
  Game.superLeft = 0; Game.superEndT = -1e9; Game.combo = c;
  if (Game.maybeSuper(Game.cur)) startedAt.push(c);
}
ok(JSON.stringify(startedAt) === JSON.stringify(CONFIG.SUPER_TRIGGER_COMBOS), `with chance 1, SUPER starts only at combo ${CONFIG.SUPER_TRIGGER_COMBOS} (got ${startedAt})`);
CONFIG.SUPER_CHANCE = [0, 0];
Game.startRun();
for (let i = 0; i < 10; i++) forcedPerfect();
ok(Game.superLeft === 0 && Game.combo >= 6, "with chance 0, a long PERFECT streak never starts SUPER");

// 2. duration within MIN..MAX, both ends reached
CONFIG.SUPER_CHANCE = [1, 1];
const seen = new Set();
for (let i = 0; i < 400; i++) { Game.superLeft = 0; Game.superEndT = -1e9; Game.combo = 3; Game.maybeSuper(Game.cur); seen.add(Game.superLeft); }
const lens = [...seen].sort((a, b) => a - b);
ok(lens[0] === CONFIG.SUPER_HITS_MIN && lens[lens.length - 1] === CONFIG.SUPER_HITS_MAX && lens.length === CONFIG.SUPER_HITS_MAX - CONFIG.SUPER_HITS_MIN + 1,
  `SUPER lasts ${CONFIG.SUPER_HITS_MIN}..${CONFIG.SUPER_HITS_MAX} landings (seen ${lens})`);

// 3. starts from a real streak, can't fail, score multiplied
let runs = 0, landings = 0, allGood = true, multGood = true;
for (let r = 0; r < 12; r++) {
  Game.startRun(); Game.superEndT = -1e9;
  forcedPerfect(); forcedPerfect();                       // combo 1 → 2 → 3: SUPER starts
  if (Game.superLeft < CONFIG.SUPER_HITS_MIN) { allGood = false; break; }
  runs++;
  const saves = Game.savesLeft;
  while (Game.superLeft > 0) {
    step(Math.floor(Math.random() * 150));                // release at any point of the orbit
    const score0 = Game.score, combo0 = Game.combo, left0 = Game.superLeft;
    Game.onTap();
    for (let i = 0; i < 600 && Game.dot.mode === "fly" && Game.state === "playing"; i++) { step(1); Game.fx.hitstop = 0; }
    const comboNow = Game.combo;
    if (Game.state !== "playing" || Game.savesLeft !== saves || Game.superLeft !== left0 - 1 || comboNow !== combo0) { allGood = false; break; }   // 2026-12-20: a SUPER landing never raises the combo (tiers count real PERFECTs only)
    if (Game.score - score0 !== comboNow * CONFIG.SUPER_SCORE_MULT) multGood = false;
    landings++;
  }
  if (!allGood) break;
}
ok(allGood && runs === 12, `SUPER can't fail: ${landings} real releases at random moments in ${runs} SUPERs all landed PERFECT, no free save used, combo held (no tier climb)`);
ok(multGood, `each SUPER landing scores combo × ${CONFIG.SUPER_SCORE_MULT}`);
ok(Game.superLeft === 0 && Game.superEndT === Game.time, "SUPER ends after its landings and stamps its end time");

// 4. cooldown
Game.combo = 2; forcedPerfect();
ok(Game.combo === 3 && Game.superLeft === 0, `no new SUPER within ${CONFIG.SUPER_COOLDOWN_S}s of the last one`);
// one frame past the cooldown: Game.time is a sum of 1/60 steps, so "+ exactly SUPER_COOLDOWN_S" can land a
// rounding error short of it ((t+25)-t < 25) and the check then depends on the random step count above
Game.time += CONFIG.SUPER_COOLDOWN_S + 1 / 60; Game.combo = 2; forcedPerfect();
ok(Game.superLeft > 0, "after the cooldown it can start again");

// 5. outside SUPER, flights don't home (normal play unchanged)
Game.superLeft = 0; Game.launch(Game.sim);
ok(Game.sim.home === false, "outside SUPER a release doesn't home");

// 6. save unaffected
ok(saveKeys() === keys0 && !/super/i.test(JSON.stringify(g.DEFAULT_SAVE)), "the save gains no SUPER field");

console.log(fails ? "SUPER TEST: FAIL" : "SUPER TEST: OK");
process.exit(fails ? 1 : 0);
