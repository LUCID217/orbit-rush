# Balance simulator: automated players, 2026-12-20

Branch `or/balance-sim` (from `release/or-2026-12-20` `d37b512`). Tools only: **no change to `www/`**, nothing applied. Every recommendation below is **Eugene's call**.

## Method (short)
- `tools/sim-players.mjs` boots the real `www/index.html` headless (`tools/boot-game.mjs`, no browser) and drives the real game objects: `Game.startRun` and `spawnNext` (seeded `GRng` gameplay stream, a fresh seed per run), the orbit integrated exactly as `Game.update` does, `Game.launch` + the shared `flightStep()` for every flight, the real `capture()` (`classifyShot`, combo, SUPER, flips, score, live XP, missions, level-ups, looks peak), `freeSave`/`die`, `bankRun` (coins). Level effects on orbit speed, ring size and flip chance come from the real `S.level`.
- A player = reaction time + timing error + lapse. On each ring the player finds the **ideal release** (the frame whose real flight passes closest to the target centre) in the first orbit pass at least one reaction time after landing, then taps at ideal + N(0, sd) on the 60 Hz frame; a lapse is a tap with 4x the error. Bot = zero error. No revives, no ads, no streak bonus, no daily gift (so XP and coins are the floor).
- Seconds are game seconds (hitstop not counted); "minutes of play" adds 4 s per run for game over and retry. Runs that reach 600 rings are stopped and counted as endless.
- Re-run: `nice -n 10 node tools/sim-players.mjs --out _reports/sim-2026-12-20.json` then `node tools/sim-report.mjs _reports/sim-2026-12-20.json`. Test one change: `node tools/sim-players.mjs --variant '{"KNOB":value}' --profiles Beginner,Casual --runs 1000 [--level 50] [--career 360]`.
- **Model limits.** Profiles are assumptions, not measured players (the beginner median of 14 rings / 33 s looks plausible for the genre, but real playtests should recalibrate `PROFILES`). The model reads a moving target and a flip perfectly after its reaction time, so it **understates** how hard moving rings and flips feel to a human; its difficulty comes from orbit speed (timing error x angular speed) and ring size. Raw data: `_reports/sim-2026-12-20.json`.

## Results
Runs simulated: **63,642** in the main pass (13.2 min of one shared CPU) plus about 38,600 in the tested-change runs below: **about 102,000 runs** in all.

### Player profiles

| Profile | Reaction time (s) | Timing error sd (ms) | Lapse (4x error) |
| --- | --- | --- | --- |
| Beginner | 0.55 ± 0.15 | 85 | 5.0% |
| Casual | 0.42 ± 0.1 | 60 | 3.0% |
| Good | 0.34 ± 0.07 | 40 | 1.5% |
| Expert | 0.28 ± 0.05 | 25 | 0.5% |
| Bot | 0.25 ± 0 | 0 | 0.0% |

### Per run at level 1

| Profile | Score med | Score p90 | Rings med | Rings p90 | Secs med | PERFECT % | SUPER / run | runs with SUPER | x8 LEGENDARY / run | runs with x8 | Coins / min | XP / min | Endless (600 rings) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Beginner | 104 | 157 | 14 | 22 | 33.5 | 72 | 0.87 | 84% | 1.071 | 77% | 194.8 | 1577 | 0.0% |
| Casual | 154 | 242 | 22 | 33 | 41.6 | 76 | 1.141 | 96% | 2.057 | 97% | 253.5 | 2058 | 0.0% |
| Good | 273 | 371 | 37 | 49 | 59.1 | 81 | 1.423 | 96% | 3.639 | 100% | 321.5 | 2614 | 0.0% |
| Expert | 442 | 554 | 59 | 74 | 79.5 | 85 | 1.645 | 98% | 4.961 | 100% | 393.5 | 3192 | 0.0% |
| Bot | 4817 | 4833 | 600 | 600 | 647.3 | 100 | 0.867 | 87% | 1.033 | 100% | 552.4 | 4434 | 100.0% |

### Player level held fixed (same skill): median score / median rings

