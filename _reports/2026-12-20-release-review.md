# Release review: release/or-2026-12-20 (PR #10)
Scope: release branch vs `main` (PR #9 rendered slice incl. PR #8 premium look, or/fixes, or/menu, or/visual)   Branch: `release/or-2026-12-20` @ `4cea6b4`
Check: **passed** (full `tools/check.sh`, 1 m 13 s, Playwright parts ran)   Production deploys this run: 0
Verdict: **MERGE YES.** No Critical or High. The worst thing found is that the daily gift can be claimed again and again by moving the phone clock back and forth. On the web build it only gives coins and looks, with no real money involved. It must be fixed before coin packs are sold on Play (E1). Nothing blocks the merge.

## Needs Eugene
E1 [MEDIUM now, HIGH once coin packs sell · two-way · big (economy) · Confirmed] Daily gift clock loop: moving the clock forward a day and back again lets a player claim the gift every time. 10 claims in a row paid 2,300 coins and 3 looks.
   Fix: store the claim time as well as the day; refuse a claim when the clock is earlier than the last claim; only a later calendar day counts. Check: a test that toggles `Date` ±1 day and expects one claim. Detail: F1. Recommend: approve, fold it into the next Orbit Rush build brief (not a separate session).
E2 [LOW · docs] The manager's union merges left 3 versions of the CLAUDE.md "Current milestone" paragraph and 2 "## Last run" headings in NOTES.md. Recommend: the manager collapses them into one line or heading each while doing the post-merge notes. Detail: F3.

## Done
Nothing changed in the code (report only). The only commit is this report.

## Blocked
Nothing.

## Still open (known before this review)
- Rings can still almost touch (spawn `TARGET_DIST_MIN` 170 vs drawn footprint 168). The visual footprint fixed the overlap, but placement is unchanged by design. This is Eugene's call on "planets too close" (NOTES 2026-12-20, `_reports/or-visual-standard.md`).
- Device checks of the rendered slice, the tilt, the run corridor and perf on the S24 and on iOS Safari are still outstanding (`_reports/rendered-orbit-slice.md`, `preview-performance.md`).
- Play release blockers are unchanged: test AdMob IDs, placeholder product IDs, the device test list (NOTES).
- `test-look` frame-time and idle-cap checks are load-sensitive on the shared box (NOTES 2026-12-19).

## What was verified
- **Check:** the full `check.sh` passed first time (load 3–8). `test-look` was rerun twice more and passed 3/3, with frame-work p95 at 7.8, 5.3 and 7.1 ms against an 8 ms limit. That is a headless software renderer at about 17 fps, so it proves no regression in drawing cost per frame but nothing about device fps. `main` has no `test-look`, so there was no main baseline to compare against.
- **Saves:** read `loadSave` (`www/index.html:1316-1345`). A save from `main` (no `looks` or `gift`) loads as the Classic look plus a fresh gift calendar, with peak ≥ 4 or its level. I proved this in Chromium with a main-shaped save: best, coins, level and the shop skin were all kept, and the hero shows the shop skin's gem. Rolling back to `main` keeps the new keys, because main's `Object.assign` merge keeps unknown fields. Save key unchanged. No live player has a `looks` id, because `main` never had LOOKS.
- **Money/ads/billing:** the diff touches no `Ads`, `Billing`, AdMob or IAP code, only `STR` text. `WEB_ADS_ENABLED: false` (`www/index.html:671`). `test-ads`, `test-web-ads` and `test-billing` are green.
- **tr():** checked all 5 languages (en, es, pt-BR, id, fil) against every `tr()`/`data-i18n` key plus `look_skin_*`/`look_world_*` for every catalog id. None missing.
- **Input/merge seams:** there is one game Space handler (`www/index.html:2217-2225`). It honours `keyOwnsSpace`, ignores key repeat and drops focus on play. The sheet Escape/Tab handler (`4323`) only acts while a sheet is open. `classicOrbPic` (Looks tile) and `heroOrbURL` (home hero) agree for the default and the shop skins. Both are covered in `test-audit`.
- **Local Chromium (same commit, `www/` served over http) at 412x915, 360x740 and 1366x768:** I opened home, Settings, Looks and Gift, played an auto run to game over, and the game reached `over` each time. No page errors, no console errors, no 4xx or failed requests. PLAY is on screen at every size, and the landscape lobby is laid out correctly.
- **Preview** `deploy-preview-10--ets-orbit-rush.netlify.app` (cloud browser at 500x915, its minimum width): I checked home, Settings, Looks (22 orbs, 18 worlds), a keyboard run, the first-run game-over words ("Too early · tap when the ring glows green") and Space to play again. Rendered rings and orb drew and the hero art loaded. I could not read the console or response codes there; that came from the local run of the same files instead. Netlify's preview toolbar covers the Looks Back button until it is dismissed. That toolbar is only on previews, so it is not a game bug.
- **Not verified:** real devices (S24, iOS), the Android app build, frame rates on a GPU, and first-use hitch timing.

## Findings

### F1 [MEDIUM → HIGH before Play coin packs] Daily gift claimable on every clock change (Confirmed)
File: `www/index.html:1769` `giftReady(){ return S.gift.day!==this.dayKey(); }` and `1772-1782` `claimGift()`.
Trigger: claim today, set the clock to tomorrow and claim, set it back to today and claim again, and so on. `day` is only compared for "not equal". I reproduced it in Chromium by mocking `Date`: 10 claims gave 120,180,150,260,340,200,600,120,180,150 = 2,300 coins and 3 looks granted. Coins buy any look (`LOOK_COIN_PER_LEVEL`) and the coin packs in the app. The daily streak XP (`checkDaily`, `2085`) has the same pattern, but that is already on `main` and only gives XP.
Fix: save `gift.t` (ms of the last claim). Only allow a claim when `Date.now() >= gift.t` and the local day is later than the claimed day. Do the same for `checkDaily` when convenient.
Retro: a clock test in `tools/test-looks.mjs` (forward, back, forward → exactly 2 claims). Playbook hunt list "Clock" item: the same guard MFT has.

### F2 [LOW] Home hero shows a broken picture for a look id no longer in the catalog (Confirmed)
File: `www/index.html:4448` `if(S.looks.skin) return Look.artURL("skin",S.looks.skin);`
Trigger: a save with `looks.skin` set to a dropped id (e.g. `rose_pearl`). The game falls back correctly (`setArt` draws the default), but the hero `<img>` requests `assets/catalog/skins/rose_pearl.webp`, gets a 404 and shows nothing. No live save can have this today. It becomes possible the first time a catalog orb is removed after release.
Fix: `if(S.looks.skin&&lookSkin(S.looks.skin)) …`, otherwise fall through to the shop skin or the Classic orb.
Retro: extend the existing "unknown id draws the default" save test to also assert the hero `src`.

### F3 [LOW] Duplicated notes from union merges (Confirmed)
`CLAUDE.md:6-8`: three near-identical "Current milestone" paragraphs. Each ends with a different branch line (audit fixes, home lobby, visual standard). `NOTES.md:11` and `NOTES.md:13`: two "## Last run" headings. The code has no conflict markers. GLOSSARY has no duplicated rows.
Fix: merge them into one milestone line that names release/or-2026-12-20 / PR #10, and one "Last run".
Retro: playbook rule: union merges of `CLAUDE.md`/`NOTES.md` get a one-line `uniq` check before commit.

### F4 [LOW] First boot: home strip says Streak 0 / 0 XP while the toast says "Day 1 streak — +40 XP!" (Confirmed, pre-existing order)
File: `www/index.html:5615-5616`: `UI.refreshHome()` runs before `Progress.checkDaily()`. It corrects itself on the next home visit. The new lobby makes the stat more visible.
Fix: call `UI.refreshHome()` after `checkDaily()` at boot.

### F5 [LOW] Escape doesn't leave Looks, Gift or Shop on a desktop keyboard
Only Android back does (`5596`). Back is reachable with Tab, so this is not blocking.
Fix: route Escape through the same branch as the back button when no sheet is open and the state is not playing.
Also noted, Low: `test-layout.mjs` covers home/settings/over at 320x568, 360x640, 412x915 and 768x1024. It does not cover the Looks or Gift screens, or 1366x768. I checked those by hand above.

## Hunt list
- Economy loops: F1. Revive and 2× XP unchanged (`test-revive` green).
- Clock: F1. Streak XP is the pre-existing variant.
- Odds: clean. Gameplay is on a separate seeded PRNG (`GRng`) and the same seed gives the same rings across FX modes (`test-audit`). The traffic light still matches every shot (`test-shot`).
- Saves and shares: clean. Old saves, unknown ids and rollback to `main` were all checked. F2 is cosmetic.
- Shipped build vs tested build: there is no build step. Netlify publishes `www/`, which is the same files I tested over http.
- Service worker and caching: n/a (no SW, ADR'd).
- Asset delivery and re-render: clean. Hero/rail/orb failure resets the pending load and procedural rings remain (`loadHero`, `3110`). No per-frame gradients or canvases after warm-up (`test-render`). The tint cache is capped (`HERO_TINT_CACHE`).
- Ads and billing: untouched; web ads OFF.
- Platform: no `structuredClone`; the sizes checked are listed above. Touch, mouse and keyboard all work (F5 is minor).
- Kit hygiene: the CLAUDE.md "Kit synced to playbook: 2026-11-29" line is older than the playbook changelog entries of December. That is one kit-sync item for later.

## Playbook
- Every daily reward is guarded against the clock moving back (store the last claim time, not only the day). Add it to the hunt list "Clock" item as a standard test.
- After a union merge of `CLAUDE.md`/`NOTES.md`, run a duplicate-paragraph check before committing.
