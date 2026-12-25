# Orbit Rush: what the game can produce (clip timing sheet)

Read this before writing any clip brief. Never put a length, wait or ordering target in a brief without checking it against these numbers and doing the sums. Measured 21 Dec 2026 by job 261221-0806 on `output/wt-film` (868d43f), level-10 test save, 56 seeds, 542 shots, 60 fps stepped clock. Raw log: `output/glowup-r2/search.jsonl`; stats: `output/glowup-r2/stats.mjs`. Re-measure after any release that changes ring spacing, orbit speed or SUPER rules.

## Facts
- **Flight** (tap to landing): 8 to 22 frames, median 15 (0.13 to 0.37 s).
- **Orbit wait** before the next tap, outside SUPER: median 40 frames (0.67 s). Only 37 of 159 waits are 18 frames or less.
- **Orbit wait during SUPER:** short, about 16 to 19 frames in the tight runs found.
- **SUPER can start only on combo 3 or combo 5**, which is the 2nd or the 4th PERFECT in a row. "Five PERFECTs, then SUPER" cannot happen.
- **Run start:** nothing can be released in the first 6 frames after PLAY (the run has an intro). Earliest useful release is around 40 frames in; start a clip at or just before the release frame.
- **A run with every wait at 18 frames or less** has about 33 frames per landing: 7 landings is at most about 4.2 s of play. A tight 6-landing run is about 3.65 s (seed 1: waits 19/16/16/16/16, SUPER on landing 2).
- **Runs with SUPER on the 4th PERFECT always include at least one long orbit wait** before it (none of 56 seeds had every wait at 24 frames or less).
- A script search costs about 50 s per seed headless.

## What that means for clips
- No dead waits = a short clip: about 3.7 s of play plus the end card, about 5 s in total.
- A longer clip (7 s and up) contains orbit waits of about 0.7 s each unless the footage is cut or sped up.
- "SUPER late in the clip" and "no dead waits" cannot both hold in one unedited run.

## Whole-frame activity (100 ms beat check, 135x240 grey, mean absolute frame difference)
- Orb orbiting or in flight on a still camera: 0.5 to 0.9.
- A landing flash: 9 to 22. A SUPER burst: 12 to 22.
- A frozen frame: under 0.1.

## Planets build (or/planets-shooters-2026-12-21, 63d49d7), measured 21 Dec 2026 by job 261221-1425
Level-60 save (schema 2), 94 seeds, 1126 shots, 60 fps stepped clock, find mode with a minimum 25-frame orbit wait after
every landing (SUPER shots too). Raw log: `output/planets-chain/search.jsonl`; stats: `node tools/clips/planets/plan.mjs --stats`.
- **Flight** (tap to landing): 5 to 22 frames, median 14 (unchanged from the old build).
- **Orbit wait** at a 25-frame floor: outside SUPER median 60 frames (1.0 s), 35% of waits are 45 frames or less, 90th
  percentile about 200 frames (the next PERFECT chance can be a whole orbit away). Inside SUPER every wait is the floor (25).
- **SUPER starts early in almost every run** (landing 2 or 4 = combo 3 or 5, as before) and lasts 4 to 8 landings; so
  "SUPER in the second half" was not found in any 11-landing window. 0 misses and 0 shields in 94 seeds (PERFECT aim).
- **11 landings in a row at a calm pace:** L1 to L11 is 397 to 470 frames (6.6 to 7.8 s) in the best windows; a clip
  with 0.4 s before landing 1, about 0.5 s after L11 (more if the payoff look needs it to reach 1.2 s) and a 0.9 s end card
  is 9.2 to 9.7 s in total.
- **Tiers over 94 seeds** (an 11-landing window with every wait at most N frames): <= 45: 3 seeds; <= 55: 8; <= 70: 26.
- **Landing gap inside SUPER:** about 35 to 45 frames, so a look held for 2 landings is 1.25 to 1.5 s (just over the 1.2 s floor).
- **Whole-frame activity (100 ms slices):** the planets build's camera swoops between rings, so play during SUPER reads
  3 to 13 almost all the time; the quiet slices are orbit waits before SUPER (0.5 to 2.5). Landing flash 9 to 20.
- Filming: ~180 ms a frame with 3 takes at once (≈ 60 ms a frame overall), 574 frames a take.

## Live build (origin/main b3df47e, earned RUSH), measured 25 Dec 2026 by job 261225-1220
Level-60 save (schema 2), seeds 121-260 (140), headless stepped clock, `tools/clips/live/search.mjs` (no filming).
Two tap policies: A = PERFECT preferred, a plain hit after 32 frames of waiting (20-frame floor); B = first capture after
16 frames (RUSH floor 18). Runs are counted from landing 1 until the first wait over 45 frames.
Raw log: `output/live-chain/search.jsonl`; scripts for the ten best: `tools/clips/scripts/live/`.
- **SUPER is gone from ordinary Play. RUSH replaces it:** 9 meter segments, earned by landings (first-lap PERFECT 3, hit 2),
  then 3-8 auto-locked shots. In the ten best runs it starts on landing 4 or 5.
- **Most runs cannot hold 45-frame waits:** A: 134 of 140 seeds stop at 1-3 landings; B (139 finished): 126 stop at 1-4.
  9 landings or more: 13 seeds (either policy). No run of 13 landings was found.
- **Inside RUSH every wait is the floor** (18 or 20 frames). The long waits are before RUSH and after it ends.
- **First landing** is 40 frames or more after PLAY in every run, so "landing 1 inside 0.5 s" needs the clip to start
  near the first release (flight 12-17 frames in the ten best).
- **Zones:** landing 10 crosses into Asteroid Belt: a title card covers the top of the screen for 2.6 s and the sky
  changes. Runs of 10 or more will show it.
- Older facts above about SUPER on combo 3 or 5 do not apply to this build.
- Not measured: filming speed, beatcheck activity, look swaps (planet/shooter/world) on this build.