| Profile | L1 | L10 | L25 | L50 | L50 vs L1 |
| --- | --- | --- | --- | --- | --- |
| Beginner | 104 / 14 | 102 / 14 | 98 / 13 | 94 / 13 | -10% score, -7% rings |
| Casual | 154 / 22 | 147 / 21 | 144 / 20 | 137 / 19 | -11% score, -14% rings |
| Good | 273 / 37 | 264 / 36 | 251 / 35 | 241 / 33 | -12% score, -11% rings |
| Expert | 442 / 59 | 437 / 58 | 421 / 56 | 413 / 54 | -7% score, -8% rings |
| Bot | 4817 / 600 | – | – | 4817 / 600 | 0% score, 0% rings |

### Per-shot miss rate by condition, level 1 (all shots, free save included)

| Condition | Beginner | Casual | Good | Expert |
| --- | --- | --- | --- | --- |
| rings 0-4 (warm-up) | 7.28% | 1.71% | 0.37% | 0.03% |
| rings 5-7 | 4.56% | 1.22% | 0.17% | 0.03% |
| rings 8-10 (moving starts) | 10.44% | 4.15% | 0.6% | 0.08% |
| rings 11-14 | 18.89% | 8.07% | 1.54% | 0.08% |
| rings 15-24 | 25.46% | 13.66% | 3.99% | 0.33% |
| rings 25-39 | 26.36% | 18.49% | 8.8% | 1.89% |
| rings 40-59 | (1 shots) | 36.01% | 17.3% | 6.35% |
| rings 60+ | – | – | (73 shots) | 13.54% |
| rings 15-39, after a flip | 26.4% | 15.79% | 7.61% | 1.53% |
| rings 15-39, no flip | 25.39% | 14.76% | 6.16% | 1.18% |
| ring radius (n≥8) 34-40 | (9 shots) | 33.33% | 16.29% | 7.04% |
| ring radius (n≥8) 40-46 | 26.36% | 15.78% | 6.63% | 1.15% |
| ring radius (n≥8) 46+ | 16.22% | 7.33% | 1.39% | 0.09% |
| ring radius (n≥8) <34 | – | – | (3 shots) | 15.35% |
| after a flip | 21.55% | 14.22% | 8.54% | 4.7% |
| no flip | 15.33% | 9.73% | 5.37% | 3.28% |

### Where the run-ending miss happened (level 1)

| Profile | ring 0-4 | 5-7 | 8-14 | 15-24 | 25-39 | 40-59 | 60+ | on a moving ring | right after a flip | near miss (≤30 px) | ring radius med |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Beginner | 8% | 5% | 40% | 42% | 5% | 0% | 0% | 85% | 9% | 69% | 47 |
| Casual | 1% | 0% | 12% | 50% | 35% | 2% | 0% | 99% | 18% | 78% | 44 |
| Good | 0% | 0% | 1% | 9% | 50% | 39% | 1% | 100% | 30% | 84% | 40 |
| Expert | 0% | 0% | 0% | 0% | 5% | 48% | 47% | 100% | 32% | 92% | 36 |

### Ring spacing: TARGET_DIST_MIN 170 (now) vs 195 (max stays 250), level 1

| Profile | Score med 170 → 195 | Rings med 170 → 195 | Secs med 170 → 195 | Miss % rings 15-24, 170 → 195 | Coins/min 170 → 195 |
| --- | --- | --- | --- | --- | --- |
| Beginner | 104 → 96 (-8%) | 14 → 13 | 33.3 → 32.1 | 26.69% → 28.17% | 195.4 → 185.6 |
| Casual | 155 → 143 (-8%) | 22 → 20 | 41.8 → 39.8 | 13.44% → 15.72% | 253.9 → 243.2 |
| Good | 271 → 255 (-6%) | 37 → 35 | 58.9 → 57.2 | 3.71% → 4.89% | 323.4 → 311.2 |
| Expert | 442 → 422 (-5%) | 59 → 56 | 79.5 → 77.7 | 0.29% → 0.61% | 394.2 → 380.3 |

### Careers from a fresh save: minutes of play (incl. 4 s per run between runs) to reach a level, median of careers

| Profile | careers | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | L15 | L20 | L25 | L30 | L36 | L42 | L50 | L55 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Beginner | 6 | 0.6 | 0.6 | 1.1 | 1.3 | 1.9 | 2.9 | 3.2 | 4.1 | 6.2 | 17 | 36 | 65 | 106 | 170 | 254 | >361 | >361 |
| Casual | 6 | 0.8 | 0.8 | 0.9 | 1.2 | 1.7 | 2.4 | 2.8 | 3.6 | 4.6 | 14 | 28 | 50 | 82 | 131 | 196 | 306 | >360 |
| Good | 5 | 1.1 | 1.1 | 1.1 | 1.1 | 1.3 | 2.2 | 2.6 | 3.6 | 4.2 | 11 | 22 | 39 | 64 | 103 | 152 | 240 | 307 |
| Expert | 4 | 1.4 | 1.4 | 1.4 | 1.4 | 1.4 | 1.7 | 2.8 | 2.9 | 3.0 | 9.2 | 19 | 32 | 51 | 84 | 126 | 195 | 248 |

