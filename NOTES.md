# NOTES: Orbit Rush

The living state of the project. Each run updates it.


## A tap is never held back by the 60 pacing (2027-01-01)
- On a 120 Hz phone that misses a few refreshes, the governor holds a run to a steady 60 (`ETSAO_PACE_MS`, since `868d43f`, 20 Dec). It also made a tap wait for the next paced frame: middle wait 8.7 ms, most under 16 (was 4.2 and 8). `Look.capped` now draws the next refresh after a tap. Drawing only: no save, rule, score or timing change. Test in `tools/test-performance.mjs`.
- Not a fault: a save with a best under 9 gets the opening lesson, which turns the orb at 27 to 46% speed while it is green (`GUIDE_SPEED`, since 22 Dec). Every new preview address starts with an empty save, so it always plays that way there.
- Not run: the browser tests (no Chromium in that session) and a real phone.


## Moved into the studio site (2026-12-30, ADR 0011)
- The game goes live from ets-site (`play/orbit-rush`), with every other game, once a week. `moved/` is all this repo still publishes: the old address, which forwards with the save.
- Not run here: the eight browser tests (no Chromium in that session). `tools/test-moved.mjs` runs without one.


## The first three seconds (2026-12-28, same branch, report `_reports/2026-12-28-opening.md`)
- New players start with Sunstone, Pearl Moonlight and Deep Blue Amber (`PLANET_DEFAULT`, `SHOOTER_DEFAULT`, `WORLD_DEFAULT`), all level 0 in the `LOOK_LVL_*` lists beside the old starters. Saves are untouched: to see it, use a private tab.
- `Opening` (`OPEN_*`): rings light in turn, the orb swoops in. Drawing only; `tools/test-opening.mjs` proves the same run with and without it.
- Anything a run's first frame needs must be baked and stamped in `Look.warm()` / `Look.prime()`; the test fails on a picture or gradient made between PLAY and the first RUSH.
- A governor resolution step keeps the lettering it has (`Cele.warm(true)`).

## Worlds in their own light (2026-12-28, `look/bright-twilight`, for one PR to `main`)
- Every painted world and shop world plays in its own full colours: the near-black run layer and colour drain are gone (ADR 0010, `Lamps` in `www/index.html`, tuning in `CONFIG.LAMP_*`). Rings, orb, landings and RUSH / SUPER light the clouds and planets. Menus, game over, pause and the share card show the same bright world.
- The sky (`canvas#board`: world, zone, zone planet) is redrawn in steps, not every frame; the light is `canvas#lamps`, 180 px wide, added by the compositor. Compare two builds with `node tools/bench-frame.mjs OLD_WWW www` (this machine, not a phone).
- Fixed: the smaller sun in Crimson Nebula was a flat olive disc (own commit `e96f8dd`); UNSTOPPABLE! and other wide words ran off the screen at the top of their bounce (`CELE_FIT_PEAK`).
- RUSH's first frame still jumps about 10 points in brightness: the live game does the same (the SUPER flash), so it was left.
- Fixed: Deep Sea and Frozen Snowflake planets and shooters showed the drips painted under their ball (a tail in play); only the ball is drawn now (`ball` in `LOOK_SKINS`).
- Deep Space (shop world) is still dark on purpose. No save, score, odds, price or ads change. `?dusk` is gone; `?perf=1` shows the frame rate on any build.
- Not done: phone test; new store screenshots in `_portals/itch/` (they show the old dark look).

## Title lettering 2026-12-27 (`or/lettering-2026-12-27`, from `b3df47e`)
- The gold shield title is now the approved prism lettering: `www/assets/logo/stacked.webp` (800 px, 84 KB) on the start screen and the share card, `line.webp` (one line, 30 KB) on screens under 700 px tall. The words stay in the h1. Panel headings (Paused, Looks, Gift, Shop) keep the gold type. No save, score or rule change.
- In-play lettering (Eugene, 27 Dec): the yellow AUTO-LOCK pill is now the clips' slanted blue-to-pink plate, on two lines; RUSH ×2, SUPER ×n, FLIP, COMBO ×n and the — 25 — marks are prism glass, and PERFECT and "clipped it!" use the same letters in their old colours. `Prism` in `www/index.html` draws each text once (boot, resize, language) and stamps it; the letters are `www/assets/logo/type.woff2` (10.5 KB, Latin only, SIL Open Font Licence). Same words, places and moments.
- Not done: the itch.io cover (`_portals/itch/orbit-rush-itch-cover.png`) still shows the old shield. `tools/check.sh` passed in full on `67ed0f8`.

