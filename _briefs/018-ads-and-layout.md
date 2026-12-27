# 018: Ads and layout: nothing under the banner, banner off during play, first-minute grace, live ad buttons

**Status:** done 2026-12-12 (cloud run, branch `fix/018-ads-layout`; report `_reports/2026-12-12-018-ads-layout.md`)
**Written:** 2026-12-12 by Claude (chat). Approval: Eugene, 12 Dec 2026, in chat, replying to the 2026-12-12 Fable review's E1–E7 (recommendations: E2 yes before upload, E3 yes, E6 yes: count the 60 s gap from launch): "Lets get this fixed tonight please". Runs as a one-off cloud session Claude starts for him.

## Goal
Stop accidental ad clicks and make the ad buttons tell the truth before the Play upload. (1) On 16:9 phones with the banner showing, no button or headline sits under the banner or off the screen (E2). (2) The banner shows on menus and game over only, never during a run (E3). (3) No interstitial in a new player's first minute (E6). (4) The game-over CONTINUE and 2× XP buttons follow the rewarded ad's real state (brief 012 #2 on branch `brief-012-resume-and-ad-buttons`, part of E1). (5) "Privacy & ad options" shows only where a privacy form is required (30 Nov #6, folded in here because it's the button E2 found under the banner).

## Do
1. Base: branch `fix/018-ads-layout` from `origin/briefs/2026-12-12` (it holds the laptop's 29 Nov brief-012 work: `Ads.resume()`, `formPending`, `onSafeScreen()`, which `main` lacks).
2. **Layout (E2).** `.screen` (`www/index.html` about line 42) centres and clips. Make screens fit the space above the banner: let a screen scroll when its content is taller, and tighten gaps on short screens (for example a `max-height` media query), keeping the centred look where there's room. Content must stay inside `padding-bottom` (`--banner-h` + safe area). No new tuning numbers outside CSS.
3. **Banner off in play (E3).** Hide the banner when a run starts or resumes (`Game.startRun`, `Game.revive`, resume from pause), and show it again on game over and home (`AdMob.hideBanner` / `AdMob.resumeBanner` in admob 7.2.0: check the typings). Keep `--banner-h` in step so the layout doesn't jump. Remove Ads and no-consent still mean no banner at all. Put the logic in `Ads` (for example `Ads.onRunStart()` / `Ads.onMenu()`) with a one-line call at each place, so `Game` and `UI` barely change.
4. **First-minute grace (E6).** Set `Ads.lastInterstitialAt` to the launch time at `Ads.init()`, so the existing `ADS_INTERSTITIAL_MIN_INTERVAL_S` gap counts from launch. No new numbers.
5. **Live ad buttons (012 #2).** One function applies the same CONTINUE / 2× XP rules `UI.gameOver()` uses today. `gameOver()` calls it, and so do the `onRewardedVideoAdLoaded` and `onRewardedVideoAdDismissed` listeners and the reward grant, only while `Game.state==="over"`. Leave the interstitial gate in `Ads.onGameOver()` as it is.
6. **Privacy button (#6).** Read `privacyOptionsRequirementStatus` from the consent info (admob 7.2.0 returns it) and show "Privacy & ad options" only when it's `REQUIRED`. On web (no plugin), keep today's behaviour.
7. Check every AdMob call and field above against `@capacitor-community/admob@7.2.0` (`npm pack` into a scratch folder outside the repo; don't install into the project; say so in the report).
8. Tests: extend `tools/test-ads.mjs` (banner hidden during a run and back on game over and home; no interstitial before the gap from launch; ad buttons update when the ad loads or is used; privacy button only when required). New `tools/test-layout.mjs` in real Chromium with Playwright: at 360×640 and 320×568, with `--banner-h:60px` and the privacy button shown, in all five languages, on home and on game over with all three reward buttons visible, every button and the headline sit fully inside the screen and above the banner line. Playwright is a new tool: don't add it to `package.json`. `check.sh` runs `test-layout.mjs` when Playwright can be found and otherwise prints `layout test skipped: Playwright not installed` and carries on (Eugene's laptop may not have it). In this cloud run, install it outside the repo and run it. Add any new line at the **end** of `tools/check.sh` (other briefs are adding lines in parallel).

## Evidence (from `_reports/2026-12-12-fable-review.md` on `origin/review/2026-12-12-fable`; line numbers are `main`)
- F1: "Chromium at 360×640, 'Privacy & ad options' shown and `--banner-h:60px` as on Android. Home screen: logo top at −19 px (English) to −44 px (Filipino); privacy button at 556-596 (English) and 582-622 (Filipino) against a banner starting at 580. Game over with all three reward buttons: headline at −23 to −62 px (the 'NEW BEST' line is off-screen), Home button at 563-603 (English), 594-634 (Portuguese), 602-642 (Filipino, entirely under the banner). At 412×915 everything fits." `www/index.html:42-49`, `:208-228`, `:231-252`.
- F6: banner shown once at start (`:2662-2668`); no `hideBanner`/`resumeBanner` call exists; the whole canvas is the tap target (`:1412`).
- F5: `lastInterstitialAt:0` (`:2598`); the gap is measured from 0, so it's always "cooled" at first (`:2722`, `:2726`).
- 012 #2: `git show origin/brief-012-resume-and-ad-buttons:_briefs/012-resume-and-ad-buttons.md` (item 2).
- #6: "The pinned typings and Android code do return `privacyOptionsRequirementStatus`, the game never reads it, and `showPrivacyOptionsForm()` rejects when no form is needed (`AdConsentExecutor.java:91-93`), so the tap does nothing outside consent regions."

## Done when
- The new `test-ads.mjs` cases and `test-layout.mjs` fail on the code before this brief and pass after.
- `bash tools/check.sh` passes, with the layout test run (not skipped) in this session; paste its output in the report.
- Screenshots of home and game over at 360×640 in English and Filipino with the banner space reserved, saved under `_reports/2026-12-12-018/`.

## Out of scope
Billing, saves, run/lifecycle code (briefs 016 and 017 run at the same time; brief 017 edits `wireLifecycle`, `UI.gameOver`'s best/coins lines and `Game.startRun`, so keep your edits there to the one-line `Ads` calls). Interstitial timing after it shows (30 Nov #3) and rewarded revive timing (F8): device work, later. Ad IDs, `ADS_TESTING_MODE`, ad frequency numbers, Android edge-to-edge (F7).

## Read first
`CLAUDE.md`, `GLOSSARY.md`, `CODING_STANDARDS.md` (ads rules, 16:9/19.5:9/4:3 layout), `docs/adr/0006-fair-retention.md`, the Evidence above, then `Ads`, the `.screen` CSS and the home/game-over markup, and `UI.gameOver` in `www/index.html`; `tools/test-ads.mjs`.

## Housekeeping
Branch `fix/018-ads-layout`. Commit, then push this branch when done (never `main`, no PR, no merge). Time box: about 90 minutes; past it, stop and report where it got to. Don't start another session, helper agent or scheduled task, and don't write new briefs. Two strikes and stop. Report `_reports/2026-12-12-018-ads-layout.md` (Done, Blocked, Needs Eugene as yes/no with a recommendation, Playbook, files changed with any outside the Do list flagged, run time, production deploys: 0). Add device checks to the test list in `NOTES.md`: (a) on a 16:9 phone (for example 360×640 dp), home and game over: nothing under the banner; (b) during a run there's no banner, and it comes back on game over; (c) a fresh install, miss three times inside a minute: no interstitial; (d) game over, take 2× XP, wait a few seconds: CONTINUE works. Mark this brief done. Leave `CLAUDE.md` alone.