Coins earned by the end of each career (for buying looks):

| Profile | minutes | runs | coins | coins / min | final level |
| --- | --- | --- | --- | --- | --- |
| Beginner | 361 | 625 | 69588 | 193 | 48 |
| Casual | 360 | 508 | 89505 | 249 | 53 |
| Good | 316 | 326 | 100964 | 319 | 56 |
| Expert | 257 | 195 | 101249 | 395 | 56 |

### Tested changes (one change against "now", same seeds and profiles, level 1 unless stated)

| Change | Beginner score / runs with x8 | Casual score / runs with x8 | Good score / runs with x8 | Other effect |
| --- | --- | --- | --- | --- |
| now | 105 / 78% | 156 / 97% | 273 / 100% | |
| `SUPER_CHANCE [0.25,0.5]`, `SUPER_HITS_MAX 5` | 76 / 62% | 129 / 92% | 240 / 100% | runs with SUPER 84→63%, 96→81%, 96→83%; coins/min −12 to −20% |
| `PERFECT_FRACTION 0.45` | 96 / 73% | 142 / 93% | 255 / 100% | PERFECT rate −5 pp |
| `COMBO_BREAK_STEP 7` (a plain landing resets the combo) | 92 / 73% | 134 / 93% | 247 / 100% | |
| SUPER only at combo 5 (0.6), max 5 landings, combo reset | 50 / 52% | 111 / 89% | 202 / 100% | scores −25 to −50% |
| `MOVE_AMP_GROWTH 1.4` | 103 / – | 155 / – | – | no change in the model (see model limits) |
| `ORBIT_SPEED_GROWTH 0.035` | 103 | 166 | 305 | beginner miss % at rings 15-24 26.6→22.8; good +12% score |
| `FLIP_CHANCE_LEVEL 0` (at level 50) | – | 136 → 137 | 237 → 240 | no measurable effect |
| `XP_PER_POINT 5` (casual career) | | L10 5.0→8.8 min, L20 29→55, L30 84→163, L40 174→347 | | XP/min halves, missions XP unchanged |

## Findings
1. **No unfair spike.** The per-shot miss rate climbs smoothly with rings passed (casual: 1.7% in the warm-up, 4% at 8-10, 8% at 11-14, 14% at 15-24, 18% at 25-39). The steepest step is rings 8-14 for beginners (4.6% → 10.4% → 18.9%), where moving targets start and orbit speed has picked up; 40% of beginner deaths happen there. 69-92% of deaths are near misses (≤30 px), which is the "one more go" feel. Right after a flip the miss rate is only ~1 pp higher than without one at the same ring range (model reads flips instantly; humans may find them harsher).
2. **Experts don't trivialise it; only a frame-perfect bot does.** Expert (25 ms error) median 59 rings, p90 74, zero endless runs. A zero-error bot never dies (600-ring cap, 100%) because the clamps (`ORBIT_SPEED_MAX` 4.6, `TARGET_R_MIN` 30) keep perfect play possible forever. That only matters for auto-clickers on a future leaderboard.
3. **Level-based difficulty costs a returning player 7-12% score at level 50** for the same skill (orbit speed and ring size; the flip term has no measurable effect). Levels come fast (casual: L10 at ~5 min, L25 at ~50 min, L50 at ~5 h), so a best set in the first hour gets harder to beat later. It also means two players get different difficulty on the same rings, which a Daily Orbit with identical rings for everyone can't have.
4. **SUPER and x8 LEGENDARY are not rare.** SUPER happens in 84% (beginner) to 98% (expert) of runs. x8 LEGENDARY is reached in 77% of beginner runs and 97-100% of casual and better (2-5 times a run for good players). No config change tested gets it below ~50% of beginner / ~90% of casual runs, because SUPER landings are guaranteed PERFECTs that lift the combo, and the 55% PERFECT zone plus the soft combo break keep combos high. Making LEGENDARY a rare, spectacular payoff needs a small code change, not a number.
5. **Unlocks arrive in a flood, and coins beat XP.** 12 looks open between levels 2 and 10, in the first 3-6 minutes. All looks by level (L55): ~4 h (expert), ~5 h (good), more than 6 h (casual and beginner). Buying everything with coins costs 33,525 coins (Σ level × 45) = ~85 min (expert) to ~170 min (beginner) at 195-395 coins/min, and the next locked look (level ~11, 495 coins) costs about 2 minutes of play. So the coin route is 2-3 times faster than the XP route and makes the level gate mostly irrelevant, which matches Eugene's "looks gated by XP and the shop do the same thing".
6. **Ring spacing 170 vs 195:** 195 is simply harder for everyone: −8% median score for beginner and casual, −5 to −6% for good and expert, about 1-2 runs shorter, +1 to +2 pp miss at rings 15-24 (a longer flight turns the same timing error into a bigger sideways miss). No fairness gain. Keep 170 unless the visuals need the room.

