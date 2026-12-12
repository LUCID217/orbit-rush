# 019: Release review of 016–018 (release/2026-12-12)
Scope: diff `origin/main...origin/release/2026-12-12`, whole game in view where it touches   Branch: `release/2026-12-12` @ `3aad0e1`
Check: **passed** at start and end, with the Playwright layout test run (2 known warnings: test AdMob IDs, `ADS_TESTING_MODE`)   Production deploys this run: 0
Verdict: **Merge to `main`: yes.** E1–E7 and the folded items are all fixed. Each one has a test, and 22 of 27 reverted fixes made a test fail. Of the 5 that didn't, 2 are redundant code and 3 are test gaps. Nothing is Critical or High. The worst finding is a test gap on a money path: the code is correct, but nothing fails if the coin-pack save wait in the boot/resume purchase check is removed (F1). I need two yes/no answers below. Neither blocks the merge.

Reviewer built none of 016–018 and none of the Nov 29 commits. Report only: nothing fixed. As the run prompt said, only this report is committed, so the brief status, `NOTES.md` and the `CLAUDE.md` milestone are left for Claude (chat).

## Needs Eugene   (reply "approve E1, E2")
E1 [— · one-way (merge to `main` deploys the web build) · big · Confirmed] **Merge `release/2026-12-12` to `main`? Recommend: yes.** Two-tab save loss, lost best/coins on leaving a run, the small-phone layout and the resize light bug are all fixed and proven in Chromium. Note: this merge also ships the 29 Nov commits `aa02d45` (consent re-allow, consent form never mid-run, off-screen bounds in `CONFIG`) and `14e5ff6` (`.gitattributes`) to `main` for the first time. The Fable review read `main` and never saw them; this review covered them (F-list clean, mutations M25–M26 caught).
   Before Play upload (not before this merge): the device checks in `NOTES.md` (016 a/b, 018 ×5).   Detail: section "E-items"

E2 [MEDIUM · two-way · small · Confirmed] **Add three small test cases to the next build brief (no code change)? Recommend: yes.** (a) `Billing.reconcile` consumes only after the grant is on disk (F1, money). (b) Game over after a backgrounded run that scored nothing more still says NEW BEST (F2). (c) The layout test fails if `.screen` goes back to `justify-content:center` (F3). Cost: about 1.05× of that brief; no new process.   Detail: F1–F3

E3 [LOW · two-way · big (ads revenue) · Likely] **Accept that pause → Home now lets a player leave a doomed shot without dying (no death, so no interstitial count)? Recommend: yes.** It's the fair side of E5. A player can only do it by pausing mid-flight, and it pays the same coins as dying. Revisit only if AdMob shows interstitials per session well under plan after launch.   Detail: F5

Still waiting from earlier reports (I agree with each recommendation): 017 #1 Restart banks the run (yes), 017 #2 keep save `v:1` (yes: additive field with a default, and safe to roll back because the old code ignores `saveCount`), 017 #3 ghost-bar `lastRun` unchanged on leave (yes), 018 #2 Playwright on the laptop (yes), 018 #3 missions scroll on 320×568 (yes).

## Done
Nothing: report only.

## Blocked
Nothing.

## Still open    (known before this review)
- Device test list in `NOTES.md`, plus the 016/018 device lines (license-tester coin pack kill, slow-card Remove Ads, banner and privacy-button checks on a phone). From: briefs 002, 016, 018.
- F8 of the Fable review: rewarded CONTINUE starts the run under the ad. From: Fable 2026-12-12.
- F7 edge-to-edge on Android 15/16; F10 first-run rough edges (the "NEW IN SHOP" / streak toast covers the big score, seen again at 360×640 in this run); F11–F14. From: Fable 2026-12-12.
- N3 (Restart clears "play N runs"), N4 (no Remove Ads revoke on refund), N5 (failed save only logged); 30 Nov #5, #7–#10. From: 30 Nov reviews.
- Release blockers: test AdMob IDs, `ADS_TESTING_MODE`, placeholder product IDs, icon, privacy policy URL, Play forms, target audience 13+.
- Kit sync stale (`CLAUDE.md` "Kit synced: 2026-11-29"). The `CLAUDE.md` milestone line doesn't mention 012/016–018 yet. From: Fable 2026-12-12.

