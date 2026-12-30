#!/usr/bin/env bash
# Orbit Rush check: the one command that must pass before any commit.
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v node >/dev/null 2>&1; then
  echo "Node not found: install Node LTS from nodejs.org (default options), then open a new terminal." >&2
  exit 1
fi
node tools/check.mjs
# Brief 003: a revived run pays coins/XP once, counts once, 2× XP once per run.
node tools/test-revive.mjs
# Brief 005: the game boots without structuredClone; an unreadable save is backed up, never lost.
node tools/test-save.mjs
# Brief 006: the traffic light matches every shot (moving rings, any frame rate).
node tools/test-shot.mjs
# Brief 008: ads wait for consent, interstitials capped per session, back = Home on game over.
node tools/test-ads.mjs
# Brief 009 (+ premium look 2026-12-18): no per-frame gradient or canvas allocation.
node tools/test-render.mjs
# Brief 016: coin packs granted before consumed; unacknowledged Remove Ads acknowledged at boot.
node tools/test-billing.mjs
# Brief 017: coming back to the game counts as opening it (daily streak, silent purchase check).
node tools/test-resume.mjs
# Brief 018: banner off in play, first-minute grace, live ad buttons, privacy button (in test-ads.mjs above);
# small-phone layout in real Chromium (skipped with a message when Playwright isn't installed).
node tools/test-layout.mjs
# Brief 021: web ads (H5 Games Ads): consent first, same cap/grace/cadence, reward only on adViewed, no ads in the app.
node tools/test-web-ads.mjs
# Premium look (2026-12-18): pooled effects (no new objects after warm-up), frame work under budget
# at 390x844 DPR 3 and an idle-capped menu in real Chromium (that part skipped without Playwright).
node tools/test-look.mjs
# LOOKS picker (2026-12-18): painted orbs and worlds switch, decode before swapping, and the save remembers them
# (catalog files always; the browser part is skipped without Playwright).
node tools/test-looks.mjs
# SUPER (ADR 0008): starts only at the trigger combos, lasts MIN..MAX, can't fail, ×score, cooldown, save untouched.
node tools/test-super.mjs
# Celebrations (2026-12-20): reward hierarchy, celebration queue never drops SUPER / NEW BEST, bounded sprite cache, all languages, 0 alloc.
node tools/test-celebrate.mjs
# Balance 2026-12-20: level-free difficulty, SUPER holds the combo (tiers = real PERFECTs), XP ×5/point, one early-buy price.
node tools/test-balance.mjs
node tools/test-audit.mjs   # audit fixes 2026-12-20: milestones, camera keeps the target on screen, gameplay PRNG, game-over words, Space, Classic tile
node tools/test-hero.mjs
# Release review 2026-12-20 follow-up: daily gift/streak clock guard, two tabs (one plays, merge not overwrite),
# boot order, hero fallback (node); two real tabs, Escape, pinch-zoom on menus only (Chromium, skipped without Playwright).
node tools/test-guards.mjs
node tools/test-tabs.mjs
node tools/test-performance.mjs

# PR 10: session ownership, restricted storage, hosted daily clock.
node tools/test-web-progress.mjs

# Game over + Daily Orbit (2026-12-20): one day = one ring sequence everywhere, host date picks the day,
# one counted try, practice pays nothing, share text, ?daily= links, ghost never changes a score (node);
# chip at 360/412/1366, ghost, breakdown skip, replay by tap/Enter/Space, share copy, PNG card (Chromium, skipped without Playwright).
node tools/test-daily.mjs
node tools/test-gameover-daily.mjs

# Planets + shooters (2026-12-21): save v1 → v2 retires the shape orbs with a one-time refund (a-d, reload, two tabs,
# restored copy, notice once, free-orb flag); planet and shooter picked separately. Replay: same seed + taps = same
# landings, scores and SUPER triggers as main 46d4348, with or without painted looks.
node tools/test-planets.mjs
node tools/test-replay.mjs

# Momentum, RUSH and opening timing, plus classic control and Daily isolation.
node tools/test-rush.mjs
# ADR 0011: the old address hands its save to the studio site's copy; nothing is lost, doubled or asked twice.
node tools/test-moved.mjs
# Portal package (itch.io / CrazyGames Basic Launch): the upload zip builds, ads off, relative paths, no outside calls.
node tools/test-portal.mjs
# iPhone sound (2026-12-23): Safari's "interrupted" state resumes; every other state as before.
node tools/test-iphone-sound.mjs
# Worlds in their own light (ADR 0010): light layer only in a run, sky redrawn in steps, big words fit the screen.
node tools/test-light.mjs
# The first seconds of a run (2026-12-28): the opening is drawing only, nothing is baked mid-run, game over fits in every language.
node tools/test-opening.mjs