## Release 2026-12-23 (`release/or-2026-12-23`)
Earned RUSH, guided opening, zones and Cruise (PR #12) + iPhone sound fix (PR #13) + portal package (PR #7 line), on `main` c8c3f49. The `?classic=1` / `?lesson=1` switches answer only in tests and on deploy previews. No save change. Simulated players (same timing, 60 runs each) earn about 1.75-1.85x the coins per minute of the old rules (casual 276 -> 487), because locked hits pay double: looks open sooner; left as is, `COINS_PER_SCORE` / `XP_PER_POINT` are the knobs.

## Playtest · 22 December 2026

The momentum preview replaces random homing with earned RUSH and adds a guided opening. Compare ordinary Play with `?classic=1`. See [playtest notes](_reports/2026-12-22-rush-preview.md) and [ADR 0009](docs/adr/0009-momentum-preview.md). Production remains on the released rules.
## 2026-12-23: iPhone sound (branch or/iphone-sound-2026-12-23)
- `Audio2.ensure()` also resumes Safari's "interrupted" state (a call, the lock screen). No other browser reports it; `tools/test-iphone-sound.mjs`. No save, score or look change. `tools/check.sh` passes.

## State (2026-11-27)
- Web build live on Netlify from `main`. Android wrapper (Capacitor 7) set up; not yet on Play.
- Five languages: en, es, pt-BR, id, fil. Store listing text in `fastlane/metadata/android/`.
- Release blockers (from README): real AdMob IDs, real in-app product IDs, launcher icon, privacy policy, Play Console forms.
- Agent kit added: `GLOSSARY.md`, `CODING_STANDARDS.md`, `REVIEW.md`, `docs/adr/`, `_briefs/`, `_reports/`, `tools/check.sh`, `.claude/settings.json`.

## Last run (2026-12-22, portal package, or/portal-2026-12-22, report _reports/2026-12-22-portal-package.md)
PR #7 (portal packaging) merged into the live planets + shooters game; `www/` unchanged. The PR #7 builder packed only 3 files and stopped on the new game; it now packs all of `www/assets`, removes links out, and points the daily clock at a file that is in the zip. No CrazyGames SDK and no ads (Basic Launch). To confirm on the real portals: the Daily button opens (needs a date from the portal's server) and progress is kept after a reload.
Check blocker solved (tests only): `test-looks` "after a reload: no second notice, no second refund" failed now and then because headless Chromium can lose a `file://` page's storage on a reload (a blank page does it too; never seen over http). The game's refund is paid once. `test-looks` and `test-tabs` now use `tools/serve-www.mjs` (http); any test that saves and reloads must too.

## Earlier run (2026-12-20, integration on release/or-2026-12-20, PR #10)
Merged or/celebrate, or/looks-unify and or/gameover-daily (sections below). Seams: CLAUDE.md milestone and NOTES only (index.html auto-merged). Share text and breakdown read the tier from celebrate's `STR.words` (×2 PERFECT … ×8 LEGENDARY); `tools/test-daily.mjs` now expects "×2 PERFECT". Web home: rewards row = gift · Daily · missions chips; nav = Looks · Missions · Settings (Shop app-only); Looks NEW dot sits on the nav button, the Daily chip in the row above. Shots `_reports/shots/or-integrated-2026-12-20.jpg`.

### Review 3 fixes (2026-12-20, _reports/2026-12-20-review3-fixes.md)
E1 ETSAO: canvas layers never above device pixels (720p phone 720x1600, not 1080x2400; S24 unchanged), FX: LO caps the ratio at 1.5, `LOOK_TIERS` ladder steps resolution (0.85, 0.7) after decorations, raw-rAF governor, 120 Hz paces to 60 when it can't hold 120. E2 after a Daily the primary is BACK TO HOME, PRACTICE secondary. E3 host-date check retries with backoff. E4 a run resets pinch-zoom. No save change.

### Review 2 fixes (2026-12-20, _reports/2026-12-20-release-review-2.md)
F1 the Daily sheet opens with Close focused and a key-repeat on PLAY DAILY is swallowed; F2 the sim counts PERFECT by `Game.runPerfects`; F4 home-screen toasts sit over the hero, not the crest. Tests in `tools/test-gameover-daily.mjs`.

### Balance applied (2026-12-20, Eugene 15:27, report _reports/2026-12-20-balance-applied.md)
Merged or/balance-sim (tools only). Level-free difficulty (`*_LEVEL` knobs 0), SUPER landings hold the combo (tiers/peak/breakdown/share = real PERFECTs), `XP_PER_POINT` 5, one early-buy price level × `LOOK_COIN_PER_LEVEL` 150 for painted looks and tiers (`coinPrice`). No save change. `tools/test-balance.mjs`. LEGENDARY (Eugene 16:18): ×8 only after `LEGENDARY_STREAK` 10 real PERFECTs in a row (`Game.tierRun`/`tierRank`/`peakTier`, one rule for words, breakdown, share); casual reaches it in 12–14% of runs (11 → 9.1%, 12 → 5.7%).

### Celebrations (2026-12-20, or/celebrate, report _reports/2026-12-20-celebrations.md)
Baked bevel lettering for every praise word (`Cele`), ×2 PERFECT … ×8 LEGENDARY hierarchy with rising stingers, LEGENDARY payoff, celebration queue so SUPER / NEW BEST / combo words no longer overwrite each other. Presentation only, no save change. Outstanding: hear the tier sounds on a phone; full check.sh at integration.

### One unlock system (2026-12-20, or/looks-unify, report _reports/2026-12-20-looks-unify.md)
Looks has five tabs (Orbs, Worlds, Trails, Sounds, Effects); every look is Owned or Locked at a level (bar) with Buy early. One rule: painted looks at their `LOOK_LVL`, tiers at `tierLevel(i)` (derived from the old lifetime-XP threshold, never later); a save past the old XP threshold keeps the tier. No save change: owned[] only grows when a level-opened tier is worn or bought (so main still wears it after a rollback). The Shop is real money only (coin packs, Remove Ads, Restore) and app-only: on the web the Shop button is gone (nav = Looks, Missions, Settings). NEW dot moved to Looks. test-tabs can fail under heavy box load (two runs green on a quieter box, base green too).

### Game over + Daily Orbit (2026-12-20, or/gameover-daily, report _reports/2026-12-20-gameover-daily.md)
Ghost release marker after a miss (`Game.ghostRelease()`, presentation only). Breakdown reveals row by row: a tap skips it, the next tap / Space / Enter replays. Daily Orbit: "Daily" chip + sheet, same rings per UTC day (`Daily`, `DayRng`, `DAILY_*`), the day from `RewardClock`, one counted try, practice pays nothing, no continues in a daily. Share text/PNG card + `?daily=YYYYMMDD` links. Additive save key `daily`. Tests: `tools/test-daily.mjs`, `tools/test-gameover-daily.mjs`. Open: E1 `DAILY_SHARE_URL` for the app.

## Looks is the one picker (2026-12-20, or/looks-one, report _reports/2026-12-20-looks-one.md)
Orbs and worlds (painted catalog + the older shop skins/backgrounds) are seen, bought and worn only in Looks, grouped Owned / Buy with coins / Locked; the Shop keeps Colours, Sound, FX and Coins. One orb and one world worn: `Looks.worn(kind)` / `Looks.wear(kind,key)` ("p:<id>" painted, "s:<i>" shop). No schema change: one additive flag `looks.ownTrail` (a shop colour beats a painted world's trail once picked; a painted world picked later brings its trail back). Rollback to main tested in `tools/test-save.mjs` (10).
## Follow-up run (2026-12-20, release review F1/F2/F4/F5 + tabs + gestures, branch or/followup, report _reports/2026-12-20-followup-fixes.md)
Daily gift and streak XP use a clock guard (save `gift.dn/t`, `lastDn/lastT`, additive); one tab plays at a time (`Session`, key `orbitRush.tab`, PLAY HERE) and a racing write keeps progress that only goes up (`keepProgress`); Escape leaves Looks/gift/shop/game over; boot counts the streak before the home strip; hero falls back for dropped look ids; pinch-zoom allowed on menus, off in runs (`body.inrun`); old `www/assets/skins` + `www/assets/worlds` deleted (36 files, 0.97 MB). Tests: `tools/test-guards.mjs`, `tools/test-tabs.mjs` (in `check.sh`).

## Earlier run (2026-12-20, audit fixes on or/fixes)
Six audit defects fixed, see `_reports/2026-12-20-audit-fixes.md` and `tools/test-audit.mjs`. Not changed (Eugene's calls): ring spawn distance, level affecting difficulty, odds, ads, billing. Integrator: run the full `tools/check.sh` after merging lanes.
## Earlier run (2026-12-20, home lobby, report _reports/2026-12-20-home-lobby.md, branch or/menu)
Home recomposed as a lobby (brand, performance strip, hero showcase, rewards row, PLAY, nav: Looks/Shop/Missions/Settings);
sound/music/FX/language/privacy moved into a Settings sheet, missions into a Missions sheet. test-look frame-time checks
fail under heavy box load on base and branch alike: rerun on a quiet machine.

## Earlier run (2026-12-18, luxe worlds removed + concept-board pass, report 030)
Eugene 22:54: the 22 luxe material worlds are gone (files deleted; `SHIP_LUXE` in `tools/build-looks-art.py` can rebuild them from the catalog); the default is the classic sky again, and any removed world id falls back to it. Concept-board pass (`_art/concepts/grok-premium-2026-12-18/board.jpg`, commit 3f48a34): hero rings (`Look.heroRing`: dark glass floor, electric inner track = the catch radius, gold bulb band, hot-pink outer tube with gem and star studs; `RING_*`), classic orb = baked crystal sphere (`Look.bakeCrystal`), comet streak behind the flying orb (`LOOK_COMET_*`) with sparkle dust, gold sparks + purple crystal shards burst (`LOOK_BURST_*`, smaller flare `LOOK_FLARE_*`), deep navy-purple classic sky with violet nebulae, default trail Electric blue (`HAND_TRAILS[0]`). Side-by-side: `node tools/shots-concept.mjs` → `_reports/shots/concept-vs-game.jpg`. Hit sizes and VIEW_ZOOM unchanged (1.2 pushed target rings off-screen).

## Earlier run (2026-12-18, brighter + luxe worlds + SUPER, report 029)
Eugene 22:25 ("way too dark", wants a SUPER streak). 22 luxe worlds + 8 new orbs (23 orbs, 28 worlds; dropped the 3 darkest space worlds). New players start on black marble; saves from before LOOKS keep classic. Worlds are gamma-lifted at build time (`tools/build-looks-art.py`, ≤ ~200 KB each); warm soft spot over painted worlds, lighter ring lenses, brighter classic backdrop (`LOOK_LENS_ALPHA`, `LOOK_FOG_ALPHA`, `LOOK_VIGNETTE_ALPHA`, `LUX_WORLD_SPOT`). Painted orb 1.5× bigger (`ART_SKIN_SCALE` 3, drawing only). SUPER (ADR 0008, `SUPER_*`, `tools/test-super.mjs`): at combo 3 (50%) or 5 (80%), cooldown 25 s, 3–8 landings that home onto the ring (can't fail), score ×2, HUD counter, gold aura/ring glow, rising pitch, settle. www/assets is now ~5 MB (also goes into the Android app).

## Earlier run (2026-12-18, LOOKS picker + luxe juice, report 028)
Home → Looks: 15 painted orbs and 9 painted worlds (www/assets/, WebP, built by `tools/build-looks-art.py`), all free. Save field `looks:{skin,world}` ("" = classic shop look; old saves load with it). A world sets the backdrop, the three ring colours and the trail colour. Pictures load only when chosen (thumbnails only while the picker is open), decode before the swap, fall back to the procedural look if they fail. Luxe juice (Eugene 21:53, casino feel, no gambling items): gold glitter + warm flash on landings (richer on PERFECT), gold glitter in the trail, gold edge glow + drifting sparkle motes over painted worlds, glossy rim + gold glint sweep on the painted orb, glint on the picked tile; `LUX_*` in CONFIG, pooled, off under reduced motion (screen shake too). `tools/test-looks.mjs`, shots `tools/shots-looks.mjs`.
Odd: sunstone and tiger_eye look nearly the same; comet_ice and frozen_snowflake too; amethyst_crystal, starfield and platinum_diamond share one design. A painted world overrides the shop's Colors and Worlds while picked.

## Earlier run (2026-12-18, premium look pass 2 + 3/4 camera)
- Same branch, report `_reports/2026-12-18-027-premium-pass2.md`. Gold bezel rings with gem studs (traffic light = the bezel groove), baked dark marble (CSS panels + board floor baked into the backdrop), title crest, gold-framed PLAY, filigree marble panels, gold SVG icon sprite (no emoji icons; `icHTML()` swaps emoji markers in `STR`), gem shop previews, gold shimmer sweep. 3/4 camera is the default (render-only projection `Look.pj/onFloor/upright`, `CONFIG.VIEW_*`); `?view=top` = flat. Shots `pass2-*` (`node tools/shots-look.mjs _reports/shots pass2-`).
- Outstanding: S24 feel check of the 3/4 camera (framing numbers in `CONFIG.VIEW_*`). Ideas: real CC0/OFL display font for the title; marble veins could use a proper ridged-noise pass.

## Earlier run (2026-12-18, premium look)
- Branch `look/premium-2026-12`, report `_reports/2026-12-18-026-premium-look.md`. Look only (navy space, neon rings, crystal orb, glass/gold UI, landing bursts, streak fire); new `Look` layer in `www/index.html` (baked sprites, ETSAO-style tiers `CONFIG.LOOK_*`, idle cap). Tests: `tools/test-look.mjs`, updated `tools/test-render.mjs`; screenshots `tools/shots-look.mjs` → `_reports/shots/`.
- Outstanding: Eugene plays the preview on the S24. Ideas: decorative orbit rings on the home screen behind the title; tie the combo flames to the music beat.

## Plan (Eugene)
- Prime candidate for active users and ad revenue before end of 2026.
- User acquisition: LATAM and Southeast Asia first, baseline paid-install spend US$100/day.

## Review
- 2026-11-28, brief 001 (fresh review): full report in `_reports/2026-11-28-001-fresh-review.md`.
  - Accepted and committed (two-way, small): HUD combo outline now translated; home "REBIRTH ×/XP ×" text moved to `STR`; Android back no longer exits during the death slow-mo or from the shop (`3c158cf`). `tools/check.mjs` now checks `data-i18n` keys and warns on plugin-API mistakes (`f6702d8`).
  - Waiting on Eugene (ads/billing/economy, so big blast radius): coins and 2× XP paid again after each revive (brief 003); `structuredClone` stops old WebViews from booting; items 9–22.
- 2026-11-28, brief 002 (revenue fixes), report `_reports/2026-11-28-002-revenue-fixes.md`. Items 1–5 fixed:
  - `7748e37` interstitial event names
  - `bc93753` coin packs consumable
  - `7760131` restore via `getPurchases()`, plus a silent check at boot
  - `af4b4b7` grant only on `purchaseState "1"`, reconcile at boot, `S.iapGranted` token list, `iap_pending` message
  - `d239236` FailedToLoad listeners and retry backoff (`ADS_RETRY_*`)
  - `640a675` the check now fails on all of these
- 2026-11-28, brief 003 (revive payout), report `_reports/2026-11-28-003-revive-payout.md`. Items 6–7 fixed in `221bcb2`:
  - a game over pays only what was earned since the run's last payout (`Game.payout()`, `runCoins()`); a revived run pays the same as a no-revive run with the same final score and perfects
  - `runsPlayed` and the "play N runs" mission count in `startRun`; `S.deaths` still counts every death (interstitial cadence)
  - rewarded 2× XP is once per run (`Game.doubleXPUsed`, moved from `Ads`), doubles landing XP only (`runXPBonus` kept apart)
  - over screen after a revive: `+N XP · run total M`, `+N 🪙 · run total M (balance)` (new `STR.run_total`)
  - `tools/test-revive.mjs` (from `check.sh`) loads the game in a node vm with stubs and plays die → revive → die → revive → die; fails 8 asserts on the old code

- 2026-11-29, brief 004 (kit sync), report `_reports/2026-11-29-004-kit-sync.md`: kit brought up to `_playbook/` (Stop hook escape, new coding standards, playbook-sync rule). Docs only.

- 2026-11-29, brief 005 (saves), report `_reports/2026-11-29-005-saves.md`. Review items 8–9 fixed: `structuredClone` replaced by a JSON copy (`cloneDefault()`); an unreadable save is kept under `SAVE_BACKUP_KEY` before reset (first backup never overwritten); `tools/test-save.mjs` boots the game with no `structuredClone`; the check now fails on `structuredClone`.

- 2026-11-29, brief 006 (scoring), report `_reports/2026-11-29-006-scoring.md`. Review items 11–12 fixed: flight runs in fixed steps (`flightStep()`, `FLIGHT_STEP_S` 1/240 s), the traffic light runs the same steps ahead (`predictRelease()`), so green is a guaranteed perfect on moving rings and outcomes no longer depend on frame rate; `capture()` scores through `classifyShot()`; `tools/test-shot.mjs` (1,900 shots, 400 at the exact colour change; the old code got 251 wrong).

- 2026-11-29, brief 007 (tuning into CONFIG), report `_reports/2026-11-29-007-tuning-config.md`. Review item 13: 30 numbers moved into `CONFIG` with the same values (missions, mission slots, move-speed growth, spawn margin, daily-streak cap, rebirth-mission gate, free-save pull-back, "only N from best", crew new-best floor); old vs new outputs compared over 17,987 values, all identical. `check.mjs` now fails on tuning numbers in those functions.

- 2026-11-29, brief 008 (ads), report `_reports/2026-11-29-008-ads.md`. Review items 16, 19, 20 fixed: interstitial cap 6 per session (`ADS_INTERSTITIAL_MAX_PER_SESSION`); hardware back on the game-over screen flushes a pending interstitial like Home; ads gated on UMP `canRequestAds` (retry if the check fails, re-check after Privacy & ad options); unused `S.consentDone` removed. `tools/test-ads.mjs` with a fake AdMob plugin.

- 2026-11-29, brief 009 (small fixes), report `_reports/2026-11-29-009-small-fixes.md`. Review items 17–18 fixed: shop skin cells show a shape glyph, not the English id; pause button label and "Npx!" float through `tr()`; background and FEVER gradients cached (`tools/test-render.mjs`: 2 built in 300 frames, was 600).

- 2026-11-29, brief 010 (docs drift), report `_reports/2026-11-29-010-docs-drift.md`. Review items 14–15: rank now follows level (`rankForLevel()`, `RANK_LEVELS_EACH` 10); `Game.rings` declared; glossary (Rank, Revive, Near miss) and README (language order, invite closes) match the code; `check.mjs` fails if a glossary entry names code that doesn't exist.

- 2026-11-29, brief 011 (fresh review of 005–010), report `_reports/2026-11-29-011-fresh-review-005-010.md`. All six briefs do what they asked; check passes. Fixed: glossary-symbol check now matches script code with STR taken out (a decoy passed the old check). Needs Eugene: ads stay off after re-allowing consent in the same session; the consent form can open mid-run after an offline launch; off-screen flight bounds are outside `flightStep()`/`CONFIG` (safe today by ~8 px; 36,000 chained shots matched the light). Node isn't installed on Eugene's PC: run checks with Node LTS (or VS Code's Node via `ELECTRON_RUN_AS_NODE=1`).

- 2026-11-29, brief 012 (review 011 fixes), report `_reports/2026-11-29-012-review-011-fixes.md`: ads come back when consent is given again in the same session (`Ads.resume()`); the consent form only opens on the home or game-over screen, a failed form waits for the next one (`formPending`, `onSafeScreen()`); off-screen flight bounds in `CONFIG` (`FLIGHT_OFF_*`) with a guard that they stay outside every ring; `check.sh` says clearly when Node is missing.

- 2026-12-12, brief 018 (ads and layout, from the 2026-12-12 Fable review E2, E3, E6, brief 012 #2, 30 Nov #6), report `_reports/2026-12-12-018-ads-layout.md`, branch `fix/018-ads-layout` (not merged): screens fit above the banner on 16:9 phones (auto-margin centring, home missions and game-over card shrink and scroll inside, tighter sizes under 700 px tall); banner hidden during a run and back on game over/home (`Ads.onRunStart()`/`Ads.onMenu()`); no interstitial in the first `ADS_INTERSTITIAL_MIN_INTERVAL_S` after launch; game-over CONTINUE/2× XP follow the rewarded ad (`UI.adButtons()`); "Privacy & ad options" only when UMP says `REQUIRED`. New `tools/test-layout.mjs` (Playwright, optional: skips with a message when not installed).

- 2026-11-29, `.gitattributes` added (kit sync): LF line endings for every text file whatever the editor, CRLF only for `.bat`/`.cmd`; binaries untouched. A Windows session had saved NOTES/CLAUDE.md with CRLF, turning a 7-line edit into a 229-line diff.

- 2026-12-12, brief 017 (runs and saves), report `_reports/2026-12-12-017-runs-saves.md`, branch `fix/017-runs-saves`: E4 a second tab can't wipe the save (`S.saveCount`, `storage` listener, refused stale writes); E5 leaving a run without dying banks its best and coins once (`Game.bankRun()`/`leaveRun()`: pause → Home/Restart, hidden, `pagehide`; save written at once on hide/close); 012 #1 resume runs the daily streak and the silent purchase check; E7 a screen-size change mid-run pauses, the play width is kept (`Game.playW`) and the off-screen miss is inside `flightStep()`. New `tools/test-resume.mjs`. Needs Eugene: Restart banks (yes recommended), schema `v` kept at 1, last-run marker.

- 2026-12-13, brief 020 (review 019 E2: test gaps F1–F3), report `_reports/2026-12-13-020-test-gaps.md`, branch `fix/020-test-gaps` (`d7a869a`), no change under `www/`: `test-billing.mjs` case 2 checks the coins and token are in storage when `Billing.reconcile` consumes; `check.mjs` fails if any `consumePurchase(` in `Billing` lacks `await this.saved()` after the method's `grantPack(`; `test-revive.mjs` dies right after resuming a banked new-best run and expects NEW BEST and `newBest` for the crew-list offer; `check.mjs` fails on `justify-content:center` in any rule targeting a `.screen`. Each of the three reverted fixes now fails `check.sh`. Still open from review 019: F4 (two-tab race), F6 (`Billing.busy`).

- 2026-12-13, brief 021 (web ads, AdSense H5 Games Ads), report `_reports/2026-12-14-021-web-ads.md`, branch `feat/021-web-ads` (not merged): the browser build loads `adsbygoogle.js` (test mode `data-adbreak-test="on"`, placeholder `WEB_ADS_CLIENT`) and uses `adBreak`/`adConfig`; interstitial (`next`) through the same `onGameOver`/`flushInterstitial` gate (cadence, first-minute grace, session cap, revive first); rewarded (`reward`) for CONTINUE and 2× XP granted only in `adViewed`, buttons only while `beforeReward` has offered one; no banner on web; an ad that opens over a run pauses it; audio off in `beforeAd`, back in `afterAd`; consent = Google's consent message (`googlefc` `CONSENT_DATA_READY`), test mode goes on without one after `WEB_ADS_CONSENT_WAIT_S`, live mode doesn't; privacy button only where TCF `gdprApplies`, opens `googlefc.showRevocationMessage()`. The app (Capacitor) never loads the script; AdMob paths unchanged, `android/` untouched. New `tools/test-web-ads.mjs`.
- 2026-12-14, review 022 of brief 021, report `_reports/2026-12-14-022-review-021.md`: merge no. F1 (interstitial over an unused ad continue when `beforeReward` comes a moment late), F2 (Google's script on the live site before consent), F3 (interstitial cost the 2× XP offer), F4 (privacy toast fallback on web, left for when the consent message is live).
- 2026-12-14, brief 023 (web ads fixes, ship off), report `_reports/2026-12-14-023-web-ads-fixes.md`, branch `feat/021-web-ads`: F1 fixed (a reward request still waiting counts as "revive may be on offer"; the interstitial waits for `beforeReward` then Retry/Home, or plays as soon as the request ends with no offer); F3 fixed (an offer marked "ignored" at game over is asked for again, `WEB_ADS_IGNORED_REASKS` = once per screen); F2 answered by shipping web ads **off** (`WEB_ADS_ENABLED: false`: no Google script, no `adConfig`/`adBreak`, tested). `test-web-ads.mjs` fake now answers on a later tick (plus a 250 ms case) and marks open offers "ignored". Merging puts no web ads on the live site.

- 2026-12-16, Add to Home Screen (light), report `_reports/2026-12-16-025-add-to-home-screen.md`, branch `release/2026-12-18-install`: `www/manifest.webmanifest`, icons in `www/icons/` (from the Play Store icon), install head tags; no service worker, no game code change. Merge Friday 18 Dec.

## Switching web ads on (brief 023)
Web ads ship switched off. In this order, then set `CONFIG.WEB_ADS_ENABLED: true` on a branch:
1. AdSense has approved the site (the Netlify domain).
2. H5 Games Ads (Ad Placement API) is approved on the AdSense account.
3. Eugene has entered the real publisher ID in `CONFIG.WEB_ADS_CLIENT` (agents never do), and `www/ads.txt` holds AdSense's line.
4. The AdSense consent message (Privacy & messaging: European regulations, plus US states if offered) is live.
5. Tested on a Netlify branch preview with `WEB_ADS_ENABLED: true` and `WEB_ADS_TEST: true`: the device line under "Test on a device before upload", plus F1 timing (CONTINUE shows and no interstitial covers it on a cadence death).
6. Then `WEB_ADS_ENABLED: true` in a reviewed PR; `WEB_ADS_TEST: false` only after steps 1–2.

## Test on a device before upload (brief 002)
- (brief 017) Open the app, background it, move the date forward a day, resume: the streak toast shows (streak +1, daily XP once).
- (brief 017) Mid-run, swipe the app away, relaunch: the best score and coins from that run are kept.
- A real interstitial shows: die 3 times with 60 s or more since the last one, decline revive, and the ad appears; after it closes, the next one loads.
- Buy the same coin pack twice with a Play license tester: both go through and coins are added each time. Kill and relaunch: no extra coins.
- Buy Remove Ads, uninstall, reinstall: the banner is gone at launch with no tap and no toast. Then tap Restore: it shows "Ads removed".
- A pending or slow payment ("Slow test card, approves after a few minutes"): the pending message shows and no coins are added. After it approves, relaunch: coins are added once and the pack can be bought again.
- Airplane mode at launch, then reconnect: within about 2 minutes, CONTINUE and 2× XP work again (logcat shows `[ads] … retry in Ns`).
- (brief 008) Consent: with UMP debug geography set to EEA on a test device, decline → no banner, no CONTINUE/2× XP ad buttons; accept → ads appear. Then "Privacy & ad options" → withdraw → banner goes. Airplane mode at launch → ads appear within ~2 min of reconnecting.
- (brief 009) Shop → Skins: each cell shows its shape symbol (● ○ ■ ◆ ☄ ★ ◉ ▲) and they render on the phone's font (☄ is the one most likely to be missing).
- (brief 012) EEA debug geography, airplane mode at launch, start a run, reconnect: no consent form during the run; it opens on the game-over screen.
- (brief 008) Hardware back on the game-over screen when an interstitial is due → it shows, as with the Home button.
- (brief 006) Moving rings (after ring 8): release on green → always PERFECT; the light doesn't flicker oddly; no stutter on an old phone (the light simulates up to 3 s of flight each frame).
- (brief 016) Coin pack, app killed: a license tester buys a coin pack and swipes the app away as the Play sheet closes, relaunches, and the coins arrive exactly once. Buy the same pack again: it goes through.
- (brief 016) Remove Ads with the "Slow test card, approves after a few minutes": after it approves, relaunch: ads are gone, and 3 days later Play Console shows the order acknowledged (not refunded).
- (brief 018) On a 16:9 phone (for example 360×640 dp), home and game over: nothing under the banner (Home, "Privacy & ad options", the headline all clear of it), in English and Filipino.
- (brief 018) During a run there's no banner (also after pause → resume and after a CONTINUE); it comes back on game over and on home, and the game-over screen doesn't jump when it does.
- (brief 018) A fresh install, miss three times inside a minute: no interstitial.
- (brief 018) Game over, take 2× XP, wait a few seconds: CONTINUE works (it hides while the next ad loads, then comes back).
- (brief 018) Outside the EEA/UK, "Privacy & ad options" is gone from home; with UMP debug geography EEA it shows and opens the form.
- (brief 003) Die, take 2× XP, CONTINUE, die again: 2× XP is greyed out; the coin and XP lines read `+N · run total M` and fit on a small phone in every language.

- (brief 021, 023) Web, on a Netlify preview with `WEB_ADS_ENABLED: true`, once Eugene has entered the publisher ID and set up the AdSense consent message: open the Netlify site in a phone browser in test mode, die three times (60 s+ after opening): Google's mock interstitial shows on game over; CONTINUE / 2× XP show Google's mock rewarded ad and pay only after it ends. With an ad blocker on, the game plays normally with no ad buttons.
## Interpretations
- Brief 018: the banner also stays hidden on the pause screen (pause is part of the run); resume from pause calls `Ads.onRunStart()` anyway, which is harmless. Shop is reached from home, so the banner is up there.
- Brief 018: the CONTINUE / 2× XP buttons also update when the rewarded ad fails to load (not only loaded / dismissed / reward), since the brief's goal is that they follow the ad's real state.
- Brief 018: a banner that fails `showBanner()` is tried again on the next menu; a banner that fails to load later is still not retried (as before; see Ideas).
- Brief 018: on short screens the home missions and the game-over card shrink and scroll inside so every button stays on screen; at 320×568 with a 60 px banner about two of three missions show on home (the rest scroll). The whole screen scrolls only if even the buttons don't fit.
- Brief 010: Eugene chose "rank follows level". Spacing is mine: a new rank every 10 levels (`RANK_LEVELS_EACH`), so Meteor at 50 (rebirth) and Singularity from 90. Rebirth resets level, so rank resets with it. The milestone toast keeps its random flavour adjective ("Lunar Singularity").
- Brief 010: where glossary and code disagreed and Eugene didn't choose, the glossary was changed to match the code (Revive, Near miss).
- Brief 008: a "session" for the interstitial cap is one app launch (process start to close); backgrounding and returning doesn't reset it.
- Brief 008: if the consent check fails (offline), no ads are requested until a retry succeeds, even if consent was given in an earlier session; we can't know without the check.
- Brief 002: the "silent" boot check shows no toast for anything, including coins from a pending payment that cleared. Asked Eugene whether he wants a toast (002 report, Needs Eugene 1).
- Brief 003: a run counts when it starts, so a run abandoned from pause (Home or Restart) now counts too. Restart from pause counts as a new run.
- Brief 003: if 2× XP was taken at an earlier death of the run, it stays greyed out on later deaths of that run (once per run, as the brief says), even though the XP earned after the revive was never doubled.
- Brief 016: `save()` writes on a 0 ms timer, so `Billing.saved()` waits one timer tick after a grant before `consumePurchase` (in `buyCoinPack` and `reconcile`): the coins and token are on disk before Play forgets the purchase. Not in the brief's words; it is what "grant (saves), then consume" needs.
- Brief 016: only a completed Remove Ads purchase with `isAcknowledged === false` is acknowledged (a missing field is left alone; the 7.19.3 Android code always sets it).
- Brief 002: Remove Ads is restored from ownership (`getPurchases`) every time and never gated on the token list. Only coin packs use `S.iapGranted`.

- Brief 021: Google's consent message only loads once Eugene sets up AdSense Privacy & messaging; until then, test mode (mock ads, no real requests per Google's testing-mode page) goes on after `WEB_ADS_CONSENT_WAIT_S`, while live mode (`WEB_ADS_TEST` false) shows no web ads at all without it.
- Brief 021: an interstitial counts toward the session cap and interval when its `beforeAd` fires (the ad actually opens), not when it is asked for.
- Brief 021: a web interstitial that opens after Retry, over the new run, pauses the run (pause screen; Resume continues). The run never plays under an ad.
- Brief 021: on web 2× XP is hidden (not just greyed) while no reward is on offer, as the brief asks; the app keeps the greyed button.
- Brief 021: when no revive is on offer, the interstitial fires at game over and the H5 API then marks the open reward offer "ignored". Since brief 023 that offer is asked for again once, so 2× XP comes back after the interstitial (as in the app).
- Brief 023: a held interstitial plays as soon as the reward request ends with no offer (no fill, frequency capped, etc.) while game over is up, without waiting for Retry/Home: with no offer, nothing is contending with it (the AdMob path does the same when nothing is loaded). The brief listed "Retry or Home" as the other release; both are kept.
- Brief 023: the re-ask after "ignored" is capped (`WEB_ADS_IGNORED_REASKS`, 1 per game-over screen) so a real SDK that keeps answering "ignored" can't make a request loop. Not in the brief's words.
- Brief 021: `data-ad-frequency-hint` is built from `ADS_INTERSTITIAL_MIN_INTERVAL_S` (60s), so Google's own pacing and ours use one number.
## Known bugs
- **Blocker (2026-11-29, brief 011):** Node isn't installed on Eugene's PC, so `tools/check.sh` and the Stop hook fail on every local run (since brief 012 with a clear "Node not found: install Node LTS" message). The check itself passes when run with VS Code's Node (`ELECTRON_RUN_AS_NODE=1 Code.exe`). Fix: install Node LTS. Not worked around in `check.sh` (Eugene's call).
- See "Needs Eugene" items 10, 21, 22 (device and store work, no code) in `_reports/2026-11-28-001-fresh-review.md` (found 2026-11-28, not fixed yet). Items 1–5 were fixed by brief 002, items 6–7 by brief 003, items 8–9 by brief 005, items 11–12 by brief 006, item 13 by brief 007, items 16, 19, 20 by brief 008, items 17–18 by brief 009, items 14–15 by brief 010. Left: 10, 21, 22 (device and Play Console work).

## Ideas
- Banner load failure: the plugin destroys the banner on `onAdFailedToLoad` and nothing re-creates it (offline launch → no banner all session). A retry on the next menu would recover the impressions (brief 018 found it; not built).
- `tools/test-revive.mjs` could use the shared `tools/boot-game.mjs` too (it has its own copy of the vm setup).
- Restore from `SAVE_BACKUP_KEY`: a hidden support action (or a check at boot) that offers to repair a backed-up save. Not built; the backup only keeps the data safe for now.
- Show a toast when Restore fails (no network), rather than only logging it.
- "Rogue asteroid": after a couple of bad runs, randomly turn a miss into a hit. Not decided; must pass ADR 0006 (fair, never hidden rigging) before it's built.

- 2026-12-13 (Eugene, in chat): review 019 E3 accepted: pause → Home may leave a doomed shot without a death (same coins, no interstitial count). Revisit only if interstitials per session come in well under plan after launch.

## 2026-12-18 5x5 pass (report 031)
- Camera: `Look.camera` close-up zoom from `VIEW_RING_FRAC`, `Game.camX` pans to the current ring, `Look.swoopT` dolly on landing. Draw only; hit logic untouched.
- Looks: 24 orbs (+Classic) and 24 code worlds (+Classic). Unlocks by best level (`S.looks.peak`) or coins (level x `LOOK_COIN_PER_LEVEL`) or the daily gift. Old saves: starter peak `LOOK_STARTER_PEAK`, chosen looks kept.
- Daily gift: `S.gift {day,n}`, calendar advances per claim, never resets.
- Ideas: painted world art could return as extras later (files still in www/assets/worlds, unused); tune `LOOK_LVL_*` after seeing real level pacing.
- Headless Chromium p95 frame work 4.2 ms at 390x844 (software renderer); measure on a device.

## 2026-12-19 catalog looks (report 032)
- LOOKS = `www/assets/catalog`: 21 orbs, 17 painted worlds (ring + trail colours from `worlds.json`), mirrored in `LOOK_SKINS`/`LOOK_WORLDS`; `tools/test-looks.mjs` checks they match. Code worlds retired.
- New-player default world `violet_magenta_gold`, always open (`LOOK_LVL_WORLD[0]=0`); `Looks.lvl` returns -1 for ids not in the catalog.
- Thumbs: rerun `python3 -I tools/build-catalog-thumbs.py` after the catalog changes.
- Old `www/assets/skins` and `www/assets/worlds` are unused now (see report 032 Ideas).

## 2026-12-19 auto zoom (Eugene, S24: "way too zoomed in")
- `Look.fitZoom(vw,vh)`: closest zoom (≤ ceiling `VIEW_RING_FRAC_MAX` × short side, landscape short side = `VIEW_FIT_ASPECT` × height) that keeps the current ring, the target ring, both move ranges and `VIEW_FIT_PAD` round them inside the screen (side margin, under the HUD `VIEW_FIT_HUD_TOP`, above the level badge). Floor `VIEW_ZOOM_MIN`. Eased at `VIEW_SWOOP_RATE`, so resize/orientation and landings glide. Camera pans to the middle of both rings (`Look.fitMid`). Draw only; `?view=top` unchanged.
- Target ring fully in view at release (headless, auto-perfect run): S24 412x915 14% → 100%; 360x740 33% → 93%; 768x1024 0% → 95%; 1920x1080 0% → 100%. Current ring width on S24 68% → 41% of the screen. Remaining misses: release before the camera finished easing.
- `tools/test-look.mjs` idle-cap rule is flaky in a loaded cloud box (rAF at ~15 fps there, so a 30 fps cap has nothing to skip); fails on the commit before this change too.
- 2026-12-19: `tools/test-super.mjs` "after the cooldown it can start again" failed about 1 run in 15 (the laptop hit it on faee42f): it advanced time by exactly `SUPER_COOLDOWN_S`, and with float time sums that can land a hair short of the cooldown. The test now steps one frame past it; the game is unchanged.

## 2026-12-20 "stretched" + "planets too close" (Eugene, S24)
- Stretch: canvas backing = CSS × DPR on both axes and the frame transform is uniform; the only non-uniform draw was the baked floor/vignette overlay (fixed 20 px overscan on both axes stretched it ~4% sideways on tall phones, since the premium look). Fixed: uniform overscan. The rest is the 3/4 tilt by design: rings draw as ellipses 0.77 tall (cos 40°). New playtest override `?tilt=NN` (draw only, ≤ `VIEW_TILT_URL_MAX`); 32° gives 0.85. Tilt value unchanged pending Eugene.
- Ring closeness is placement, not drawing: rings spawn `TARGET_DIST_MIN` 170 apart, and two base rings' outer tubes reach 2 × (56 + 26 + 5) = 174, so they can touch. Headless 412x915: 16% of pairs within 3% of the screen width; 360x740: 2% overlap. Recommendation to Eugene: `TARGET_DIST_MIN` 170 → 195 (gameplay change, not made).

## Rendered ring and Classic orb, 2026-12-20
- Branch art/rendered-orbit-slice starts at 91cb751 (PR #8). The default tilt on this branch is 32°. Violet Gold uses the rendered frame and catch rail, other worlds keep their palettes. Classic uses the rendered orb. Top view retains procedural rings.
- Rebuild from the repo root with bash _art/hero/build.sh (Blender 4.3, ImageMagick 6). ORBIT_SAVE_BLEND=1 also saves editable scenes under renders/. Only the WebPs belong under www/.
- Node suite and local Canvas checks passed. Browser / device checks outstanding. Keep the closest-spawn cases in the visual QA set. See _reports/rendered-orbit-slice.md.

## Gameplay performance, 2026-12-20
- Branch art/rendered-orbit-slice. Add ?perf=1 to the PR #9 preview and play. Read the last second's FPS, worst frame gap and maximum accepted event-to-draw time. The final fraction counts releases above 25 ms. Values reset on a new run.
- Both canvas layers fit at least 1080 by 1920 in either orientation within safety limits. Low FX and timing tiers preserve this floor. Only motion on the foreground now gets camera shake and punch.
- See _reports/preview-performance.md for limits, tests and device checks. Browser frame callbacks and Canvas commands cannot certify tap-to-photon latency.
- Live follow-up on PR #9: count immediate fatal misses in the timing overlay. The full-effects browser reached 60 FPS but dropped frames, see the report.

## 2026-12-20 visual standard (or/visual)
Rendered ring on every world (tinted), hollow precision zone, ring footprint test, run corridor, 256 px orb bake, signature PERFECT/miss, FEVER vs SUPER. Report `_reports/or-visual-standard.md`. Not yet device-tested; top view keeps procedural rings (footprint applies to the rendered ring only).

## 2026-12-20 PR #10 web progress
- Only the active tab may save. Blocked tabs cannot advance the revision on pagehide or with queued writes. Denied localStorage falls back to in-memory play.
- Web daily gifts and streak XP use a same-origin HEAD response date plus monotonic elapsed time, rechecked after resume. First verification needs a connection. File and native builds retain local-day behaviour. See _reports/2026-12-20-web-progress.md.

## 2026-12-21 planets + shooters (or/planets-shooters-2026-12-21, report `_reports/2026-12-21-planets-shooters.md`)
- Every ring holds a painted PLANET (`Look.drawPlanet`, `PLANET_*`, save `looks.planet`, "" = Classic); the player's orb is the SHOOTER (`SHOOTER_R` 17, a third of `PLANET_R` 51; planet capped at 0.9 × ring radius). Looks tabs: Planets, Shooters, Worlds, Trails, Sounds, Effects (3 × 2 grid). Draw only.
- Save schema 2 (`SAVE_SCHEMA`, `MIGRATIONS`, `migrateSave`): shape orbs (shop skin tiers 1+) retired; owned ones refunded once at max(old price 90·i^1.35, current coinPrice(i)); `S.refund` {coins,names,free,seen}; notice sheet `sh-refund` once. At boot the step runs after the look tables exist (`migrationsReady`), then the save is written.
- `REFUND_FREE_ORB` (default false): also grant the lowest locked painted orb to old-shape owners.
- Replay determinism: `tools/test-replay.mjs` + `tools/replay-golden.json` (recorded on main 46d4348). Re-record only for an intended gameplay change, and say so in the report.
- Shots: `node tools/shots-planets.mjs` → `_reports/shots/planets-shooters/`.
- Ideas: the home hero could show the planet with the shooter orbiting it; a planet "Saturn" pass (near rail drawn over the planet) would need the ring art split in two layers.
- Follow-up (Eugene, 21 Dec): `LOOK_LVL_SKIN[0]` = 0, `PLANET_DEFAULT` obsidian_gold is every new save's planet (Classic shooter). 17-world readability sheet: `node tools/shots-planets-worlds.mjs`; no world needed a fix.

## 28 Dec 2026, 18:15: start-up and the last review (PR #17)
Fresh review of 450e8b2 said not yet: the load gate and one live bug. Fixed: the worn world's painting is preloaded before the script; the big lettering is drawn one word at a time after the home screen (`Cele.trickle`), so PLAY works sooner; turning the phone mid-run and back no longer leaves a black sky (live has this bug). First visit at 10 Mbps, processor slowed 4x, to the second frame of a run: 4.05, 4.07, 4.27, 3.50 s (live, same minutes: 5.9, 4.5, 7.5, 5.0). At 1.6 Mbps: 6.3 s. One of the four started before the sky was decoded (a script presses PLAY the instant it can).
Kept as it was: a save from before planets wears the default planet (test-planets.mjs).

## 28 Dec 2026, 18:40: the Looks menu opens full (Eugene: "it looks slow, it looks sloppy")
`Look.stock()` brings every Looks picture in from the home screen on, small ones first, four at a time, never decoded there, so a run doesn't feel it. Data saver: small ones only. Opening Looks after one run at 10 Mbps, processor slowed 4x: 784 to 104 ms until every picture shows; Worlds 525 to 119. Whole first visit 0.7 to 2.3 MB, after play has started.