## Findings      (the evidence; Eugene can stop reading above)

### E-items: fixed / partly / not  (each fix reverted in a scratch copy, then the test run)
| Item | Status | Where (`www/index.html`) | Test, and does it fail when the fix is reverted? |
|---|---|---|---|
| E1 / N1 coin pack consumed before grant | **fixed** | `buyCoinPack` `:3158` (`isConsumable:false`), grant, `await this.saved()` `:3162`, then `consumePurchase` | `test-billing.mjs`: yes (M1 no wait: 1 FAIL; M3b consume before grant: check.mjs + billing FAIL). **Reconcile's wait `:3112` not covered (F1).** |
| E1 / N2 Remove Ads never acknowledged | **fixed** | `reconcile` `:3088`, `acknowledgePurchase` `:3100` | `test-billing.mjs`: yes (M3: 4 FAIL) |
| E2 layout under the banner | **fixed** | `.screen` `:47` (flex-start, spacers, scroll), `@media (max-height:700px)` `:209`, `.fit` blocks | `test-layout.mjs` (real Chromium, 4 sizes × 5 languages): yes for the shrink rules (M22: 15 FAIL). Not for the centring rule (M21 passes, F3) |
| E3 banner off in play | **fixed** | `Ads.onRunStart` `:2860`, called `:1603` startRun, `:1810` revive, `:2490` resume; mid-run load `bannerAdSizeChanged` | `test-ads.mjs` case 9: yes (M13, M23, M24). M14 (resume) passes, but it's redundant: the banner is already off while paused |
| E4 second tab wipes the save | **fixed** | `writeSave` `:811`, `storedSaveCount` `:822`, `storage` listener `:3365` | `test-save.mjs`: yes (M4: 2 FAIL, M5: 3 FAIL). Chromium, both sizes: A's run (best 27, coins 61) survived B's FX tap |
| E5 leaving a run loses best/coins | **fixed** | `bankRun` `:1756`, `leaveRun` `:1766`; Home `:2431`, Restart `:2351`, hidden `:3348`, pagehide `:3363` | `test-revive.mjs`: yes (M6–M9). Chromium: pause → Home stored best 14, coins 22. Headline path partly covered (F2) |
| E6 interstitial in the first minute | **fixed** | `Ads.init` `:2771` | `test-ads.mjs`: yes (M15) |
| E7 resize mid-run, wrong light | **fixed** | resize pause `:1482`, `playW`/`fit()`, `launch()` `:1639`, off-screen inside `flightStep` `:1926` | `test-shot.mjs`: yes (M11 no pause, M12 no kept width). Chromium 360×640↔640×360 and 412×915↔915×412: paused, width kept, rings in view, 27/27 green-light shots landed after the change. M10 (delete the off-screen bound) passes: the light still equals the shot, because the miss rule ends the flight anyway (Low, no finding) |
| 012 #1 resume counts as opening | **fixed** | `wireLifecycle` `back()` `:3352` | `test-resume.mjs`: yes (M18: 4 FAIL, M19: 5 FAIL) |
| 012 #2 live game-over ad buttons | **fixed** | `UI.adButtons` `:2548`, `Ads.refreshAdButtons` from the rewarded listeners | `test-ads.mjs`: yes (M16) |
| 30 Nov #6 privacy button for everyone | **fixed** | `checkConsent` `:2804` | `test-ads.mjs`: yes (M17) |
| (Nov 29, `aa02d45`) consent form never mid-run; re-allow | **fixed** | `safeForForm`, `onSafeScreen`, `afterConsent` | `test-ads.mjs`: yes (M25: 5 FAIL, M26: 2 FAIL) |

