# 007: Tuning numbers into CONFIG (2026-11-29)

Fixed review item 13 in `www/index.html`. Branch `agent-kit`, nothing pushed. A pure move: the game plays exactly as before.

**Bottom line:** every gameplay and economy number from item 13 now lives in `CONFIG` with its old value, and the check stops new ones creeping back in.

## Done
- New `CONFIG` keys (old value in brackets): `MOVE_SPEED_GROWTH` (0.02), `SPAWN_MARGIN_PX` (70), `STREAK_DAILY_CAP` (10), `FREE_SAVE_PULLBACK_MAX_PX` (260), `OVER_ONLY_GAP_MIN` (3), `OVER_ONLY_GAP_FRAC` (0.25), `CREW_NEW_BEST_MIN` (5), `MISSION_REBIRTH_GATE` (0.6), `MISSION_SLOTS` (3), and a `MISSION_*` block for each mission's target and XP (5, 0.6, 0.8, 15; 3, 3, 20, 60; 30, 40, 2, 6; 3, 5, 40; 1, 3, 30; 1500). `MISS_SLACK_PX` (10) moved in brief 006.
- Flat `UPPER_SNAKE` keys, not a nested object, so `check.mjs` catches a misspelt key (a first try with a `C=CONFIG` alias hid the reads from the check, so it was dropped).
- **Proof it's a pure move:** old and new code run side by side in the node vm over 12 levels × 8 bests × 3 rebirth counts × 59 seeds of missions, mission sets, 400 ring speeds and 300 spawn positions: 17,987 values, all identical.
- `tools/check.mjs`: FAILS on numeric literals other than 0 and 1 in the difficulty functions, `spawnNext()`, `Missions.gen()/ensure()` and `Progress.checkDaily()` (allowed: `hash01()` salts, `864e5` one day in ms, `Math.PI/180`). It fails 4 times on the old code.
- `tools/boot-game.mjs`: `run(code)` evaluates in the game's scope (tests only).
- `bash tools/check.sh`: OK (0 fail, 2 warn: test ad IDs, testing mode).

## Blocked
Nothing.

## Needs Eugene
Nothing. Balance is now tunable from `CONFIG` alone.

## Playbook
- Nothing new: this applies section 6 ("all tuning lives in data") and the old-vs-new equivalence check is standard for a pure move. Worth noting for web games: don't alias `CONFIG` (`const C=CONFIG`) — it hides reads from the key check.
