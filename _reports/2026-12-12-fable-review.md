# 2026-12-12: Fable fresh review (whole game, live web build)

Scope: whole game, report only   Branch read: `origin/main` @ `5265946` (the live web build; the same commit the 30 Nov reviews read)
Check: **passed** at the start and at the end (`bash tools/check.sh`, 2 known warnings: test AdMob IDs, `ADS_TESTING_MODE` true)   Production deploys this run: 0
Reviewer wrote none of this code. Nothing fixed, no briefs written, `NOTES.md` and `CLAUDE.md` not touched (report only, as asked). Ignored: `tools/clips`, branch `tools/clip-pipeline`.

**Verdict.** The live web build is safe to leave up: no crash, no console errors, and nothing rigged (ADR 0006 holds: one flight function, one scoring function, the traffic light matched 1,900 of 1,900 test shots; flips and the free save are visible to the player). It is **not ready for a Play upload**: all 15 findings from 30 Nov are still on `main`, including two High billing bugs that I checked against the pinned plugin's own source, and this review adds a High layout problem on small phones with the banner showing. The worst new things a web player hits: a second open tab can wipe the whole save, and leaving a run without dying throws away a new best score the game has already celebrated.

How this was checked: every hand-written line of `www/index.html` read; the web build driven in real Chromium (Playwright) at 320×568, 360×640, 390×844, 412×915, 640×360 and 768×1024 in all five languages; the pinned packages `@capacitor-community/admob@7.2.0`, `@capgo/native-purchases@7.19.3`, `@capacitor/app@7.1.2` and `@capacitor/android@7.6.10` downloaded to a scratch folder and read (never run, nothing installed in the repo). **No device, no emulator, no real ad or billing call**: Android findings are code-traced or simulated in Chromium and say so.

## Needs Eugene   (reply "approve E1, E3"; worst first)

E1 [HIGH · one-way (real money) · big · Confirmed in plugin source] **Build briefs 012 and 013 before any Play upload, and let 013 change one check rule? Recommend: yes.** A coin pack is consumed before the game grants it, so a crash mid-purchase takes the player's money for nothing (N1); a cash-payment Remove Ads sale is never acknowledged, so Google refunds it after 3 days (N2). Both still on `main`.
   Fix: as written in the two briefs on branch `brief-012-resume-and-ad-buttons`. Note: `tools/check.mjs:114` today **fails the check unless coin packs use `isConsumable:true`**, the exact pattern N1 says is dangerous, so 013 has to change that rule (a check change is yours to approve).   Check: 013's fake-plugin test (grant then consume; acknowledge on boot).   Detail: F9, section "30 Nov findings"

E2 [HIGH · two-way · big (ads) · Likely, simulated] **Fix the home and game-over layout for 16:9 phones with the banner showing? Recommend: yes, before upload.** On a 360×640 phone with the banner's space reserved, the Home button and "Privacy & ad options" end up under the banner ad and the headline is cut off the top. A button under an ad means accidental ad clicks (an AdMob policy risk for the whole account) and a privacy button players can't reach.
   Fix: let the screens scroll or shrink when they don't fit (they centre and clip today).   Check: one Playwright layout test at 360×640 with the banner space reserved, every language: no button below the banner line.   Detail: F1

E3 [MEDIUM · two-way · big (ads) · Likely] **Hide the banner during a run (menus and game over only)? Recommend: yes.** The whole screen is the tap target in play, and the banner sits at the bottom of it for the entire run. That is the placement AdMob warns about for accidental clicks. Costs some banner impressions; it's a revenue call, so yours.
   Fix: `hideBanner()` in `startRun`/`revive`, `resumeBanner()` on game over and Home.   Check: a case in `tools/test-ads.mjs`.   Detail: F6

E4 [HIGH · two-way · big (saves) · Confirmed in Chromium] **Stop a second open tab from wiping the save? Recommend: yes.** Each tab keeps its own copy of the save and writes the whole thing back. I played a run in tab A (best 43, 59 coins), toggled FX in an older tab B, and tab A's progress was gone: best 0, coins 0. Uncommon on a phone, easy on a desktop; when it happens the loss is total.
   Fix: listen for the browser's `storage` event and reload the save (or re-read before each write).   Check: a two-tab test in `tools/test-save.mjs` with two boots sharing one store.   Detail: F2

