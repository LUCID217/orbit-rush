# Orbit Rush gameplay performance · 20 December 2026

## Done

- Target 60 Hz play. The existing idle menu cap stays at 30 FPS. The governor now sheds decorative stars, motes and broad light effects before altering any game logic. Tier changes no longer clear the framebuffer or rebuild the stars.
- Use one opaque canvas for stationary scenery and one transparent layer for action. Hits still shake and zoom the action. The board redraws on changes of view, world or contrast wash.
- Keep the play area and fixed-step flight model. A release interrupts any remaining Perfect freeze. No changes to the save format, odds, scoring or assists.
- Fit a Full HD rectangle inside the drawing buffer in either orientation, preserving aspect ratio. The requested maximum per layer is 4,194,304 pixels before rounding, with a 4096-pixel edge limit. Extreme ratios can hit those limits before 1080 on the short side. CSS pixels, physical display pixels and source texture sizes are independent.
- Use ?perf=1 during play. The local overlay shows both canvas dimensions via the foreground size, latest one-second rAF cadence, maximum interval, tier T0–T2, maximum accepted pointer or Space event to the first completed JS draw and number over 25 ms / measured releases. Pauses break the cadence sample. A new run resets the readings. No reporting endpoint or changes to player data.

## Checks and limits

- tools/test-performance.mjs runs under bash tools/check.sh. It checks 36 viewport, rotation and FX combinations, tier changes, board reuse, an immediate release during hit-stop, the 25 ms boundary, ignored presses and pause handling. Its clocks are synthetic.
- Local Skia renders exercised four sizes through a Perfect landing. At 1080×2400 in a local software harness, 240 timed submissions after 30 warm-up frames had p95 of 45.7 ms at full effects and 3.0 ms on T2. The harness submits commands without a display and cannot certify FPS. The full-effects path can miss budget. The local Playwright checks for layout, frame budget and cosmetics were unavailable without the Chromium binary.
- A browser can measure input queueing plus draw submission. Actual scan-out includes compositor, display and touch hardware delays.

## Device verification still needed

Measure a sustained run with Fever and Super on representative phones, with and without Low FX. Check for dropped frames, thermal slowdown and taps exceeding 25 ms. Use a high-speed camera and a contact indicator for end-to-end latency. Keep this on draft PR #9 pending verification.

## Playbook

Test resolution across every effects tier and measure frame gaps separately from JavaScript work and physical latency.

## Live preview follow-up

On the first browser pass at 1920×1319, full effects frequently showed 60 FPS but there were gaps of 33–50 ms and one 1033 ms gap during remote capture. The cause of that stall is unconfirmed. The diagnostic originally sampled state after update and skipped a shot that immediately ended a run. It now checks the state at frame entry. The test forces a downward miss with no shield and verifies that a simulated 29 ms sample is counted as late.
