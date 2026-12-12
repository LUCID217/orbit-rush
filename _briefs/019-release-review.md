# 019: Release review of 016–018

**Status:** done (2026-12-12; report `_reports/2026-12-12-019-release-review.md`, verdict merge yes)
**Written:** 2026-12-12 by Claude (chat). Runs as a one-off cloud session under Eugene's standing yes for release reviews (10 Dec 2026). The reviewer built none of 016–018.

## Goal
One fresh review of the merged fixes before Claude opens the PR to `main`. Is `release/2026-12-12` safe to merge (live web build), and are E1–E7 of the 2026-12-12 Fable review fixed?

## Do
1. Check out `origin/release/2026-12-12` (Claude merged `fix/016-billing`, `fix/017-runs-saves` and `fix/018-ads-layout` into it). Read the three reports and the merge commits.
2. Follow the `ets-code-review` skill on the diff `origin/main...origin/release/2026-12-12`, with the whole game in view where the diff touches it. Money and saves first.
3. For each of E1–E7 and the folded items (012 #1, #2; 013 N1, N2; 30 Nov #6): fixed / partly / not, with file:line and the test that proves it. Try to break each test: does it fail when the fix is reverted?
4. Run `bash tools/check.sh` at the start and the end, with the Playwright layout test run (install Playwright outside the repo). Then drive the web build in Chromium at 360×640 and 412×915: play a run, pause → Home, two tabs, a resize mid-run.
5. Fix nothing. If merge resolution looks wrong, say exactly where.

## Done when
Report `_reports/2026-12-12-019-release-review.md` is committed on `release/2026-12-12` and pushed: verdict (merge to `main`: yes or no), worst findings, Needs Eugene as yes/no with a recommendation, check output, run time.

## Out of scope
Fixing anything, briefs, Play Console work, device testing.

## Housekeeping
Report only. Never push or merge `main`, no PR. Time box about 60 minutes; past it, commit what you have marked "time box reached", push, stop. Two strikes and stop. Don't start another session, helper agent or scheduled task. Production deploys: 0.
