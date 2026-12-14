# 023: Web ads: fix review 022 F1/F3, ship switched off

**Status:** done 2026-12-14 (report `_reports/2026-12-14-023-web-ads-fixes.md`)
**Written:** 2026-12-14 by Claude (chat). Eugene asked in chat on 14 Dec for Orbit Rush's day of work to land as one merge. This brief carries review 022's fixes and its Needs Eugene 1 recommendation ("Yes"). Runs as a one-off cloud session.

## Goal
Fix the web ad bug from review 022, then ship the web ads code **switched off**, so today's single merge puts no Google script or mock ads on the live site. They get switched on later, once AdSense approves the site, H5 Games Ads is approved, the real publisher ID is in, and a consent message exists.

## Do
Branch: keep working on `feat/021-web-ads` (it already holds 021 and review 022).
1. **F1:** in `Ads.onGameOver()` (`www/index.html`), on web, treat a reward request that's still waiting for an answer as "revive may be on offer". Hold the interstitial until the offer resolves (`beforeReward` or `adBreakDone` with no reward) or the player taps Retry or Home. That matches the AdMob path: the interstitial never fires over an unused ad continue.
2. **F3:** after `adBreakDone` reports "ignored" while the game-over screen is still up, ask again for a reward offer, so the 2× XP offer isn't lost to an interstitial.
3. **Tests:** in `tools/test-web-ads.mjs`, make the fake `adsbygoogle` answer `beforeReward` on a later tick (and add a case at about 250 ms). Add a case that reproduces F1 (cadence death, ad continue unused, can't afford a coin revive), which must fail on 021's code and pass after the fix. Show the revert in the report.
4. **Ship switched off:** set `CONFIG.WEB_ADS_ENABLED: false`. With it off, the browser build must not load `adsbygoogle.js` or call `adConfig` or `adBreak`; add a test for that. Keep `WEB_ADS_TEST: true` and the placeholder `ca-pub-0000000000000000`. Never enter real IDs.
5. Add a short "Switching web ads on" checklist to `NOTES.md`: AdSense site approved, H5 Games Ads approved, publisher ID entered by Eugene, consent message live, test on a Netlify preview, then set `WEB_ADS_ENABLED: true`.

## Done when
The new F1 test fails on 021's code and passes after the fix. With `WEB_ADS_ENABLED: false`, no Google script loads and no ad calls happen (tested). The Android path is unchanged (`git diff origin/main -- android/` is empty). `bash tools/check.sh` passes.

## Out of scope
Real IDs, consent message setup, AdMob, billing, layout, anything outside `Ads`, its tests, `CONFIG` and `NOTES.md`.

## Read first
`CLAUDE.md`, `_reports/2026-12-14-022-review-021.md` (F1–F4), `_reports/2026-12-14-021-web-ads.md`, the `Ads` code and `tools/test-web-ads.mjs`.

## Housekeeping
Push `feat/021-web-ads` when done (never `main`, no PR, no merge). Time box about 60 minutes. Two strikes and stop. Don't start another session, helper agent or scheduled task. Report `_reports/2026-12-14-023-web-ads-fixes.md` (Done, Blocked, Needs Eugene as yes/no with a recommendation, files changed, run time, production deploys: 0). Mark this brief done; update `NOTES.md` and the milestone line in `CLAUDE.md`.
