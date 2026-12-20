# Release review 2: release/or-2026-12-20 (PR #10)
Scope: `git diff 4cea6b4..3391648` (follow-ups, Looks one-system, web progress, celebrations, Looks unify, game over + Daily Orbit + share, balance) · Branch: `release/or-2026-12-20` @ `3391648`
Check: **passed** (full `tools/check.sh` in this worktree, 2 m 22 s, 23 groups, Playwright parts ran; 2 expected warnings: test AdMob IDs, `ADS_TESTING_MODE`) · Production deploys this run: 0
Verdict: **MERGE YES.** Nothing Critical or High. No existing player loses an item, a coin or a level, and a rollback to `main` keeps everything bought. The worst thing found is small: on a desktop keyboard, closing the Daily sheet and pressing Space twice uses up the day's one counted try with a score of 0 (E1). The casual PERFECT rate did not really fall from 76% to 51%. The simulator miscounts SUPER landings since the combo rule changed (E2).

## Needs Eugene
E1 [MEDIUM · one-way per day · small · Confirmed] Keyboard players can waste their Daily try. After Esc closes the Daily sheet, focus goes back to the Daily chip. The first Space reopens the sheet with PLAY DAILY focused, and the second Space starts the counted try. A player who meant "Space = play" gets a counted 0.
   Fix: when the Daily sheet opens, focus Close or the sheet itself, not PLAY DAILY; or let Space on the home screen always mean PLAY unless a sheet is open. Check: a Playwright step in `test-gameover-daily` that does open → Esc → Space → Space and expects `S.daily.day === -1`. Recommend: yes, fold it into the next Orbit Rush build. Not a merge blocker. Detail: F1.
E2 [MEDIUM · tools only · Confirmed] `tools/sim-players.mjs` decides PERFECT by "did the combo go up". Since SUPER landings hold the combo, they count as plain landings, so the PERFECT % in `2026-12-20-balance-applied.md` reads about 25 points too low. The LEGENDARY, coin and XP numbers are not affected.
   Fix: classify a landing by the `Game.runPerfects` delta (one line). Check: the sim's own PERFECT % equals runPerfects/shots. Recommend: yes, in the next tools touch. Detail: F2.
E3 [yes/no] Economy: coins now have few uses early on. For the first ~10 levels the level usually arrives before the coins do (tier 1 opens at Lvl 3, and buying it early costs 450). After that, buying early is a real choice (tier 30 = 3,750, about 19 min of casual play). Nobody loses anything. Recommend: ship as is and watch the coin balance after launch. Don't add another coin sink now (in line with "no more currencies or shops").

## Done
Nothing changed (report only). The only commit is this report.

## Blocked
- Deploy preview not reachable from this box (the agent proxy refused `deploy-preview-10--ets-orbit-rush.netlify.app`). All browser checks ran on the same commit's `www/`, served locally over http.