### Merge check
- `6c5e632` (016) clean. `8c3189f` (017) and `3aad0e1` (018): the only conflicts were `tools/check.sh` and `NOTES.md`, both settled by keeping both sides (remerge-diff read). `check.sh` runs billing → resume → layout, nothing lost. `NOTES.md` keeps the 016 and 018 device lines. No conflict markers anywhere.
- `www/index.html` auto-merged. I read the shared functions as merged. `Game.startRun`: `playW` is set before `Ads.onRunStart()`. `Game.revive`: `onRunStart`, `playW` kept. `UI.gameOver`: `prevBest` from `bestBeforeBank`, then `bankRun()`, with `adButtons()` in the old button lines' place. `UI.home`: `leaveRun()` runs while still paused, then `state="menu"`, `refit()`, `Ads.onMenu()`, so the banner comes back only after the state has left the run. Pause/resume: resume hides the banner, and `away()` pauses before banking. `wireLifecycle`: only 017 changed it; 018 adds nothing there. `setBannerSpace()` → `Game.resize()` mid-run doesn't pause (only the window `resize` event does) and doesn't change `vw` (the banner is an overlay). Coherent.
- `71a85dc` (test-only): correct. On the merged code, the old `test-resume.mjs` fails one assertion ("…though it still checks purchases"). The first resume's purchase check was still waiting on 016's `saved()` tick, so the one-at-a-time guard skipped the second. The new `settle()` flushes game timers; no assertion changed. The new test passes on 017's own code and fails 9/9 on `main`. The two resume events are still fired together before `settle()`, so the "count once" case is still a real concurrency test.

### F1 [MEDIUM] Reconcile's save-before-consume has no test  (Confirmed)
File: `www/index.html:3112` (`await this.saved();` in `Billing.reconcile`)
Trigger: delete that line and `test-billing.mjs` still passes (M2b). That covers the boot and every resume purchase check (a pack that cleared while away, or a buy whose own consume failed). Without the wait, `consumePurchase` goes out before the grant is written, and a kill in that gap loses a paid pack: the N1 shape again. The code is correct today. The standard "every money fix gets a test that fails on the old code" is met only for `buyCoinPack`.
Fix: in `test-billing.mjs` case 2, check that localStorage already holds the coins and token when the fake `consumePurchase` runs from `reconcile` (as case 1 does for the buy).
Retro: the same assertion pattern for every store call after a grant. `check.mjs` could also require `saved()` before each `consumePurchase` in `Billing`.

### F2 [LOW] NEW BEST after a banked run is only tested when the run scores more  (Confirmed)
File: `www/index.html:2498` (`prevBest=Game.bestBeforeBank??S.best`)
Trigger: change it to `S.best` and `test-revive.mjs` passes (M20), because the test lands 3 more rings after resuming. On the real fix-free path (background mid-run at a new best, come back, die without scoring), the headline would say "TIED YOUR BEST!" and the crew-list offer (`wasBest`) would be skipped.
Fix: one case: hide, resume, die at once, expect NEW BEST.

### F3 [LOW] The layout test doesn't guard "never `justify-content:center`"  (Confirmed)
File: `www/index.html:47`
Trigger: put `justify-content:center` back and `test-layout.mjs` still passes (M21). At the tested sizes the media query makes everything fit, so the clipping only comes back once content grows (a longer string, a fourth button).
Fix: a `check.mjs` rule (no `justify-content:center` on `.screen`), or a layout case with extra content that must scroll, not clip.

### F4 [LOW] Two tabs writing within the same moment can still overwrite each other  (Likely: traced, not run)
File: `www/index.html:811-819`
Trigger: tabs A and B both hold counter N. Chrome syncs `localStorage` to other tabs' processes asynchronously, so both can read N and write N+1. From then on neither sees the other as newer, and the last writer wins (the old F2 behaviour, for those two tabs). This needs two writes milliseconds apart from two tabs, so it's much rarer than the bug fixed, and the browser drive didn't hit it.
Fix (if ever wanted): on an equal counter with different content, treat the stored save as newer (or add a tab id to the counter).

### F5 [LOW] Leaving mid-flight skips the death  (Likely)
File: `www/index.html:2431`, `:1766`; deaths count only in `UI.gameOver`
Trigger: release on a doomed shot, tap pause while the dot flies, then Home: best and coins are banked, `S.deaths` doesn't move, no interstitial cadence step, no revive offer. Before 017 this lost the run's coins and best, so nobody did it. See E3.

