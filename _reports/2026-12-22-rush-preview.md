# Orbit Rush playtest · 22 December 2026

Draft only. Based on c8c3f49, with the three-landing opening from 02fef57 and the original auto-lock reward restored. See ADR 0009 for the rules.

## Try it

1. Open the preview in a fresh browser profile or add `?lesson=1` to keep replaying the guide. Watch the green arc, then tap anywhere when the cue appears.
2. Land three shots in a row. Plain hits count too. Check the three slots, music accent and RUSH announcement. Three opening Perfects give 9 points and a ×4 combo. The first gold hit should take the score to 17.
3. Check the gold shooter, dotted line and AUTO-LOCK countdown. Wait two laps, then release facing away. The count should fall by one only when the shot lands. Spend all 3–8 shots and check that manual aim returns.
4. Watch the destination after the first RUSH. The Asteroid Belt starts at ring 10, followed by the Crimson Nebula at 25, Frozen Expanse at 50, Stellar Graveyard at 75 and Event Horizon at 100.
5. Compare ordinary Play with the same preview URL plus `?classic=1`. Daily keeps the same RUSH rules for everyone.

## RUSH by the third gameplay tap

Each trial starts at best zero with a fixed seed from 1 to 100. On each of the first three orbits, wait for the first green frame, advance a fixed number of frames at 60 Hz, then tap and run the flight. Stop on a miss. Skip hit-stop. Both versions below use the earned RUSH rules. The comparison build is the first draft, not Classic.

| Tap delay | First draft 3eadc02 | Revised guide |
| --- | ---: | ---: |
| 250 ms | 96/100 | 100/100 |
| 350 ms | 25/100 | 100/100 |
| 450 ms | 0/100 | 100/100 |

At 350 ms the third landing took about 4.1 seconds of simulated play on average. At 450 ms eight third shots were ordinary hits. In 02fef57, only 50/100 still had RUSH at landing five at 450 ms. The restored lock now guarantees at least the next three landings after activation. These are fixed inputs. Players may tap early, miss the colour change or wait for another orbit. Test whether new players can explain what started RUSH and whether they choose to play again without prompting.

## Checks

- The static check and 25 test scripts passed, including Chromium layout, replay, saves, daily, tabs and performance. The two existing test-ad warnings remain.
- At 60 Hz, 100 seeded first shots released 15 frames after green all landed Perfect with the guide. That fixed delay missed 33 openings on the control. This measures timing tolerance only.
- Checked portrait captures at 390 × 844. Kept lobby notifications away from the opening target and tightened results spacing on short phones after a 320 × 568 Portuguese layout failure.
- The existing SUPER and golden replay suites exercise the classic URL. The RUSH suite uses real releases and checks timing, score, auto-lock, manual aim after the countdown, shield, revive, deterministic FX and Daily.
- The older economy simulator models Classic. Its separate orbit integrator does not model the coach or RUSH. Do not use it to predict RUSH earnings.
- The expanded RUSH suite tests the three delays, plain hits, a saved miss and retry, both preview switches, every route transition over 101 real landings and reset. The historical normal-course comparison uses best 100 to keep the new opening lesson out of the comparison.
- Reviewed the opening and each region in portrait Chromium using staged captures. The regions change scenery only.

## Auto-lock checks

- On a 101-landing route, all 67 locked releases aimed away from the target landed Perfect. Of those, 61 tracked moving planets. No shield was spent.
- In mobile Chromium at 390 × 844, seed 12 with an existing best of 50 and the lesson switch hit RUSH on tap three. Six gold taps took the score from 9 to 57, holding the ×4 combo. A manual miss used the shield immediately afterwards.
- The first render test detected one canvas created mid-run. Preparing the gold inner glow during startup brought that count to zero.

## Zone and Cruise playtest

- From Home choose Cruise, then Explore. Miss twice at the same planet, then aim for three consecutive landings. After the gold countdown expires, watch the first large arrival at ring 10. There is no pause or input lock.
- At ring 35 the normal orbit takes 1.96 seconds and Cruise takes 2.99 seconds, measured outside auto-lock. At ring 50, look for the change from red stars to cyan auroras.
- Pause and restart to try Cruise again. Pause and choose Home, then Play to check that standard challenge returns.
- The regression suite takes Cruise through 101 landings with repeated misses against static and moving planets and checks that records and rewards stay unchanged. It checks the arrival text, replay, Classic and Daily isolation.
- A separate simulation compared 7e0f6f9 with this build over 315 standard landings and 315 Daily and practice landings. At each landing the timing, score, ring count, combo, speed, direction, next target, charge, lock count and shields matched. The runs released on the first available Perfect.
- To isolate timing, stage a manual orbit at each ring count with the shooter at its settled radius. At 60 Hz for seeds 1–100, count frames from the first Perfect indication until the release would miss. At rings 35, 50 and 75 the median windows in Play were about 108, 83 and 67 ms. Cruise gave about 167 ms in all three samples. These are synthetic windows with a fixed initial angle. They cannot predict human reactions or retention.
- The optional share image includes the zone artwork and an ETS credit. Tested local PNG generation on an HTTP origin. No sharing action was taken.
- Before release, watch first-time players without explaining the route. Ask which zone they are in and where they are heading. Check whether they return voluntarily after missing. No retention data was collected.

## Playbook

Test a timing bonus using actions that would fail without it. Check the last protected shot and the first unprotected one separately.

Physical phone feel, human retention and economy tuning are open. No production deployment, new analytics, planet behaviours or save migration.
