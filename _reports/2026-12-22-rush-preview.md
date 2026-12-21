# Orbit Rush playtest · 22 December 2026

Based on c8c3f49. Draft only. The first three changes are in scope. See ADR 0009 for the rules.

## Try it

1. Open the preview in a fresh browser profile. Watch the green arc, then tap anywhere when the cue appears.
2. Land three first-lap Perfects. Check the gold meter, music accent and RUSH announcement. The fourth Perfect should take the score from 9 to 19.
3. Let a full lap pass during RUSH. The pace should settle and normal play should continue. Try deliberately missing during a later RUSH.
4. Compare ordinary Play with the same preview URL plus `?classic=1`. Daily keeps the same RUSH rules for everyone.

## Checks

- The static check and 25 test scripts passed, including Chromium layout, replay, saves, daily, tabs and performance. The two existing test-ad warnings remain.
- At 60 Hz, 100 seeded first shots released 15 frames after green all landed Perfect with the guide. That fixed delay missed 33 openings on the control. This measures timing tolerance only.
- Checked portrait captures at 390 × 844. Kept lobby notifications away from the opening target and tightened results spacing on short phones after a 320 × 568 Portuguese layout failure.
- The existing SUPER and golden replay suites exercise the classic URL. The RUSH suite uses real releases and checks timing, score, continued aiming, shield, revive, deterministic FX and Daily. Ghost replay carries the original shot's extra catch radius.
- The older economy simulator models Classic. Its separate orbit integrator does not model the coach or RUSH. Do not use it to predict RUSH earnings.

Physical phone feel, human retention and economy tuning are open. No production deployment, new analytics, planet types, environmental progression or save migration.
