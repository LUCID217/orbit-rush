# Blind-Spot Review — Orbit Rush (sweep)

**Scope:** whole project on `main` at `5265946` (29 Nov 2026, "NOTES: Node missing on this PC…"); shallow clone of `LUCID217/orbit-rush`
**Baseline:** clean checkout, no uncommitted changes. All briefs 001–011 are on `main`; the tests from each brief are present and pass.
**Excluded:** `node_modules/` (not installed), `android/` Gradle wrapper and generated files, `fastlane/` store text (only checked that it exists), images
**Languages:** one 3,125-line `www/index.html` (HTML/CSS/JS), Android/Capacitor config, Node check scripts
**Checks run:** `bash tools/check.sh` with Node v22.23.5 → **OK** (check + revive, save, shot, ads and render tests all pass; 2 warnings: test AdMob IDs, `ADS_TESTING_MODE` true). Nothing installed, no project files changed, no device or emulator. **Every finding below is code-traced; none was confirmed on a device.**
**Passes with no new findings:** 1 Duplicate (one small item, see #10), 2 Inefficient (beyond #7), 3 Redundant, 8 Speculative
**Findings:** 10 (Critical 0 · High 3 · Medium 3 · Low 4) · 8 confirmed, 2 plausible · plus release blockers

---

## Verdict: not production-ready yet, but close

The code is in good shape. The agent kit has worked: money, saves and hit detection are guarded by tests, and dead code is almost zero. What stands between this and a Play upload:

1. **Release config, already known and listed in the README:** test AdMob IDs, `ADS_TESTING_MODE: true`, placeholder in-app product IDs, the default launcher icon, a privacy policy, and Play Console forms.
2. **The device test list in `NOTES.md` hasn't been run.** Ads and billing have only been tested with fake plugins.
3. **Three open decisions from review 011** (finding #4), still unfixed.
4. **Two new High findings from this review** (#1, #2), both in retention and revenue, plus one to settle on a device (#3).

---

## 1. [HIGH · CONFIRMED · Intent] Coming back to the app from the background doesn't count as "opening the game"
**Where:** `www/index.html:3118` (`Progress.checkDaily()` runs once at boot), `:1338–1350`; `:2844` (`Billing.reconcile` only in `Billing.init`); lifecycle `:3091–3093` (resume does nothing)
**Evidence:** the daily streak and daily XP are only checked in the boot sequence. `appStateChange` only handles `isActive:false` (pause). Nothing runs on resume. Android often keeps a game in memory for hours or days, so tapping the icon resumes it without a reload.
- Promise: `CONFIG.STREAK_DAILY_XP` "instant XP on first launch of the day"; the home screen shows a STREAK counter.
- Promise: `STR.iap_pending` "it's added next time you open the game after it clears".
**Why it matters:** a player who opens the game every day from the background gets no daily XP and no streak tick. If the process then dies and they cold-launch days later, `lastDay` is old and the streak **resets to 1** even though they played daily. The streak also feeds the XP multiplier (`xpMult()`, up to +100%), so they lose that too. A cleared pending payment isn't added until a cold start either. Streaks are a core retention hook for a LATAM/SEA ad-revenue launch.
**Proposed fix:** on `appStateChange` with `isActive:true`, and on `visibilitychange` when the page becomes visible, call `Progress.checkDaily()` (it already no-ops on the same day) and `Billing.reconcile(true)`. (`NOTES.md` "Ideas" already has the reconcile half.)
**Blast radius:** lifecycle block (`wireLifecycle`) only; `checkDaily` and `reconcile` unchanged
**Could break:** a streak toast appearing over the pause screen on resume. Check it reads well.
**Verify by:** add a case to `tools/test-save.mjs` or a new test: boot on day 1, fake a resume on day 2 and confirm streak 2 and the XP is granted; resume again the same day and confirm nothing changes. On a device: open the app, background it, change the date forward a day, resume.
**Behaviour change:** yes (intended) · **Depends on:** none

## 2. [HIGH · CONFIRMED · Intent / leads nowhere] Game-over ad buttons don't update when an ad loads or gets used
**Where:** `:2385` (Continue shown or hidden once, at game over), `:2389` (2× XP enabled or disabled once), `:2651` (`onRewardedVideoAdLoaded` only sets a flag), `:2654` (dismiss clears `rewardedLoaded`), `:2750` (`showRewarded` returns silently when nothing is loaded)
**Evidence:** traced two cases.
- **Ad not ready at the moment of death** (early in a session, or the death right after a rewarded ad): Continue is hidden and 2× XP is disabled. When the ad finishes loading a few seconds later, nothing re-renders them, so both offers stay off for that whole game-over screen.
- **Watch 2× XP, then tap Continue:** after the 2× XP ad, `rewardedLoaded` is false while the next one loads, but Continue is still visible. Tapping it does nothing, with no message, until the reload finishes.
**Why it matters:** rewarded ads are the earner that Remove Ads doesn't touch. The most natural flow (take 2× XP, then continue) hits a dead button, and early-session deaths lose both offers.
**Proposed fix:** add one `UI.refreshRewardButtons()` that applies the two lines from `gameOver()`. Call it from `onRewardedVideoAdLoaded`, from `onRewardedVideoAdDismissed` and after granting a reward, but only while `Game.state==="over"`.
**Blast radius:** `UI.gameOver`, the two `Ads` listeners, `grantPendingReward`
**Could break:** the interstitial gate. `onGameOver` decides `reviveOffered` from `rewardedLoaded` at death time, so leave that as it is.
**Verify by:** extend `tools/test-ads.mjs` with the fake plugin: die with rewarded not loaded, fire `onRewardedVideoAdLoaded`, and assert Continue is visible and 2× XP enabled; take 2× XP, assert Continue hides until the next load and shows after it.
**Behaviour change:** yes (intended) · **Depends on:** none

## 3. [HIGH · PLAUSIBLE · Lifecycle] The interstitial and the next run start at the same moment
**Where:** `:2211`, `:2212`, `:2215–2219` (`Ads.reviveDeclined()` then `Game.startRun()` / `this.home()` straight after), `:2734–2745` (`flushInterstitial` is async)
**Evidence:** `flushInterstitial()` suspends audio, then `await`s `showInterstitial()`. The caller doesn't wait, so `startRun()` runs immediately and calls `Music.play("game")` → `Audio2.ensure()` → `ctx.resume()`. That undoes the suspend, against the comment at `:2740` "never play game audio under an ad". The run is now live under the ad. If Capacitor fires `appStateChange(isActive:false)` when the ad covers the app (likely, since the ad is its own Android activity), `UI.pause()` runs and the player comes back from every interstitial to the **Pause screen** instead of a fresh run.
**Why it matters:** this happens on every interstitial: a flash of music under the ad and an extra tap after it. The fake plugin in `test-ads.mjs` can't show this.
**What would settle it:** the device test in `NOTES.md` ("die 3 times… the ad appears") plus two checks: is the music silent under the ad, and what screen do you land on after closing it?
**Proposed fix (if confirmed):** start the run or go Home only after the interstitial closes, by awaiting `flushInterstitial()` (which resolves on dismiss) or by queuing the action until `interstitialAdDismissed`.
**Blast radius:** the three "revive declined" handlers, the back-button handler (`:3100`), `Ads.flushInterstitial`
**Could break:** if the ad fails to show, the player must still get their run. Keep the `catch` path calling the queued action.
**Behaviour change:** yes · **Depends on:** the device test

## 4. [MEDIUM · CONFIRMED · Still open] Three decisions from review 011 are still unanswered
**Where:** `_reports/2026-11-29-011-fresh-review-005-010.md`, "Needs Eugene" 1–3; code unchanged at `:2805–2809`, `:2622` with `:2703`, `:1747`
**Evidence:** re-traced all three on current `main`, and all three are still present:
1. **Withdraw, then re-allow ad consent in one session:** ads stay off until restart (`start()` already ran; nothing re-shows the banner or reloads ads).
2. **Consent form can pop up mid-run** after an offline launch (the retry re-runs the whole `init()`, including `showConsentForm`).
3. **Off-screen limits** `-40 / vw+40 / vh+80 / -120` (`:1747`) are hard-coded, outside `flightStep()` and `CONFIG`. They're safe today by about 8 px.
**Why it matters:** #2 can interrupt a run for EEA/UK players. #3 is a hidden assumption in hit detection that a tuning change could break.
**Proposed fix:** as written in the 011 report (each has a fix and a test). Item 3 is a pure move into `CONFIG`, like brief 007.
**Behaviour change:** 1–2 yes, 3 no · **Depends on:** your call (brief 012?)

## 5. [MEDIUM · CONFIRMED · Intent] Mission slots can get stuck for a very long time
**Where:** `:1155–1163` (`Missions.ensure`), `:1151` (level missions), `:1354–1357` (`rebirth()` resets level)
**Evidence:**
- **Rebirth gate leak:** the comment says "level-gate the rebirth mission so new players don't see it", but the gate re-rolls only once, and the re-roll can be "rebirth" again (1 in 6). So a new player gets "Rebirth once" about 1 in 36 times a slot refills. Over the first ~30 missions that's roughly a 57% chance. That mission needs level 50, so the slot is dead for weeks.
- **Level missions after a rebirth:** "Reach level 52" was generated at level 50; after rebirth the player is level 1, and progress is `max(p, level)`. That slot is stuck until they climb back to 52.
There's no way to skip or re-roll a mission.
**Why it matters:** one of the three daily goals goes dead, which weakens the retention loop missions exist for.
**Proposed fix:** (a) in `ensure()`, loop the re-roll until it isn't rebirth (bounded, e.g. 10 tries); (b) on `rebirth()`, regenerate any `level` missions whose target is above the new level. Both are seeded, so the results stay deterministic.
**Blast radius:** `Missions.ensure`, `Progress.rebirth`; touches `S.missions` (saved, but the format doesn't change)
**Could break:** the missions shown in an existing save change once after rebirth. That's acceptable, but mention it in the brief.
**Verify by:** a test that generates 1,000 missions at level 1 and asserts none is rebirth; rebirth at level 50 with a level-52 mission and assert it's replaced.
**Behaviour change:** yes · **Depends on:** none

## 6. [MEDIUM · PLAUSIBLE · Intent] "Privacy & ad options" is shown to everyone but likely does nothing outside consent regions
**Where:** `:227` (button), `:2279` (hidden only when there's no plugin), `:2794–2800`
**Evidence:** on Android the button always shows. Outside the EEA/UK/US states, UMP reports the privacy options form as not required, and `showPrivacyOptionsForm()` usually errors. The error is caught and logged, so the player taps and nothing happens. Your launch markets (LATAM, SEA) are mostly outside consent regions.
**What would settle it:** check whether `requestConsentInfo()` in the pinned 7.2.0 typings returns `privacyOptionsRequirementStatus` (in `node_modules/@capacitor-community/admob/dist/**/*.d.ts`, per `CODING_STANDARDS.md`). If it does, show the button only when that's `REQUIRED`, as Google recommends. Device test: non-EEA device, tap the button.
**Proposed fix:** gate the button on `privacyOptionsRequirementStatus === "REQUIRED"`, or show a short "No ad privacy options needed in your region" toast instead of nothing.
**Blast radius:** `UI.init`, `Ads.checkConsent`, `Ads.showPrivacyOptions`
**Could break:** EEA players losing the entry point if the status is read wrong. Keep the 011 EEA device test.
**Behaviour change:** yes · **Depends on:** the typings check

## 7. [LOW · CONFIRMED · Inefficient / standards] An array is allocated every frame in the game loop
**Where:** `:1720` `for(const ring of [this.cur,this.next])`
**Evidence:** creates a new array every frame, against `CODING_STANDARDS.md` "No per-frame allocation in the game loop". Tiny cost, but it's the project's own rule.
**Proposed fix:** handle `this.cur` and `this.next` with two plain statements, or a small `updateRing(ring,dt)` helper.
**Blast radius:** `Game.update` only · **Could break:** nothing
**Verify by:** `test-render.mjs` / `test-shot.mjs` still pass; optionally add a check that fails on `of [` inside `Game.update`.
**Behaviour change:** no

## 8. [LOW · CONFIRMED · Intent] Shop item names are hover-only for owned and locked items
**Where:** `:2473` (`cell.title=item.name`), owned-cell click `:2491–2498`, locked-cell click `:2479–2482`
**Evidence:** `CLAUDE.md` rule 8: "No hover-only information." On touch, an item's name only appears when you try to buy it. Tapping an owned item equips it with no name shown, and tapping a locked one shows only the XP cost.
**Proposed fix:** include `item.name` in the equip toast (`tr("equipped",…)` already exists) and in the locked toast.
**Blast radius:** `UI.renderUnlocks` · **Could break:** nothing
**Verify by:** on a phone, tap owned and locked cells and confirm each toast names the item.
**Behaviour change:** yes (small)

## 9. [LOW · CONFIRMED · Leads nowhere] Saved fields that nothing writes, and a counter nothing reads
**Where:** `:713` `ringsTotal`, `perfectsTotal` (in `DEFAULT_SAVE`, never written or read); `:708` `v:1` (never read); `:1380`, `:1591` `Game.flipsSeen` (incremented, never read or reset)
**Why it matters:** small, but `v` matters. `CODING_STANDARDS.md` says a format change "bumps a schema version and adds a migration", yet nothing reads `v`, so the first real migration has no hook.
**Proposed fix:** remove `flipsSeen`. For the save fields, either start counting them (useful stats) or leave them; don't remove fields from the save without your sign-off (save format is a one-way door). Add a `migrate(s)` step in `loadSave()` that reads `s.v`, even if it does nothing yet.
**Behaviour change:** no

## 10. [LOW · CONFIRMED · Duplicate / stale docs] Small drift
- `Juice.perfect` (`:2101–2102`) calls the Capacitor Haptics plugin directly instead of the `Haptics` module (`:1016`). Two ways to buzz, and only one has the browser fallback.
- `CLAUDE.md`'s "Current milestone" still says briefs 002–003 are "on branch `agent-kit` (not pushed)", and `DESIGN_THESIS.md` "Status (28 Nov)" says `main` is unchanged until the merge. Both are now on `main`, and `main` deploys publicly. Agents read `CLAUDE.md` first every session, so this is worth correcting.
**Proposed fix:** add `Haptics.heavy()` and use it in Juice; update the two status lines.
**Behaviour change:** no

---

## Release blockers (already known; listed so nothing is missed)

| Item | Where | Status |
|---|---|---|
| Google test AdMob IDs | `CONFIG` `:307–310`, `capacitor.config.json`, `AndroidManifest.xml` | `scripts/set-ad-ids.js` does all three |
| `ADS_TESTING_MODE: true` | `CONFIG` `:312` | the same script turns it off |
| Placeholder in-app product IDs | `CONFIG` `:444–449` | create in Play Console, then paste |
| Default launcher icon | `android/app/src/main/res/mipmap-*` | per README step 4 |
| Privacy policy | Play Console field (required with ads). The Android app has no in-app link; the only link is in the web email card (`:265`) | consider adding the link next to "Privacy & ad options" |
| Device test list | `NOTES.md` "Test on a device before upload" | not yet run |
| Node on your PC | `NOTES.md` "Known bugs" | `check.sh` and the Stop hook can't run locally until Node LTS is installed |

## Suggested fix order
1. **#1** (resume counts as opening the game) and **#2** (ad buttons refresh): both small, both protect retention and revenue. Each comes with its test.
2. **#4**: decide the three 011 items (a brief 012 could take all three).
3. **#5**: missions.
4. Release config (`set-ad-ids.js`, product IDs, icon, privacy link), then **the device test list**, adding the checks for **#3** and **#6** to it.
5. Fix **#3** and **#6** if the device test confirms them.
6. **#7–#10**: a tidy-up brief.

**Nothing has been changed. All fixes await Eugene's approval.**
