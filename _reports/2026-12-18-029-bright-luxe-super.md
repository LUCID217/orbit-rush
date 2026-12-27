# Report 029: brighter, luxe worlds, SUPER (2026-12-18, branch look/premium-2026-12)

## Done
- 22 luxe worlds first in the picker (black marble is the default for new players; a save from before LOOKS keeps the classic look), then 6 bright space worlds. I dropped violet nebula, black hole and crimson giant (darkest). 23 orbs: all 15 kept plus the 8 new ones (the new ones don't replace the near-duplicates, so nothing dropped).
- Brighter: worlds gamma-lifted at build time towards a mean brightness of 128 (no runtime cost), warm soft spot and gold edge light over painted worlds, light glass instead of dark lenses inside rings, brighter classic backdrop (gradient, nebula blobs, lighter fog and vignette). Rings checked on black marble, white marble and champagne (shots).
- Painted orb 1.5× bigger (`ART_SKIN_SCALE` 2 → 3, drawing only; hit size unchanged).
- SUPER (ADR 0008, `SUPER_*` in CONFIG): a PERFECT that lifts the combo to 3 (50%) or 5 (80%) can start it, at most once per 25 s. "SUPER!" + gold explosion + flash + riser, then 3–8 landings where the release homes onto the ring centre inside `flightStep()` (so the traffic light and score agree, and it can't fail), score ×2, "SUPER ×n" with rising pitch, HUD "SUPER · n left", gold aura on the orb and gold target ring, settle ("BRILLIANT!" + shimmer). Reduced motion: logic kept, flash 0.3, no shake, fewer sparks. All words in all five languages.
- `tools/test-super.mjs` (in check.sh): trigger combos only, 3..8 (both ends seen), 56 real releases at random moments all PERFECT with no free save, ×2 score, cooldown, no homing outside SUPER, save unchanged. test-looks updated (23/28, new-player default). `bash tools/check.sh` green.
- Shots: `_reports/shots/looks-picker.jpg`, `looks-picker-worlds.jpg`, `looks-run-black_marble_gold.jpg`, `looks-run-white_marble_gold.jpg`, `looks-super.jpg`.

## Needs Eugene
- E1 (yes/no): `www/assets` is ~5 MB (28 worlds at ≤ 200 KB). Fine on the web (only the chosen world loads); it also adds ~5 MB to the Android app. OK?
- E2 (yes/no): luxe worlds.json listed 25 worlds, but there were no pictures for amethyst_crystal, diamond_black or golden_fountain, so they're left out. Render them later?

## Playbook
- A "can't fail" assist goes inside the single shot function (`flightStep()`), never beside it, so the look-ahead light and the score can't disagree.
