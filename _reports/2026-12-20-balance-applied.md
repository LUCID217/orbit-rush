# Balance applied on release/or-2026-12-20 (2026-12-20, Eugene approved 15:27)

Merged `or/balance-sim` (999edd9, tools only) and applied, no save change (levels, XP, owned looks untouched):
1. Player level no longer changes difficulty: `ORBIT_SPEED_LEVEL`, `TARGET_R_LEVEL`, `FLIP_CHANCE_LEVEL` = 0 (run progress only; Daily already fixed at level 1).
2. A SUPER landing (homed) scores ×2 at the combo it has but never raises the combo, so the tier ladder (×2 PERFECT … ×8 LEGENDARY), `peakCombo`, the breakdown and the share card all count real PERFECTs only (one value, `Game.combo`/`peakCombo`).
3. `XP_PER_POINT` 10 → 5.
4. `LOOK_COIN_PER_LEVEL` 45 → 150. One early-buy formula for every look: **price = opening level × 150**; painted looks `Looks.price = LOOK_LVL × 150`, tiers `coinPrice(i) = tierLevel(i) × 150` (old curve 90·i^1.35 and its two CONFIG knobs retired). Tier 1 = 450 (was 90), tier 10 = 1,800 (was 2,015), tier 30 = 25 × 150 = 3,750 (was 8,880).
5. Ring spacing unchanged (170).
Test: `tools/test-balance.mjs` (in check.sh). `test-super` now expects the combo held during SUPER; `test-daily` compares normal runs with the old build's level knobs at 0.

## Sim on the merged build (`tools/sim-players.mjs --variant '{}' --runs 1250 --career 600`, 10,000 runs + careers; raw `_reports/sim-2026-12-20-applied.json`)
| Profile | runs reaching ×8 LEGENDARY (was, report) | min to L10 | min to L30 | coins/min | XP/min |
|---|---|---|---|---|---|
| Beginner | 13–15% (77%) | 16–18 | 315 | 140 | 513 |
| Casual | 52–54% (97%) | 12 | 220–227 | 195 | 735 |
| Good | 96% (100%) | 9 | 151–156 | 274 | 1,067 |
| Expert | 100% | 6–7 | 118–121 | 353 | 1,390 |

Buy-early everything: all painted looks = 111,750 coins (casual ≈ 570 min, 9.5 h; beginner ≈ 13 h). Every tier that opens by level 55 as well (480 tiers in 5 tabs) = 2,392,500 more coins: effectively unreachable by coins, as intended (levels open them).

## Needs Eugene
- E1. The rule as asked does not reach the <10% target for casual players (52%): the warm-up rings (0–7) give near-certain PERFECTs, so a casual player still strings 7 together. Checked: even a full combo reset on a plain landing (`COMBO_BREAK_STEP` 7) leaves casual at 39% and costs 12% coins/min. Hitting <10% needs a further call, e.g. LEGENDARY on a row of 10 real PERFECTs (sim report recommendation 4) or warm-up rings not counting toward the tier. Not applied.
- E2. Coins/min fell (casual 253 → 195) because SUPER landings now score at the held combo, not a climbing one.

## Playbook
- Rerun the balance sim on the integrated build after any merge that touches scoring; lane numbers drift once lanes combine.

## LEGENDARY after 10 real PERFECTs (Eugene 16:18) + review 2 F1/F2/F4
- Rule: the celebration tier follows the real-PERFECT streak `Game.tierRun` (SUPER landings neither count nor break it; a plain landing, free save or miss resets it). `Game.tierRank(s)`: s PERFECTs in a row → ×(s+1)'s word (1 PERFECT, 2 GREAT, 3 AWESOME, 4 AMAZING, 5 INCREDIBLE, 6–9 UNSTOPPABLE), s ≥ `LEGENDARY_STREAK` (10) → ×8 LEGENDARY. The score multiplier `combo` is unchanged. Live words/sounds/LEGENDARY payoff, breakdown, share text, share card and the Crew offer all read `Game.peakTier`; the daily record keeps it as `daily.tier` (additive field in `daily`, 0 = older record → falls back to combo).
- Sim (F2 fix: PERFECT counted by `runPerfects`), 10,000 runs, raw `_reports/sim-2026-12-20-legendary10.json`. Runs reaching LEGENDARY: Beginner 1–2%, Casual 12–14%, Good 59%, Expert 98%. PERFECT rate 72/77/81/86%. Coins/min 140/197/273/353.
- Casual is still just above the <10% target at 10 in a row; tested: 11 in a row → 9.1%, 12 → 5.7% (one CONFIG knob, `LEGENDARY_STREAK`). Eugene's call.