### F6 [LOW] Returning from the Play purchase sheet runs the silent purchase check alongside the purchase  (Confirmed in pinned source; effect Likely)
File: `www/index.html:3352-3358`; `@capacitor/android@7.6.10` `BridgeActivity.java:94-98` (`fireStatusChange(true)` on every `onResume`; `false` only on `onStop` at depth 0, `:113-118`)
Trigger: the Play sheet is a translucent activity. Closing it fires `appStateChange {isActive:true}`, so `Billing.reconcile(true)` runs while `buyCoinPack`/`buyRemoveAds` are finishing. It's **money-safe**: `grantPack` is keyed by token, and a second `consumePurchase`/`acknowledgePurchase` only warns. But if reconcile wins, the grant is silent, and the player who just paid sees no "+N coins" / Remove Ads toast. It also runs a `getPurchases` after every ad closes (AdActivity is translucent too).
Fix: skip the resume check while a buy is in flight (a `Billing.busy` flag), or let `buyCoinPack` toast when `grantPack` returns false because reconcile just paid that token. Add it to the 016 device check (a): "the coins toast shows".

1 more Low, not written up: `boot-game.mjs` stubs `clearTimeout` as a no-op, so in tests `saveNow()` leaves the queued write to run again (one extra `saveCount` bump; harmless).

## Hunt list
- Economy loops: clean. `bankRun`/`payout` pay only what's new (Home, Restart, hidden, pagehide, a later death and a revive all tested); F5 is a choice, not a gain. N3 still open.
- Clock: clean for this diff (grace from `Date.now()` at launch; `checkDaily` on resume is the same daily rule as boot).
- Odds: clean. Off-screen miss now inside `flightStep()`, bounds fixed at release, and the light and the shot use the same `launch()`. Chromium: 27/27 green/amber taps landed after a mid-run rotation.
- Saves and shares: F4 (rare race), F2. Additive `saveCount` with default 0; old code ignores it, so a rollback of `main` is safe. A pre-017 tab still open across the deploy can overwrite once, the same as today, and the new tab's next write restores its copy. Unreadable save backed up before a write (tested).
- Shipped build vs tested build: the web build is the source file. Node tests use a stub DOM and fake plugins. This run added real Chromium (layout test, plus my drive at 360×640 and 412×915: run, pause → Home, two tabs, resize; no page errors). Android ads and billing are unproven by any green check (device list).
- Service worker and caching: n/a. Netlify publishes `www/` only (`netlify.toml`), so `_reports/` and its PNGs don't go public.
- Asset delivery and re-render loop: n/a (no image assets). `refit()` rebuilds stars only on a width change; `setBannerSpace` resizes the canvas twice per run (start and game over): fine.
- Ads and billing: F1, F6, E3/F5. Plugin calls match the pinned packages (`hideBanner`/`resumeBanner`, `privacyOptionsRequirementStatus`, `consumePurchase`/`acknowledgePurchase`, as the 016/018 reports cite). `check.mjs` now forbids `isConsumable:true` and enforces buy → grant → consume order. No real IDs anywhere.
- Platform: clean in this diff. The layout passes at 320×568, 360×640, 412×915 and 768×1024 in 5 languages. Touch, mouse and keyboard are unchanged (screens scroll with `touch-action:pan-y`). F7/F13 still open.
- Kit hygiene: Stop hook unchanged. Kit sync date stale (still open). `.gitattributes` (LF) is the only kit change.

## Playbook
- **Mutation pass in release reviews.** Where: every ETS release review that has fixes with tests. Why: reverting each fix one at a time in a scratch copy (a small script, 27 reverts in about 3 minutes here) found the three gaps above, which every report had called "fails on the old code". Cost: about 1.1× of a review.
- **For "on resume" hooks, read when the pinned wrapper fires them.** Capacitor 7 fires `isActive:true` on every `onResume`, including after translucent activities (Play sheet, AdActivity). Any game that runs store calls on resume should expect them alongside purchases (F6). Cost: none beyond reading.

## Run
- Started 08:45 UTC, report written about 09:00 UTC; about 15 minutes of the 60-minute box.
- Check: `bash tools/check.sh` with `NODE_PATH=/opt/npm-tools/node_modules` (Playwright pre-installed outside the repo; nothing installed in the repo). Start: exit 0. End: exit 0, all 8 tests OK including `LAYOUT TEST: OK` (40 cases), `CHECK: OK (2 warn)`.
- Scratch only (outside the repo): mutation copies, the Chromium drive script and screenshots, `npm pack @capacitor/android@7.6.10`.
- Production deploys: 0. Nothing pushed to `main`, no PR, no Netlify, Play Console or AdMob.