E5 [MEDIUM · two-way · big (economy) · Confirmed in Chromium] **Bank the run's best score and coins when a run ends without a death? Recommend: yes for Home, a closed tab and a killed app; your call for Restart.** I beat a best of 5 with 27 (the game showed "NEW BEST!"), paused, tapped Home: best still 5, the run's coins gone. Same after a reload mid-run, which is what a low-memory phone does to a backgrounded tab. XP is kept, so the loss is uneven.
   Fix: call the existing pay-once `Game.payout()` and the best-score update when a run is left or the page is hidden.   Check: a case in `tools/test-revive.mjs` (leave mid-run, pay once, best kept).   Detail: F3

E6 [MEDIUM · two-way · big (ads, retention) · Likely] **Give brand-new players a short grace before the first interstitial? Recommend: yes: count the 60 s gap from app launch.** The first interstitial is due on the 3rd death and the 60-second gap doesn't count from launch. A new player who misses three times can get a full-screen ad well inside the first minute of their first session.
   Fix: start `Ads.lastInterstitialAt` at launch time, or add a CONFIG "no interstitial before N deaths".   Check: a case in `tools/test-ads.mjs`.   Detail: F5

E7 [MEDIUM · two-way · big (scoring) · Confirmed in Chromium] **Pause the run when the screen size changes, and move the off-screen miss into `flightStep()` (review 011, item 3)? Recommend: yes, in the next build brief.** After a rotation mid-run the traffic light showed green and the shot was ruled a miss: the one case found where the light is wrong. Reachable on web (rotate, resize) and on Android tablets and foldables, where Android 16 ignores the portrait lock.
   Fix: `UI.pause()` on resize during a run and keep the play area's width for the run; put the screen bounds inside `flightStep()` so the light sees them.   Check: `tools/test-shot.mjs` with a resize between prediction and shot.   Detail: F4

## Done
Nothing: report only.

## Blocked (before a Play upload; none of these is a code decision)
- **Device test list in `NOTES.md` still not run.** Add to it: (a) an Android 15 or 16 phone: pause button, score and banner are clear of the status and navigation bars (F7); (b) watch a rewarded CONTINUE to the end: does the run start while the ad is still up, is music silent under it (F8); (c) the 30 Nov #3 check (what screen you land on after an interstitial).
- **Play Console target audience: 13+ only.** The game passes no child-directed or content-rating settings to AdMob (`initialize()` at `www/index.html:2639`). If any under-13 group is ticked, the Families policy applies and the ad setup is not compliant. Your form to fill in; recommend 13+.
- Known release blockers unchanged: test AdMob IDs, `ADS_TESTING_MODE`, placeholder product IDs, default icon, privacy policy URL (no privacy policy link inside the Android app), Play forms.
- `ets-games.netlify.app` is not reachable from this session, so the email card's live endpoints were not tested (F11).

## 30 Nov findings: status on `main`
`main` has not moved since the commit both reviews read (`5265946`), and branch `brief-012-resume-and-ad-buttons` adds only briefs 012 and 013 and the two reports: **no code**. So all 15 are still present. Each was re-read on `main`; lines are `www/index.html`.

First review:
1. Resume doesn't count as opening the game (daily streak, pending payment): **still present** (`:3118` boot only, `:3086-3093`). Brief 012 written, not built. Also hits a web tab left open overnight.
2. Game-over ad buttons don't refresh when an ad loads or is used: **still present** (`:2385`, `:2389`, `:2651`, `:2654`). Brief 012.
3. Interstitial and the next run start together: **still present**, still unproven on a device (`:2211-2219`, `:2734-2745`). New fact for the fix: in the pinned plugin `showInterstitial()` resolves when the ad *opens*, not when it closes (`AdInterstitialExecutor.java:69-70`), so "await it" will not work; wait for `interstitialAdDismissed`.
4. Three decisions from review 011: **all three still present** (re-allow consent `:2804-2809`; consent form mid-run `:2703` with `:2622`; off-screen limits `:1747`). The third is now shown to make the light wrong (E7).
5. Mission slots can get stuck: **still present** (`:1159` re-rolls once; level missions after rebirth `:1151`, `:1175`).
6. "Privacy & ad options" shown to everyone: **still present, now confirmed from source**. The pinned typings and Android code do return `privacyOptionsRequirementStatus`, the game never reads it, and `showPrivacyOptionsForm()` rejects when no form is needed (`AdConsentExecutor.java:91-93`), so the tap does nothing outside consent regions.
7. Array allocated every frame: **still present** (`:1720`).
8. Shop item names hover-only: **still present** (`:2473`).
9. Unused save fields, `v` never read, `flipsSeen`: **still present** (`:708`, `:713`, `:1380`, `:1591`).
10. Haptics called directly in Juice; stale status lines: **still present** (`:2101-2102`; `CLAUDE.md` milestone still says briefs 002-003 are "on branch `agent-kit` (not pushed)").

