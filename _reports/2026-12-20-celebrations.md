# Celebrations: premium lettering, reward hierarchy, celebration queue (2026-12-20)

Branch `or/celebrate` from `release/or-2026-12-20` (d37b512). Presentation only: no gameplay, scoring or save change.

## Done
- **Lettering (`Cele` in the JUICE script):** every praise word, SUPER, NEW BEST, BRILLIANT, SAVED, SO CLOSE and the FEVER tag is baked once per language and screen scale into a sprite: colour glow, chunky extrusion, dark outline, bevel rim (light above, dark below), two-tone metal face with a hard horizon, inner bevel line and gloss; arcade italic. A half-size white mask gives the travelling reflection sweep (clipped to the letter faces); baked four-point glints twinkle across the tops. Punchy entrance (scale overshoot, bigger per tier, then settle), clean exit (fade, lift, slight grow). Sprites are baked at 1.15× the screen's pixel scale (sharp at DPR 3, capped to the fit width), pre-baked at boot, resize, language change and equip, primed on the canvas; cache bounded (`CELE_CACHE_MAX` 24).
- **Glyph coverage:** a styled heavy font with the full bevel treatment, not a hand-drawn glyph set. All five STR languages are Latin script (accents included), so every word is covered; there is no non-Latin language in the game today (the sheet shows es/fil/pt-BR accents instead).
- **Hierarchy (`CELE_TIER_KEYS`, `CELE_STYLES`):** ×2 PERFECT cyan, ×3 GREAT silver, ×4 AWESOME electric-blue chrome, ×5 AMAZING purple crystal, ×6 INCREDIBLE rose gold, ×7 UNSTOPPABLE molten gold, ×8 LEGENDARY radiant gold with magenta glow (COMBO_MAX only). New `words[1]` (×2) in all 5 languages: PERFECT!, ¡PERFECTO!, PERFEITO!, SEMPURNA!, PERPEKTO!. Sound: `Audio2.stinger` rises 2 semitones a tier and adds a layer each tier (chord, silver ping, electric arp, crystal shimmer, warm body, molten riser + sizzle); `Audio2.legendary` for ×8.
- **LEGENDARY payoff:** magenta side energy, gold top/bottom glow, a rotating starburst of gold stars and magenta glows, double boom and bell cluster; word clears in 0.7 s, edge energy in 0.6 s. Full on reaching ×8, lighter while ×8 is held (so a SUPER at ×8 doesn't fire the full payoff every landing). Reduced motion: no overshoot, no starburst, no shake, edge energy at 40 %. Low FX / lowest tier: no sweep, glints or edge energy.
- **Queue fix (SUPER / NEW BEST / combo overwrote each other):** one word on screen, the previous one sliding up and shrinking above it (the stack), up to 4 majors waiting. SUPER and NEW BEST (prio 3) are never dropped; a major shows at least 0.4 s before the next takes over; minor praise merges (newest wins; dropped if it waits > 0.5 s behind a major). Never blocks input; every word clears within 0.95 s.
- FEVER (SUPER ↔ FEVER glow) gradients cached one per colour, so switching between them builds nothing (it used to rebuild one gradient per switch).

## Tests
- New `tools/test-celebrate.mjs` (in `check.sh`): hierarchy mapping and order in play, LEGENDARY only t8, every language has every word, SUPER + NEW BEST + combo on one landing (fixed and in play), seeded fuzz 151/151 SUPER/NEW BEST shown, nothing on screen > 0.95 s, cache bounded (200 words, 5 language switches), whole set pre-baked (0 first-use bakes in play), 0 gradients / 0 canvases per frame through SUPER, NEW BEST, every tier and LEGENDARY, scoring identical with celebrations stubbed out.
- Green: check.mjs, test-celebrate, test-render, test-super, test-audit, test-revive, test-shot, test-save. Full `check.sh` not run here (4 helpers on 2 CPUs); run it at integration.
- Sheet: `_reports/shots/or-celebrate.jpg` (`node tools/shots-celebrate.mjs`).

## Needs Eugene
- E1 (no): nothing blocking. Listen on a phone: the tier sounds are procedural and were not heard here.

## Playbook
- Bake text effects to sprites + a half-size mask for sweeps: one drawImage + a clipped drawImage per frame, no gradients.