## Recommended changes (ranked; none applied; all Eugene's call)
1. **Level-independent difficulty:** `ORBIT_SPEED_LEVEL` 0.018 → 0, `TARGET_R_LEVEL` 0.5 → 0, `FLIP_CHANCE_LEVEL` 0.002 → 0. Expected: a level-50 player plays exactly the level-1 game (+8-14% score back), bests stay comparable, and a Daily Orbit is fair for everyone. Difficulty still ramps every run by rings passed. **Eugene's call.**
2. **Pick one unlock route, or make coins the slow one:** if both stay, `LOOK_COIN_PER_LEVEL` 45 → 150 (everything = 111,750 coins ≈ 7.3 h casual, ≈ 9.5 h beginner; next look at level 11 ≈ 6.5 min of play). That makes buying a shortcut rather than the default. Cleaner: XP gates the looks and coins buy something else (revives, gift boosts). **Eugene's call (design).**
3. **Slow the first hour of levels:** `XP_PER_POINT` 10 → 5 (measured: casual L10 at 8.8 min instead of 5, L30 at 2.7 h instead of 1.4 h, L40 at 5.8 h). Optionally spread the early looks (`LOOK_LVL_SKIN`/`LOOK_LVL_WORLD` start at 2 and 3; e.g. move the first 12 to levels 2-20) so a new look lands every few minutes, not every 30 seconds. **Eugene's call.**
4. **Make LEGENDARY rare (code, not config):** fire the LEGENDARY celebration on a streak of real PERFECTs (for example `perfectRow` reaching 10, SUPER landings not counted), or let SUPER landings stop at x7. Check the rate with this simulator before shipping (target: under 10% of casual runs). If SUPER should also feel rarer: `SUPER_CHANCE` [0.5, 0.8] → [0.25, 0.5], `SUPER_HITS_MAX` 8 → 5 (SUPER in 63% / 81% of beginner / casual runs; costs 12-20% coins/min). **Eugene's call.**
5. **Keep `TARGET_DIST_MIN` at 170** (195 costs 5-8% score, no upside measured). **Eugene's call.**
6. **Only if real playtests show beginners dying at rings 8-14:** `ORBIT_SPEED_GROWTH` 0.045 → 0.035 (beginner miss at rings 15-24: 26.6% → 22.8%; good players +12% score). Not recommended blind; the curve is already smooth. **Eugene's call.**

## Done / blocked / needs Eugene / playbook
- Done: `tools/sim-players.mjs` (simulator, `--variant` mode), `tools/sim-report.mjs` (tables), raw data `_reports/sim-2026-12-20.json`. Not wired into `check.sh` (it is a 13-minute analysis, not a test).
- Blocked: nothing.
- Needs Eugene: E1 recommendations 1-6 above (yes/no each). E2 once 5 real players exist, compare their first-run rings with the Beginner profile and recalibrate `PROFILES`.
- Playbook: a headless "bot players on the real logic" simulator is cheap (one file, reuses the test boot) and answers balance questions before any players exist; worth having for Monster Fusion's economy too.

## Check
`bash tools/check.sh` on this branch: everything passes except two browser timing checks that fail only under load (the box ran four helpers at a load average of 5-7 on 2 CPUs). `test-look` checks frame work p95 < 8 ms and measured 8.4 and 13.1 ms. `test-tabs` failed inside the full check and passed on its own. This branch changes nothing in `www/`, so neither result comes from it.
