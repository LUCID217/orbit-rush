# 021: Web ads (AdSense H5 Games Ads)

**Status:** done 2026-12-13 (cloud session; branch `feat/021-web-ads`, report `_reports/2026-12-14-021-web-ads.md`)
**Written:** 2026-12-14 by Claude (chat). Approval comes from Eugene: run this only from a prompt he pastes that says CONFIRMED, or as a one-off cloud session he okays.
**Eugene, 13 Dec 2026:** wants ads working on his own site ("we can still test the admobs on the site so they work right and we dont need palystore ads for my site"), then "I want all that done tomorrow". AdMob only runs in the Android app, so the web build needs Google's web product instead: AdSense H5 Games Ads (Ad Placement API).

## Goal
The web build of Orbit Rush shows Google's H5 game ads (interstitial between runs, rewarded for revive and 2x XP) under the same caps and consent rules as the app, running on Google's test ads until AdSense approves the site. The Android build is untouched and keeps AdMob.

## Do
1. Branch `feat/021-web-ads` from `origin/main` (`5d14f89` or newer).
2. **Web ads module** (`www/index.html`, in the existing `Ads` code): when not running in Capacitor, load the AdSense script with the H5 Ad Placement API setup (`adBreak` / `adConfig`), per Google's current docs at support.google.com/adsense/answer/9955214 and developers.google.com/ad-placement. Fetch and read them; don't write the snippet from memory. Say in the report which pages you used.
3. **Test mode until approval:** the publisher ID and test switch go in `CONFIG` (`WEB_ADS_CLIENT`, `WEB_ADS_TEST`), placeholders only. `WEB_ADS_TEST` stays on. Agents never enter real IDs; Eugene does.
4. **Placements, same rules as the app:**
   - interstitial (`type: 'next'`) between runs, through the same session cap, first-minute grace and death cadence the AdMob interstitial uses (brief 008, `ADS_*` in `CONFIG`);
   - rewarded (`type: 'reward'`) for revive and 2x XP, through the same once-per-run rules (brief 003). The reward is granted only in `adViewed`, never in `beforeReward` or on dismiss;
   - no ad during a run, no banner on web;
   - mute the game's audio in `beforeAd` and restore it in `afterAd`;
   - if the H5 API offers no ad (`adBreakDone` with no fill, or the script blocked by an ad blocker), the game carries on; a rewarded button shows only when the API says a reward is available.
5. **Consent:** reuse the game's existing consent gate. No ad request before it allows one, and the privacy button behaves as in the app.
6. New `tools/test-web-ads.mjs`, using `tools/boot-game.mjs` with a fake `adBreak`. It must prove: no request before consent; interstitial respects cap and grace; rewarded grants once and only on `adViewed`; no-fill and a blocked script leave the game playable; Capacitor builds never load the AdSense script. Add one line for it at the end of `tools/check.sh`.
7. Drive the web build in Chromium at 360x640 and 412x915 with test mode on: play a run, die, see the interstitial slot, use revive and 2x XP. Screenshots into the report folder.

## Done when
- `tools/test-web-ads.mjs` passes, and fails on the code before this brief (show one revert in the report).
- `git diff origin/main -- android/` is empty, and AdMob code paths are unchanged.
- `bash tools/check.sh` passes.

## Out of scope
Real publisher or AdMob IDs, `ADS_TESTING_MODE` for the app, billing, Play Console, store art, balance or tuning changes, any new dependency beyond Google's hosted script.

## Read first
`CLAUDE.md`, top of `NOTES.md`, briefs 003 and 008, the `Ads` and consent code in `www/index.html`.

## Housekeeping
Branch `feat/021-web-ads`. Commit, then push this branch when done (never `main`, no PR, no merge). Time box: about 90 minutes; past it, stop and report where it got to. Two strikes and stop. Don't start another session, helper agent or scheduled task, and don't write new briefs. Report in `_reports/` (Done, Blocked, Needs Eugene as yes/no with a recommendation, Playbook, files changed with any outside the Do list flagged, run time, production deploys: 0). Mark this brief done; update `NOTES.md`.
After it: one fresh release review by a session that built none of it (`ets-code-review`), then Claude opens the PR to `main` for Eugene to merge.
