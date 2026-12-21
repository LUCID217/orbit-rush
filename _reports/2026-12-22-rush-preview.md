# Orbit Rush playtest · 22 December 2026

Draft only. Based on c8c3f49, with a second pass on the opening after 3eadc02. See ADR 0009 for the rules.

## Try it

1. Open the preview in a fresh browser profile or add `?lesson=1` to keep replaying the guide. Watch the green arc, then tap anywhere when the cue appears.
2. Land three shots in a row. Plain hits count too. Check the three slots, music accent and RUSH announcement. Four consecutive Perfects should take the score from 9 to 19 on the fourth shot.
3. Let a full lap pass during RUSH. The pace should settle and normal play should continue. Try deliberately missing during a later RUSH.
4. Watch the destination after the first RUSH. The Asteroid Belt starts at ring 10, followed by the Crimson Nebula at 25, Frozen Expanse at 50, Stellar Graveyard at 75 and Event Horizon at 100.
5. Compare ordinary Play with the same preview URL plus `?classic=1`. Daily keeps the same RUSH rules for everyone.

## RUSH by the third gameplay tap

Each trial starts at best zero with a fixed seed from 1 to 100. On each of the first three orbits, wait for the first green frame, advance a fixed number of frames at 60 Hz, then tap and run the flight. Stop on a miss. Skip hit-stop. Both versions below use the earned RUSH rules. The comparison build is the first draft, not Classic.

| Tap delay | First draft 3eadc02 | Revised guide |
| --- | ---: | ---: |
| 250 ms | 96/100 | 100/100 |
| 350 ms | 25/100 | 100/100 |
| 450 ms | 0/100 | 100/100 |

At 350 ms the third landing took about 4.1 seconds of simulated play on average. At 450 ms eight third shots were ordinary hits. By landing five, 100/100 still had RUSH at 350 ms and 50/100 at 450 ms. These are fixed inputs. Players may tap early, miss the colour change or wait for another orbit. Test whether new players can explain what started RUSH and whether they choose to play again without prompting.

## Checks

- The static check and 25 test scripts passed, including Chromium layout, replay, saves, daily, tabs and performance. The two existing test-ad warnings remain.
- At 60 Hz, 100 seeded first shots released 15 frames after green all landed Perfect with the guide. That fixed delay missed 33 openings on the control. This measures timing tolerance only.
- Checked portrait captures at 390 × 844. Kept lobby notifications away from the opening target and tightened results spacing on short phones after a 320 × 568 Portuguese layout failure.
- The existing SUPER and golden replay suites exercise the classic URL. The RUSH suite uses real releases and checks timing, score, continued aiming, shield, revive, deterministic FX and Daily. Ghost replay carries the original shot's extra catch radius.
- The older economy simulator models Classic. Its separate orbit integrator does not model the coach or RUSH. Do not use it to predict RUSH earnings.
- The expanded RUSH suite tests the three delays, plain hits, a saved miss and retry, both preview switches, every route transition over 101 real landings and reset. The historical normal-course comparison uses best 100 to keep the new opening lesson out of the comparison.
- Reviewed the opening and each region in portrait Chromium using staged captures. The regions change scenery only.

Physical phone feel, human retention and economy tuning are open. No production deployment, new analytics, planet behaviours or save migration.
