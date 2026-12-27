# Audit fixes (2026-12-20), branch or/fixes

Outside audit, approved by Eugene 20 Dec. Test: `node tools/test-audit.mjs` (in `check.sh`).

## Done
1. **Milestones** (High): `checkScoreMilestone(prev)` gets the pre-landing score; `milestonesCrossed()` fires every threshold crossed once each (stacked `MILESTONE_STACK_PX`).
2. **Camera** (High): each frame in play, if the eased camera would leave any part of the target ring's outer tube off screen (zoom, pan, dolly and PERFECT punch included), it takes the smallest bigger step toward the resting framing that shows it all (`targetInView()`, `VIEW_KEEP_*`). Release, flight and scoring untouched. Auto-play at 412x915 and 360x740 (instant, first-hit and PERFECT-only releases): 100% of releases with the target on screen (was 261/266, 275/280, 295/300 before the fix).
3. **Gameplay PRNG** (Medium): `GRng` (mulberry32, seeded per run from `Game.runSeed` or a fresh seed) for ring spawns, move phase, flips, SUPER rolls/length and revive angle; `rand()`/`Math.random` are presentation only. Same distributions, so odds unchanged. Same seed gives identical rings/flips/SUPERs with FX high, FX low and reduced motion. No save change.
4. **Game over** (Medium): a first run of 0 shows `head_zero`, not "tied your best"; the miss line is "Just early!/Just late!" (near) or "Too early/late · tap when the ring glows green" (wide), early/late worked out at release (`releasedEarly()`); the mid-run near-miss float too. Raw-px keys removed. All 5 languages.
5. **Space** (Medium): ignored on key repeat; a focused, visible button/input/select/link keeps its Space; focus left on a menu button is dropped when play starts, resumes or revives.
6. **Classic orb tile** (Medium): there is no orb on the home screen itself in this branch; the Looks picker's Classic tile now shows the rendered Classic orb (loading it so play matches) or the equipped shop skin's gem. Small change in `UI.renderLooks`.

## Needs Eugene
- No.

## Playbook
- Gameplay and presentation on separate PRNG streams, with a same-seed test across FX modes, is worth carrying to every ETS game.