## Still open (known before)
- Casual LEGENDARY still 52% vs the <10% target (balance-applied E1, Eugene's call). This number is valid: it counts combo, which the sim reads correctly.
- App/file builds use the device clock for gift, streak and Daily. Moving the clock forward opens tomorrow early. Moving it back then locks until the recorded day (web-progress report, "Checks and limits"). No money is involved on the web.
- `DAILY_SHARE_URL` unset, so the app's share has no link (gameover-daily E1).
- Real-device checks (S24, iOS Safari), GPU frame rate, tier sounds and ghost readability on a phone (celebrations, gameover-daily E3).
- Play blockers unchanged: test AdMob IDs, placeholder product IDs, the device test list.
- The milestone paragraph in CLAUDE.md is still long (review 1 E2).

## Integrator's question: casual PERFECT 51% vs 76%
It's a sim/build measurement mismatch. The level change and the real PERFECT rate have nothing to do with it. Both figures are at player level 1, where the level knobs already did nothing, so removing level difficulty can't explain the drop. `sim-players.mjs:132` marks a landing PERFECT only when `G.combo` rose (or it was already at ×8 with `perfectRow>0`). After the SUPER rule (`index.html:2845`, `if(!inSuper) this.combo=…`), every SUPER landing still counts as a PERFECT in the game (`perfectRow++`, `runPerfects++`, ×2 score), but the combo stays put, so the sim calls it a plain hit. I reran the sim on 3391648 (400 runs each) with the classifier switched to the `runPerfects` delta: **Casual 76.4%, Beginner 72.4%**, the same as the original report (76 / 72). The unchanged sim on the same build gives Casual 51.1%. Players land PERFECT as often as before. Only the combo ladder got stingier, which was the intent.

## Findings

### F1 [MEDIUM] Space-Space after closing the Daily sheet spends the day's counted try (Confirmed)
File: `www/index.html` `openSheet` (≈5283: `const first=sh.querySelector("button:not(.hidden)"); first.focus()`), with the Daily sheet's first button `btn-d-play`; `closeSheet` returns focus to `sheetFrom` (`btn-daily`).
Trigger (Playwright, 1366x768, fresh save): click Daily → Esc (sheet closed, focus `btn-daily`) → Space (sheet reopens, focus `btn-d-play`) → Space → `Game.state` = `playing`, `Game.daily.counted` = true, `S.daily.day` = 20807. A run you weren't ready for uses up the day's one counted try (by design, the try is used the moment it starts).
Fix: focus the sheet's Close (or the sheet container) for `sh-daily`, so PLAY DAILY needs a deliberate move. Phones are unaffected (no keyboard).
Retro: an extra sequence in `tools/test-gameover-daily.mjs`. Standard: an irreversible action never gets default focus.

### F2 [MEDIUM] The balance simulator under-reports PERFECT % since SUPER holds the combo (Confirmed)
File: `tools/sim-players.mjs:132` `shot.out = G.combo > combo0 || (combo0 === CONFIG.COMBO_MAX && G.perfectRow > 0) ? "perfect" : "hit";`
Trigger: any SUPER landing below ×8. See the answer above for the numbers.
Fix: `const rp0 = G.runPerfects; … shot.out = G.runPerfects > rp0 ? "perfect" : "hit";` The LEGENDARY counter (line ~169) keys off combo reaching `COMBO_MAX` and stays correct.
Retro: when a scoring rule changes, the sim reads the game's own counters, not inferred ones (playbook note below).

### F3 [LOW] A tab that loses the lock mid-run and is then closed drops that run's unbanked coins (Likely)
File: `www/index.html:1703-1707` `block()` pauses the run but doesn't bank it; `6479` pagehide banks only `if(Session.active())`.
Trigger: a run in tab A → PLAY HERE in tab B → close tab A. XP already saved per landing; the run's coins (paid at bank) are never written. This is the price of "a blocked tab never writes", and only someone who deliberately took the game over in another tab hits it. If A takes back over instead, the run banks normally (`takeOver` → syncSave, then `bankRun` pays onto the loaded save).
Fix (optional): none needed for launch.

### F4 [LOW] Day-1 streak toast sits over the ORBIT RUSH crest on first open (Confirmed, screenshot at 412x915)
Cosmetic, gone after a few seconds.

## What was verified
- **Saves:** read `loadSave` (1544-1583), `cleanDaily`, `writeSave`/`keepProgress`/`Session`, and main's `loadSave` and `checkDaily`.
  - Main saves: no `looks`/`gift`/`daily`/`lastDn`. They load as the classic look with peak ≥ 4 or their level (50 if reborn). The gift is open. `lastDn` comes from main's `Y-M-D` lastDay (same format as main writes). `daily` is the default. `owned`/`equip`/coins/level are untouched.
  - PR #10-era keys are cleaned field by field.
  - No schema change. `owned[]` only grows (`tierKeep` on wear, push on buy), so main's shop still wears and keeps everything after a rollback. Main ignores `looks`/`gift`/`daily` and keeps them via its `Object.assign`.
  - Storage-denied: `Session.on()` catches the throwing getter, and every write is in try/catch. The game plays without saving.
  - Covered by green `test-save` (incl. rollback vs main), `test-tabs`, `test-web-progress`, `test-guards`.
- **Economy:** no live player loses anything.
  - Main's model was "XP opens a tier, coins buy it". Now an XP-opened tier is free (`tierOpen` keeps `unlockCost(i)<=lifetimeXP` as an OR), and every buy-early price is the same or lower than main's for tiers ≥ 4: tier 10 is 2,015 → 1,800, tier 30 is 8,880 → 3,750.
  - Tier 1–3's higher early price (90 → 450 at tier 1) only applies before Lvl 3–5, and every main save starts at peak ≥ 4.
  - The painted-look price rise (45 → 150 per level) only touches PR #10-era looks, which aren't live.
  - Rebirth: peak is never lowered, rebirth saves get peak ≥ 50, so all tiers to ~60 stay open.
  - Coin sinks: buy-early (painted and tiers) and coin revives. Sim numbers (balance-applied): casual 195 coins/min, L30 at ~220 min, all painted looks early = 111,750 coins (~9.5 h casual).
- **Fairness:**
  - One counted Daily try, written at start (`2743`).
  - Practice pays 0 coins, 0 XP, no missions (`payout` 3012, capture 2872, startRun 2749). No continues on a daily (coin revive 3061; ad path per `test-daily`).
  - Daily day from `RewardClock` (HTTP Date on the web). `?daily=` past day = practice, future/bad = today (`fromLink`).
  - Share text uses `peakCombo` and `runPerfects`.
  - The SUPER rule is consistent: ladder, `peakCombo`, breakdown "Best combo" and the share tier all use real PERFECTs. "Perfects n/m" counts SUPER landings as PERFECT in all three places. `perfectRow` (missions) also counts SUPER landings; that's consistent with "a SUPER landing is a PERFECT".
- **UX (local Chromium, 412x915 DPR 2.6 touch, 360x740, 1366x768):**
  - Home: Gift, Daily, mission chip, PLAY, then Looks/Missions/Settings. The web Shop button is hidden. The app Shop (4 packs, Remove Ads, Restore) is covered by `test-layout`.
  - Looks: 5 tabs, no sideways scroll, Esc closes. Daily chip ≥ 44 px tall at every size, and the sheet text is right.
  - Run → game over: ghost marker on, breakdown rows, Share present. Space replays.
  - **Zero console errors/warnings, no failed or 4xx requests** at all three sizes.
  - All 5 languages switch (`?lang=` en/es/pt-BR/id/fil).
- **Perf (read + tests):**
  - `Cele` lettering is pre-baked into a bounded cache (`CELE_CACHE_MAX` 24). `test-celebrate` asserts 0 gradients and 0 canvases per frame through every tier, SUPER, NEW BEST and LEGENDARY, and 0 first-use bakes.
  - `ghostRelease()` runs once in `die()` (≈1.4 ms worst case per the report), not per frame.
  - The idle cap and `test-look` frame checks passed in this run.
  - Ads/billing untouched in this diff. `WEB_ADS_ENABLED: false`, and `test-ads`/`test-web-ads`/`test-billing` are green.
- **Not verified:** the deploy preview itself (host blocked here), real phones, GPU fps, the Android app build, how the tier sounds sound, and the breakdown pace on a phone.

## Hunt list
- Economy loops: clean (gift/streak clock guard from review 1 F1 is fixed: `dayOpen` needs a later day and a clock not moved back; practice pays 0).
- Clock: web clean (host Date). App: still open (see above).
- Odds/fairness: clean (one ring stream `DayRng` for dailies; ghost re-flies through the scoring code and changes nothing).
- Saves and shares: F3 (Low). Rollback clean. Share text is plain text, nothing is imported from it.
- Shipped vs tested build: no build step. `www/` is what ships, and the tests load it.
- Service worker/caching: n/a (none).
- Re-render loop: Looks re-renders on tab/wear only. Celebrations are cached.
- Ads and billing: untouched, web ads off.
- Platform: 360/412/1366 clean, keyboard F1, Esc works.
- Kit hygiene: not re-checked (unchanged since review 1).

## Playbook
- A balance simulator should count outcomes from the game's own counters (`runPerfects`, `peakCombo`), never infer them from a side effect like "combo went up". A scoring rule change silently breaks the inference.
- A once-a-day action (daily try, gift) never gets the default focus in its sheet, and the test covers close-then-Space.
