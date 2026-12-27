# Visual standard everywhere • 20 Dec 2026 (branch or/visual, from cc882ef)

## Done
1. Rendered ring (frame + rail) on every world. Each world's ring colours hue-shift the sprites' pink and blue pixels once at bake time (`Look.ringPalette`, `shiftArt`, cached per world, max `HERO_TINT_CACHE`); gold and bronze stay as rendered. Violet Gold and the classic sky are the untinted reference. Procedural rings remain only for `?view=top` and if the sprites fail to load.
2. Hollow precision zone (`Look.aperture`) on every world, tinted with the rail; the glossy gem is gone. The orb is the only sphere.
3. Footprint: every ring layer stays inside r + `RING_FOOTPRINT_PX` (28). The frame is scaled so its alpha edge (`HERO_FRAME_OUTER` 1.07) sits on it; halos, bulbs, landing pulse and SUPER glow are capped to it. Largest ring draws to 84, 2 × 84 = 168 < `TARGET_DIST_MIN` 170 (`tools/test-hero.mjs`). Collision radius, orbit gap and spawn distance unchanged.
4. Quieter corridor during runs: baked radial darkness drawn per frame (`HERO_SHADE` 0.62 centre, `HERO_SHADE_EDGE` 0.22 edges), lifting up to 40% with `Look.intensity` (combo/FEVER); desaturation baked into the board (`HERO_DESAT`). Motes and stars ×0.4 in runs. Plain landings no longer flash the screen.
5. Classic crystal (rendered) stays the default orb. Painted orb bake 128 → 256: drawn ≈212 device px at DPR 3, 256 gives +9–11 dB PSNR against the 512 source, 256 KB, bake under 1 ms.
6. PERFECT: contact flash at the orb (0 ms), 45 ms hit-stop + ring pulse, gold shockwave + 5–8 crystal fragments, praise word and stinger delayed to ~220 ms, sparks capped at 0.42 s. Plain landing: small ripple. FEVER = magenta edge glow; SUPER = slower gold edge glow, gold comet, gold dotted homing line to the target centre, counter as before. Miss: orb shatters into crystal fragments, 90 ms freeze, orb hidden while dying.

## Checks
check.mjs, test-hero, render, look, looks, super, shot, revive, save, performance: green. Full check.sh not run (shared box). test-look frame p95 alternated 4–8 ms on both the base and this branch under load 8–14: no measurable change.

## Needs Eugene
- Look at `_reports/shots/or-visual-standard.jpg` on the preview: does the tighter bezel (frame hugging the rail) and the darker run corridor read right on a phone?

## Playbook
Screenshots that read canvas pixels (tinting) must be served over http, not file://. `tools/shots-visual.mjs` serves www/ itself.
