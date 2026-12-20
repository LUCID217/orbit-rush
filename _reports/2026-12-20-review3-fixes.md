# Review 3 fixes: ETSAO resolution, Daily game over, host-date retry, zoom reset (2026-12-20)

Branch `release/or-2026-12-20` (PR #10), on top of `4377d84`. From `_reports/2026-12-20-release-review-3.md` E1-E4. No gameplay, scoring or save change.

## Done
- **E1 ETSAO (render resolution).** `Look.dpr` never goes above the screen's own device pixels (the Full HD floor applies only where the screen has the pixels); FX: LO caps the ratio at `ETSAO_LOW_DPR` 1.5; `LOOK_TIERS` is now a 5-step ladder (decorations, then `res` 0.85 and 0.7 of the ratio, both layers, compositor upscale, DOM UI native). `Look.budget()` counts every canvas layer. Governor samples the raw rAF interval in `Game.frame` before any cap skips a frame; 2 slow windows step down, 10 calm windows step up; a 120 Hz screen that can't hold 120 paces to a steady 60 for the rest of that run (`ETSAO_PACE_MS`). A resolution step resizes both layers without pausing, re-bakes lettering and primes sprites at once; a decorations-only step still never repaints the board. Idle cap kept.
- **E2.** After a Daily the big game-over button is BACK TO HOME (Space/Enter too); PRACTICE is a secondary button; a stray tap on the screen starts nothing. A normal run keeps one-tap replay. New key `daily_over_home` in all 5 languages.
- **E3.** A failed host-date check retries with backoff (`CLOCK_RETRY_MS` 2/5/15/30/60 s, last repeats) and also at run start and game over (plus the existing visibility and online). Never the device clock on the web.
- **E4.** Entering a run snaps a pinch-zoomed page back to scale 1 (`Zoom.reset`: `maximum-scale=1` for 400 ms, then the original tag so menus zoom again); if a browser ignores it, `body.zoomed` lets the player pinch out during the run.

## Pixels per frame (both canvas layers counted)
| Screen | FX | Before (4377d84) | After | Device |
|---|---|---|---|---|
| 360x800 @2 (720p budget) | HI | 1080x2400 x2 = 5.18 Mpx | 720x1600 x2 = 2.30 Mpx | 1.15 Mpx |
| 360x800 @2 | LO | 1080x2400 x2 = 5.18 | 540x1200 x2 = 1.30 | 1.15 |
| 412x915 @2.625 (S24-ish) | HI | 1082x2402 x2 = 5.20 | 1082x2402 x2 = 5.20 (same) | 2.60 |
| 412x915 @2.625 | LO | 1080x2399 x2 = 5.18 | 618x1373 x2 = 1.70 | 2.60 |
| 360x780 @3 (S24 default) | HI | 1080x2340 x2 = 5.05 | same | 2.53 |
| 1920x1080 @1 | HI / LO | 1920x1080 x2 = 4.15 | same (ratio already 1, below the LO cap) | 2.07 |
Each layer is at most the screen's own pixels; the board layer is static (redrawn only on change). Governor floor on the budget phone: 504x1120 per layer.

## Tests
`tools/test-performance.mjs` (44 screen/FX combos: no layer above device pixels, FX high native, LO lowers, ladder down through res and back up with hysteresis, one hitch never steps, 120 -> 60 pacing sticky per run, board repainted once per res step); `tools/test-gameover-daily.mjs` (E2); `tools/test-web-progress.mjs` (E3 retry records the streak); `tools/test-tabs.mjs` (E4: real Chromium pinch to 2.2x on Home, PLAY starts at scale 1, tag restored; fails with the reset removed). Full `tools/check.sh` green.

## Needs Eugene
- None to merge. Still unmeasured by anyone: frame rate on a real GPU / real phones (the S24 run is the check: Perf overlay `?perf=1` shows size and tier T0-T4).

## Playbook
- ETSAO rule for every game: cap each canvas layer at device pixels and count all layers; governor reads raw rAF intervals; a resolution step is part of the ladder, not just decorations.
