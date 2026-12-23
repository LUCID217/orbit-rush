#!/usr/bin/env node
// Balance changes 2026-12-20 (balance sim, report _reports/2026-12-20-balance-sim.md):
//   · player level never changes difficulty: orbit speed, ring size and flip chance depend on run progress only
//   · combo tiers (×2 PERFECT … ×8 LEGENDARY) count only real PERFECTs: a SUPER landing scores ×2 but holds the combo
//   · XP = points × XP_PER_POINT (5)
//   · one early-buy price: painted looks and tiers both cost their opening level × LOOK_COIN_PER_LEVEL (150)
// Usage: node tools/test-balance.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const g = boot(new Map(), { seed: 11, globals: { location: { protocol: "file:", search: "?classic=1" } } });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const { Game, S, CONFIG } = g;
const forcedPerfect = () => { const d = Game.dot; d.mode = "orbit"; d.x = Game.next.x; d.y = Game.next.y; Game.capture(0); Game.fx.hitstop = 0; };

// 1. level-free difficulty
const curve = () => [0, 5, 10, 20, 40, 80].map(n => [Game.orbitSpeed(n), Game.targetR(n), Game.flipChance(n)].join(",")).join("|");
S.level = 1; const c1 = curve(); S.level = 60; const c60 = curve(); S.level = 1;
ok(c1 === c60, "orbit speed, ring size and flip chance are the same at level 1 and level 60");

// 2. SUPER landings hold the combo; real PERFECTs climb it
CONFIG.SUPER_CHANCE = [1, 1]; Game.startRun(); Game.superEndT = -1e9;
forcedPerfect(); forcedPerfect();                                   // combo 3: SUPER starts
const held = Game.combo, left = Game.superLeft; let same = true;
while (Game.superLeft > 0) { const s0 = Game.score; forcedPerfect(); if (Game.combo !== held || Game.score - s0 !== held * CONFIG.SUPER_SCORE_MULT) same = false; }
ok(left > 0 && same && Game.peakCombo === held, `SUPER (${left} landings) scores ×${CONFIG.SUPER_SCORE_MULT} at combo ×${held} and never raises it (peak ×${Game.peakCombo})`);
CONFIG.SUPER_CHANCE = [0, 0];
for (let i = 0; i < 10; i++) forcedPerfect();
ok(Game.combo === CONFIG.COMBO_MAX && Game.peakCombo === CONFIG.COMBO_MAX, "real PERFECTs after SUPER still climb to ×8 LEGENDARY");

// 3. XP per point
CONFIG.SUPER_CHANCE = [0, 0]; Game.startRun();
const xp0 = Game.runXPGained, sc0 = Game.score; forcedPerfect();
ok(CONFIG.XP_PER_POINT === 5 && Game.runXPGained - xp0 >= (Game.score - sc0) * 5 && Game.runXPGained - xp0 < (Game.score - sc0) * 10, `a landing pays points × ${CONFIG.XP_PER_POINT} XP (multipliers aside)`);

// 4. one early-buy price
const tiersOk = [1, 2, 5, 10, 20, 40].every(i => g.run(`coinPrice(${i})`) === g.run(`tierLevel(${i})`) * CONFIG.LOOK_COIN_PER_LEVEL);
const painted = g.run(`LOOK_SKINS.filter((e,i)=>CONFIG.LOOK_LVL_SKIN[i]>0).every(e=>Looks.price("skin",e.id)===Looks.lvl("skin",e.id)*CONFIG.LOOK_COIN_PER_LEVEL)`);
ok(CONFIG.LOOK_COIN_PER_LEVEL === 150 && tiersOk && painted, `tiers and painted looks cost level × ${CONFIG.LOOK_COIN_PER_LEVEL} coins to buy early (tier 1: ${g.run("coinPrice(1)")}, tier 10: ${g.run("coinPrice(10)")})`);

console.log(fails ? `BALANCE TEST: FAIL (${fails})` : "BALANCE TEST: OK");
process.exit(fails ? 1 : 0);