Second review (v2):
- N1 Coin pack consumed before it is granted: **still present, confirmed in plugin source** (`:2904`; plugin `NativePurchasesPlugin.java:224` consumes, `:273` resolves after). Brief 013 written, not built.
- N2 Pending Remove Ads never acknowledged: **still present, confirmed in plugin source** (`:2851-2856`; the plugin's `getPurchases` never acknowledges). Brief 013.
- N3 "Play N runs" mission cleared by pause → Restart: **still present** (`:2222`, `:1493-1495`).
- N4 Remove Ads never taken away after a refund: **still present** (`:2942` is the only write).
- N5 A failed save is only logged: **still present** (`:766-767`). Seen in Chromium with storage blocked: the game boots and plays, nothing is saved, no message.

## Still open (known before this review)
- Node not installed on Eugene's PC (`NOTES.md` blocker, 29 Nov).
- Review 001 items 10, 21, 22 (device and Play Console work).
- Kit sync is stale: `CLAUDE.md` says "Kit synced to playbook: 2026-11-29"; the playbook has changed since (process-cost rule 10 Dec, one session per folder 6 Dec). One kit-sync item, not urgent.

## Findings (evidence; Eugene can stop reading above)

### F1 [HIGH] Home and game-over screens clip on 16:9 phones once the banner is up  (Likely: simulated in Chromium, not on a device)
File: `www/index.html:42-49` (`.screen`: `justify-content:center`, padding reserves `--banner-h`, no scrolling), `:208-228`, `:231-252`
Trigger: Chromium at 360×640, "Privacy & ad options" shown and `--banner-h:60px` as on Android. Home screen: logo top at −19 px (English) to −44 px (Filipino); privacy button at 556-596 (English) and 582-622 (Filipino) against a banner starting at 580. Game over with all three reward buttons: headline at −23 to −62 px (the "NEW BEST" line is off-screen), Home button at 563-603 (English), 594-634 (Portuguese), 602-642 (Filipino, entirely under the banner). At 412×915 everything fits. The web build as shipped (no banner, no privacy button) fits at 360×640 and 320×568.
Fix: allow the screen to scroll, or tighten gaps when content is taller than the space above the banner.
Retro: a layout test in a real browser. The current tests boot the game in Node with a stub DOM (`tools/boot-game.mjs`), so no test can see layout; `CODING_STANDARDS.md` asks for 16:9, 19.5:9 and 4:3 checks and nothing enforces it.

### F2 [HIGH] A second open tab overwrites the whole save  (Confirmed in Chromium)
File: `www/index.html:730` (save loaded once at boot), `:763-769` (`save()` writes all of `S`); no `storage` listener anywhere
Trigger: two tabs on the game. Tab A: run to best 43, 59 coins, 513 XP, saved. Tab B (opened before the run): tap FX. Storage now holds best 0, coins 0, XP 40; tab A after reload shows the same.
Fix: on the `storage` event for `SAVE_KEY`, reload `S` (or refuse to write an older copy over a newer one, e.g. a save counter).
Retro: test with two boots sharing one store. Also covers the Android app only if a second WebView ever exists; today this is a web problem.

### F3 [MEDIUM] Leaving a run without dying loses its coins and its best score  (Confirmed in Chromium)
File: `www/index.html:2222-2223` (pause → Restart / Home), `:2372-2376` (best and coins are only written in `gameOver()`), `:3086-3088` (hidden tab only pauses), `:1570` ("NEW BEST!" shown mid-run)
Trigger: save with best 5, 10 coins. Six perfects: score 27, "NEW BEST!" on screen. Pause → Home: best 5, coins 10, last run 0. Repeat and reload the page mid-run: same, while XP went up both times.
Fix: pay out and record the best when the run is left or the page is hidden (the payout already pays only what is new).
Retro: test through `Game`/`UI` entry points. Related: N3 (a run counts at start) could be settled in the same brief.

### F4 [MEDIUM] After a screen-size change mid-run the traffic light can be wrong  (Confirmed in Chromium)
File: `www/index.html:1747` (off-screen miss uses the live `this.vw`, outside `flightStep()`), `:1515-1528` (`predictRelease()` has no such check), `:1409`, `:1424-1439` (resize mid-run)
Trigger: start a run at 915×412, change to 412×915. The current ring is at x≈800 in a 480-wide view; the light showed a non-miss, the shot was ended by the off-screen check and used the free save. The rings are also off-screen, so the run is unplayable. On Android the manifest locks portrait, but with `targetSdkVersion 36` Android 16 ignores that lock on screens 600dp and wider, and split-screen resizes too.
Fix: E7.   Retro: extend `tools/test-shot.mjs`; this is review 011 item 3 with a real failing case.

### F5 [MEDIUM] First interstitial can land inside a new player's first minute  (Likely)
File: `www/index.html:2598` (`lastInterstitialAt:0`), `:2722` (gap measured from 0, so always "cooled" at first), `:2726`
Trigger: read only. Three quick misses on a fresh install (a first run that scores 0 takes a few seconds, see F10) and the interstitial is due as soon as one is loaded.
Fix: E6.   Retro: a `test-ads.mjs` case; ADR 0006 says ads have "a cap and a minimum interval" and a new player gets neither at the start.

### F6 [MEDIUM] Banner stays up during play in a tap-anywhere game  (Likely: policy judgement)
File: `www/index.html:2662-2668` (shown once at start); no `hideBanner`/`resumeBanner` call exists; `:1412` (whole canvas is the tap target)
Fix: E3.

### F7 [MEDIUM] Android 15/16 draw the app under the system bars; nothing in the project handles it  (Likely: needs a device)
File: `android/variables.gradle` (`targetSdkVersion = 36`), `capacitor.config.json` (no `android.adjustMarginsForEdgeToEdge`; the pinned Capacitor 7.6.10 defaults it to `"disable"`, `CapConfig.java:291`), `www/index.html:16-17`, `:163` (the pause button and HUD rely on `env(safe-area-inset-*)`)
Trigger: targeting API 35+ forces edge-to-edge. Whether the WebView reports the bars as safe-area insets depends on the phone's WebView version. If it doesn't, the pause button and score sit under the status bar and the bottom of the game under the navigation bar.
Fix: set `adjustMarginsForEdgeToEdge` (try `"auto"`) after a device check.   Retro: a line in the device test list.

### F8 [LOW] Rewarded CONTINUE restarts the run when the reward is earned, not when the ad closes  (Plausible: needs a device)
File: `www/index.html:2653` → `:2765-2776` → `Game.revive()` `:1672-1683` (`state="playing"`, `Music.play`)
The reward event normally fires before the player closes the ad, so the dot is orbiting and music resumes under the ad (against the comment at `:2740`). Orbiting is safe, so no unfair death; it is a polish and policy-tidiness point. Fix with #3: revive on `onRewardedVideoAdDismissed` if a reward was earned.

### F9 [LOW] The check enforces the pattern N1 says is dangerous
File: `tools/check.mjs:114` (`fail("coin packs are bought without isConsumable:true…")`)
Brief 013's fix (buy non-consumable, grant, then consume) cannot pass the check as written. Replace the rule with one that asserts grant-before-consume. See E1.

### F10 [LOW] First-run rough edges on the web build  (Confirmed in Chromium, screenshots taken)
- A first run that scores 0 ends on a pulsing **"TIED YOUR BEST!"** (`www/index.html:2363`: gap is 0 − 0). A new player who taps at random scores 0 most of the time.
- The "Day 1 streak" toast sits on top of the big score on that first game-over screen (`:138`).
- On the first load of each day the home screen shows the old streak and XP ("STREAK 0", "0 / 90 XP") while the toast says "Day 1 streak, +40 XP": `UI.init()` draws home at `:3114`, `Progress.checkDaily()` runs at `:3118` and doesn't redraw.
- Phone held sideways on the web (640×360): the logo is cut off and the missions run off the bottom; PLAY is still reachable.
Fix: treat "no best yet" as its own headline; redraw home after `checkDaily()`.

### F11 [LOW] Email card says "You're on the crew list!" whatever the server answers  (Likely: endpoint not reachable from here)
File: `www/index.html:3051-3054` (`mode:"no-cors"`; any reply, including a 404, counts as success and sets `S.crew.done` for good)
If the ETS site's form is renamed, moved or rejects the post, every signup is lost silently and the player is told it worked. Fix: post to an endpoint that answers with CORS so the game can read the status, or check the form end to end after any ETS site change.

### F12 [LOW] Low-end phone performance risks  (Likely: read, not measured; timing belongs to a perf brief)
- `backdrop-filter:blur(2px)` on every screen (`www/index.html:47`) over a canvas that redraws every frame in the menu and on game over (`:1692-1702`, `:1712-1715`): the phone re-blurs the full screen each frame.
- FX defaults to HI (device pixel ratio up to 2, 80 stars) with no automatic drop to LO when frames are slow (`:1431`, `:1448`).
- Music builds about 20-30 audio nodes a second through a compressor on a 25 ms timer (`:924`, `:983-999`).
- Small per-frame allocations: `:1720` (known #7), `tr()` and font strings in `drawHUD` (`:2025-2037`).
Fix: drop the blur and auto-select LO after a slow first second. Timing work needs Eugene's OK as a perf brief.

### F13 [LOW] The real floor is WebView/Chrome 87, and the "old WebView" test can't see it  (Likely)
File: `www/index.html:27`, `:34`, `:43`, `:152` (CSS `inset`, Chrome 87+), 42 uses of `?.` and 5 of `??` (Chrome 80+)
`tools/test-save.mjs` proves the game boots without `structuredClone`, but it runs in Node, which accepts all modern syntax. A WebView older than 80 gets a blank page; 80-86 gets broken layout. Phones with a full disk often stop updating WebView. Decide the floor and write it down, or replace `inset` with `top/right/bottom/left`.

### F14 [LOW] A readable save with the wrong shape breaks boot and skips the backup  (Confirmed in Chromium; needs a hand-edited save)
File: `www/index.html:739-747` (only JSON errors reach the backup path)
`{"missions":null}` boots to errors every frame ("S.missions is not iterable") and no backup is made; `{"coins":"abc"}` keeps the text as the coin balance. Not reachable through play today. Worth a shape check when the first real migration is written (known #9).

3 more Low, not written up: iOS Safari can delete a web save after 7 days without a visit (browser policy, no code fix short of accounts); coin packs show no price before the Play sheet opens; the last save of a session isn't flushed when the page closes. Checked and clean: the "rogue asteroid" idea is not built; `Missions.progress` re-entry is safe today.

## Hunt list
- Economy loops: N3 (still open); revive and payout clean (`test-revive.mjs`); shop buys and coin revive can't go negative.
- Clock: daily XP and streak follow the device clock (XP only, accepted in v2); #1 still open; interstitial gap uses the clock (harmless).
- Odds: clean except F4. Preview and real flight share `flightStep()` and `classifyShot()`; no hidden rigging found.
- Saves and shares: F2, F3, F14, N5, #9. No share strings in this game.
- Shipped build vs tested build: the web build is the source file (no build step), so no drift; but tests run in Node with a stub DOM and fake plugins, so layout (F1), the real WebView (F7, F13) and real ads and billing are unproven by a green check.
- Service worker and caching: n/a (none; Netlify default headers).
- Asset delivery and re-render loop: n/a (no image assets); render-loop notes in F12.
- Ads and billing: E1, E2, E3, E6, F5-F9, N1-N4, #2, #3, #4, #6. AdMob event names match the pinned 7.2.0 typings. No real IDs anywhere.
- Platform: F1, F4, F7, F13; #8 (hover-only names) still open.
- Kit hygiene: Stop hook has the `stop_hook_active` escape and a 300 s timeout; deny rules present; kit sync date stale (one line, above).

## Playbook
- **Read the pinned plugin's source, not just its typings, for money and ad timing.** Where: any ETS game with ads or billing, at review time. Why: N1, N2, #6 and the #3 fix note were all settled in minutes from `npm pack` into a scratch folder; typings alone don't show order of operations. Cost: about 1.1× a review.
- **One real-browser layout test per game with ads.** Where: Orbit Rush `tools/check.sh` (needs Playwright, like MFT). Why: F1, a button under an ad on the cheapest phones, invisible to Node tests. Cost: about 1.5× on the check's run time, one-off half-day to add. Eugene decides.
