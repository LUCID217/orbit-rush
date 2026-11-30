# 012: Resume counts as opening the game; game-over ad buttons stay live

**Goal:** fix findings #1 and #2 of `_reports/2026-11-30-blind-spot-review.md`. Eugene chose these on 30 Nov 2026 as the quickest wins before launch (retention and rewarded-ad revenue).

1. **Resume counts as opening the game.** Today the daily streak (`Progress.checkDaily()`) and the purchase check (`Billing.reconcile(true)`) only run at a cold start (`BOOT`, and `Billing.init`). Android often resumes the game from memory, so a daily player misses the daily XP, their streak can reset to 1, and a cleared pending payment waits for a cold start. When the app comes back to the foreground (`App` `appStateChange` with `isActive:true`, and `visibilitychange` when the page becomes visible), run both. `checkDaily()` already does nothing on the same day; `reconcile(true)` is silent and pays each token once.
2. **Game-over ad buttons follow the rewarded ad's real state.** `UI.gameOver()` sets CONTINUE (hidden or not) and 2× XP (enabled or not) once, at death. If the rewarded ad loads a moment later they stay off; after watching 2× XP, CONTINUE stays visible while the next ad loads and a tap does nothing. Add one function that applies the same two rules as `gameOver()` and call it whenever the rewarded state changes (`onRewardedVideoAdLoaded`, `onRewardedVideoAdDismissed`, after a reward is granted), only while `Game.state==="over"`. Leave the interstitial gate in `Ads.onGameOver()` as it is: it decides from the state at death.

**Read:** `CLAUDE.md`, `GLOSSARY.md`, `CODING_STANDARDS.md`, `docs/adr/0006-fair-retention.md`, findings #1 and #2 of `_reports/2026-11-30-blind-spot-review.md`, then in `www/index.html`: `Progress.checkDaily`, `LIFECYCLE` (`wireLifecycle`), `BOOT`, `UI.gameOver`, `Ads` (listeners, `showRewarded`, `grantPendingReward`), `Billing.init` / `reconcile`. Check `appStateChange` against the pinned `@capacitor/app` 7.1.2 types if `node_modules` is present; if not, say so in the report.

**Done when:**
- A node test (extend `tools/test-save.mjs` or a new `tools/test-resume.mjs`, run from `check.sh`) proves: boot on day 1 → resume on day 2 gives streak 2 and the daily XP once; a second resume the same day changes nothing; a resume calls the silent purchase check. It fails on the old code.
- `tools/test-ads.mjs` gains cases proving: die with the rewarded ad not loaded → it loads → CONTINUE shows and 2× XP is enabled; take 2× XP → CONTINUE hides until the next load, then shows (if the run hasn't used its ad continue). They fail on the old code.
- `bash tools/check.sh` passes.
- Report in `_reports/`, brief marked done, `NOTES.md` updated, including two device checks for the list: (a) open the app, background it, move the date forward a day, resume → streak toast; (b) on the game-over screen, take 2× XP, wait a few seconds → CONTINUE works.

**Out of scope:** findings #3–#10 of the review (separate briefs), the three open 011 decisions, streak or XP values, real ad or product IDs, save format or `SAVE_KEY`. Never push.
