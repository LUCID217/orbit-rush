# Orbit Rush: agent brief

You are working on **Orbit Rush**, Eugene's one-tap hypercasual orbit game (ETS / Deadweight Developments). The whole game is `www/index.html`: plain HTML/CSS/JS, no build step. It's wrapped for Android with Capacitor 7. `README.md` is the reference for setup, release steps and languages.

## Current milestone
Pre-release. The web build is live on Netlify (every push to `main` deploys it). Aim: first ad-revenue launch on Google Play, starting with LATAM and Southeast Asia. Still on Google's test AdMob IDs and placeholder in-app product IDs. Brief 002 (revenue fixes) done 2026-11-28 on branch `agent-kit` (not pushed): interstitial events, consumable coin packs, restore, completed-purchase-only grants with boot reconcile, ad retry. Needs the device test list in `NOTES.md` before any Play upload. Brief 003 (revive payout) done 2026-11-28 on `agent-kit` (not pushed): a revived run pays coins/XP once, counts once, 2× XP once per run; `tools/test-revive.mjs` runs from `check.sh`. Brief 004 (kit sync to `_playbook`, 2026-11-29) done: Stop hook escape, new coding standards, playbook-sync rule. Brief 005 (saves, items 8–9) done 2026-11-29: no `structuredClone`, unreadable saves backed up, `tools/test-save.mjs`. Brief 006 (scoring, items 11–12) done 2026-11-29: fixed-step `flightStep()`, exact traffic light on moving rings, `tools/test-shot.mjs`. Brief 007 (item 13) done 2026-11-29: tuning numbers moved into `CONFIG`, values unchanged; check fails on new ones. Brief 008 (ads: items 16, 19, 20) done 2026-11-29: 6 interstitials/session cap, back button on game over, ads gated on consent; `tools/test-ads.mjs`. Brief 009 (items 17–18) done 2026-11-29: shop glyphs, pause label and near-miss float through `tr()`, cached gradients; `tools/test-render.mjs`. Briefs 005–010 fixed review items 8–9 and 11–20; brief 011 (fresh review) passed them; merged to `main` (live) 2026-11-29 at `5265946`. Brief 012 (review 011 fixes: consent re-allow, form never mid-run, off-screen bounds in `CONFIG`) done 2026-11-29. Fable review 2026-12-12 → briefs 016 (billing: grant before consume, acknowledge Remove Ads), 017 (runs and saves: two tabs, leaving a run banks it, resume counts as opening, resize pauses), 018 (ads and layout: nothing under the banner, banner off in play, first-minute grace, live ad buttons, privacy button only where required; `tools/test-layout.mjs` needs Playwright, skipped without it) done 2026-12-12; 019 release review: merge yes; all on `release/2026-12-12` (PR to `main`). Brief 020 (review 019 E2: F1–F3 tests, no `www/` change) done 2026-12-13 on `fix/020-test-gaps` (PR to `main`): reconcile save-before-consume test and `check.mjs` rule, NEW BEST after a banked run, no `justify-content:center` on `.screen`. Brief 021 (web ads: AdSense H5 Games Ads in the browser build, test mode, placeholder publisher ID; app keeps AdMob) done 2026-12-13 on `feat/021-web-ads` (pushed, no PR). Review 022: merge no (F1 interstitial over an unused ad continue). Brief 023 done 2026-12-14 on `feat/021-web-ads` (pushed, no PR): F1 and F3 fixed, web ads shipped **off** (`WEB_ADS_ENABLED: false`, tested: no Google script, no ad calls); "Switching web ads on" list in `NOTES.md`. Next: quick re-review, then Claude opens the PR to `main` (one merge for the day). After that: device test list in `NOTES.md` (incl. 016/018 lines), then items 10, 21, 22 (device and Play Console work). Add to Home Screen (manifest, icons, head tags, no service worker) done 2026-12-16 on `release/2026-12-18-install` (PR to `main`, merge Fri 18 Dec). Premium look (navy space, neon rings, crystal orb, glass/gold UI, landing bursts, streak fire; `Look` layer with baked sprites, ETSAO-style tiers, idle cap; `tools/test-look.mjs`) done 2026-12-18 on `look/premium-2026-12` (draft PR to `main`; report 026). Pass 2 (gold bezel rings with gem studs, baked marble, crest, gold SVG icons, shimmer; 3/4 camera default, `?view=top` flat, `CONFIG.VIEW_*`) done 2026-12-18 same branch (report 027). LOOKS picker (15 painted orbs, 9 painted worlds, save `looks`) + luxe juice (`LUX_*`) done 2026-12-18 same branch (report 028). Kit synced to playbook: 2026-11-29 (incl. `.gitattributes`). Keep this line up to date at the end of every run.

## Read first, every session
1. `GLOSSARY.md`: the shared language. Use these exact terms.
2. `CODING_STANDARDS.md`: how code must be written.
3. `docs/adr/`: decisions already made and why. Don't reopen them.
4. `NOTES.md`: what the last run did and what's outstanding.
5. The task: the brief you were given in `_briefs/` (lowest-numbered open brief if none was named).

## Rules for every run
1. **Never push to `main`: it deploys to the public site.** Work on a branch; ask Eugene before any `git push`.
2. A task is done only when `bash tools/check.sh` passes (the Stop hook in `.claude/settings.json` enforces it).
3. If something fails twice, stop. Commit what works, write the blocker in `NOTES.md`, end the run.
4. Never touch keystores, `keystore.properties`, real ad IDs or `scripts/set-ad-ids.js`; the app ID `com.etsholdings.orbitrush` is one-way once uploaded (ADR 0004).
5. Every player-facing word goes through `tr()` with a key in every `STR` language block.
6. Build only what the task asks for. Ideas go in `NOTES.md` under "Ideas".
7. At the end of every run, write a report in `_reports/` (done, blocked, needs Eugene, playbook), mark the brief done and update `NOTES.md`.
8. Every action works with touch, mouse and keyboard. No hover-only information.
9. **Playbook sync.** If the run found a better way of working (a new check, standard, hook fix or workflow change that other games would also benefit from), list it in the report under "Playbook". Don't edit `_playbook/` from here: it's outside this folder. Claude as manager carries it into `_playbook/` and briefs a kit sync for the other games.

## Staying sharp
- One task per session. Read only what the task needs: the file is long, so use the section banners and `grep` to go straight to the right object (`CONFIG`, `STR`, `Game`, `Juice`, `UI`, `Ads`, `Billing`, `Crew`...).
- Hand over through files, not memory.
- Medium effort by default; high effort only for debugging, performance and checking work.
- A different, fresh agent reviews the work using `REVIEW.md`. Don't review your own work.

## Tone
Clean arcade feel. Fair, never rigged: retention comes from pacing rewards and difficulty, not from manipulating the player (ADR 0006).
