# 017: Runs and saves: two tabs, leaving a run, resume, screen-size change

**Status:** done (2026-12-12; report `_reports/2026-12-12-017-runs-saves.md`)
**Written:** 2026-12-12 by Claude (chat). Approval: Eugene, 12 Dec 2026, in chat, replying to the 2026-12-12 Fable review's E1–E7: "Lets get this fixed tonight please". Runs as a one-off cloud session Claude starts for him.
**Restart (E5):** the review left Restart to Eugene and he hasn't said either way. Chat's pick: Restart banks the run the same as Home, so every way out of a run follows one rule. If he says no, it's a one-line change. Write it up under Needs Eugene.

## Goal
Saves and scoring, so this brief is kept apart from ads and billing. Four fixes: (1) a second open tab no longer wipes the save (E4); (2) leaving a run without dying keeps its best score and coins (E5); (3) coming back to the app counts as opening it for the daily streak and the purchase check (brief 012 #1 on branch `brief-012-resume-and-ad-buttons`, part of E1); (4) a screen-size change mid-run pauses the run, and the off-screen miss moves inside `flightStep()` so the traffic light always matches the shot (E7).

## Do
1. Base: branch `fix/017-runs-saves` from `origin/briefs/2026-12-12` (it holds the laptop's 29 Nov brief-012 work: `FLIGHT_OFF_*` in `CONFIG`, which `main` lacks).
2. **Two tabs (E4).** Listen for the `storage` event on `CONFIG.SAVE_KEY` and reload `S` from it, then redraw whatever screen is showing. If a run is in progress, finish it on the loaded save: its payout and best are applied to the fresh `S`, never by writing the old copy back. Never write an older copy over a newer one: add a save counter to `S`, increment it on every write, and before writing, refuse when the stored counter is newer than ours (reload instead). A save with no counter counts as 0. This is a save-format addition: keep `SAVE_KEY` and loading of every existing save unchanged.
3. **Leaving a run (E5).** One function (for example `Game.bankRun()`) applies the best-score update and `Game.payout()` coins for the run in progress, once. Call it on pause → Home, pause → Restart, page hidden / `appStateChange` inactive (when it finally ends the run), and `pagehide`. `gameOver()` uses the same function so there's one code path. `payout()` already pays only what's new since the last payout. Don't change XP, the run counter or mission counting (N3 stays out).
4. **Resume (012 #1).** In `wireLifecycle`, when the page becomes visible again (`visibilitychange`) and on `appStateChange` with `isActive:true`, run `Progress.checkDaily()` (already a no-op on the same day) and `Billing.reconcile(true)` (silent, pays each token once). Redraw the home screen after `checkDaily()` if it's showing. Check `appStateChange` against `@capacitor/app` 7.1.2 types (`npm pack` into a scratch folder outside the repo if `node_modules` is missing; say which in the report).
5. **Screen-size change (E7).** On `resize` while `Game.state==="playing"`, pause the run (`UI.pause()`) and keep the play area's width for the rest of the run. Move the off-screen miss (`FLIGHT_OFF_*` test at about `www/index.html:1750`) into `flightStep()`, so `predictRelease()` sees the same bounds as the real flight. No value changes.
6. Tests: extend `tools/test-save.mjs` (two boots sharing one store), `tools/test-revive.mjs` (leave mid-run: paid once, best kept; covers Home, Restart and page hidden) and `tools/test-shot.mjs` (a resize between prediction and shot: the light still matches). Add `tools/test-resume.mjs` for item 4. Add any new test line at the **end** of `tools/check.sh` (other briefs are adding lines in parallel).

## Evidence (from `_reports/2026-12-12-fable-review.md` on `origin/review/2026-12-12-fable`; line numbers are `main`)
- F2: "two tabs on the game. Tab A: run to best 43, 59 coins, 513 XP, saved. Tab B (opened before the run): tap FX. Storage now holds best 0, coins 0, XP 40; tab A after reload shows the same." `www/index.html:730` (save loaded once at boot), `:763-769` (`save()` writes all of `S`); no `storage` listener anywhere.
- F3: "save with best 5, 10 coins. Six perfects: score 27, 'NEW BEST!' on screen. Pause → Home: best 5, coins 10, last run 0. Repeat and reload the page mid-run: same, while XP went up both times." `:2222-2223` (pause → Restart / Home), `:2372-2376` (best and coins only written in `gameOver()`), `:3086-3088` (hidden tab only pauses), `:1570` ("NEW BEST!" mid-run).
- F4: "start a run at 915×412, change to 412×915. The current ring is at x≈800 in a 480-wide view; the light showed a non-miss, the shot was ended by the off-screen check and used the free save." `:1747` (off-screen miss uses live `this.vw`, outside `flightStep()`), `:1515-1528` (`predictRelease()` has no such check), `:1409`, `:1424-1439` (resize mid-run). Android 16 ignores the portrait lock on screens 600dp and wider (`targetSdkVersion 36`).
- 012 #1: `git show origin/brief-012-resume-and-ad-buttons:_briefs/012-resume-and-ad-buttons.md` (item 1) and finding #1 of `_reports/2026-11-30-blind-spot-review.md` on that branch.

## Done when
- Each new test case fails on the code before this brief and passes after: two tabs (tab A's best and coins survive tab B's write); leave mid-run by Home, Restart and page hidden (best kept, coins paid once, a later death in the same run doesn't pay again); day-1 boot → day-2 resume gives streak 2 and the daily XP once, a second resume the same day changes nothing, and a resume calls the silent purchase check; a resize mid-run pauses and the light matches the shot.
- An old save with no counter loads with every field as before (test).
- `bash tools/check.sh` passes.

## Out of scope
Ads, banner, layout/CSS, `Billing` internals (briefs 016 and 018 run at the same time: only call `Billing.reconcile`, don't edit it), N3 (run counting), XP, streak values, `SAVE_KEY`, tuning values.

## Read first
`CLAUDE.md`, `GLOSSARY.md`, `CODING_STANDARDS.md` (save rules), `docs/adr/0006-fair-retention.md`, the Evidence above, then in `www/index.html`: `loadSave`/`save`, `Game` (`startRun`, `payout`, `flightStep`, `predictRelease`, `resize`), `UI.pause`/`home`/`gameOver`, `Progress.checkDaily`, `wireLifecycle`, `BOOT`; `tools/boot-game.mjs` and the existing tests.

## Housekeeping
Branch `fix/017-runs-saves`. Commit, then push this branch when done (never `main`, no PR, no merge). Time box: about 90 minutes; past it, stop and report where it got to. Don't start another session, helper agent or scheduled task, and don't write new briefs. Two strikes and stop. Report `_reports/2026-12-12-017-runs-saves.md` (Done, Blocked, Needs Eugene as yes/no with a recommendation, including Restart, Playbook, files changed with any outside the Do list flagged, run time, production deploys: 0). Add device checks to the test list in `NOTES.md`: (a) open the app, background it, move the date forward a day, resume: the streak toast shows; (b) mid-run, swipe the app away, relaunch: the best score and coins from that run are kept. Mark this brief done. Leave `CLAUDE.md` alone.
