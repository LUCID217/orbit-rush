# 020: Test gaps from review 019 (F1–F3), tests only

**Status:** done 2026-12-13 (cloud run, branch `fix/020-test-gaps`; report `_reports/2026-12-13-020-test-gaps.md`)

**Written:** 2026-12-13 by Claude (chat). Approval: Eugene, 13 Dec 2026, in chat ("get today's work scheduled so this operates in the background"), on the 13 Dec morning report's "READY TO RUN NEXT: OR next build brief: the three test gaps from review 019" (review 019 E2, recommendation yes, about 1.05× of a brief). Runs as a one-off scheduled cloud session.

## Goal
Make the three fixes review 019 found untested fail loudly if anyone undoes them. **No change to `www/`.** Tests and `tools/check.mjs` only.

## Do
1. Base: branch `fix/020-test-gaps` from `origin/main` (`8cfad75`, PR #3 merged). This brief is already committed on it.
2. **F1 (money).** `tools/test-billing.mjs` case 2 (app died under the Play sheet; boot reconcile pays the pack): when the fake `consumePurchase` runs from `Billing.reconcile`, assert that the stored save (`CONFIG.SAVE_KEY` in the fake localStorage) already holds the coins and the token, the same way case 1 does for `buyCoinPack`. Then add a `check.mjs` rule: inside `Billing`, every `consumePurchase(` call is preceded in the same function by `await this.saved()` (fail with the line number). Keep the rule simple (text scan); if it can't be made reliable in about 15 minutes, drop the rule, keep the test, and say so.
3. **F2.** `tools/test-revive.mjs`: one case: reach a new best, background the page (hidden), come back, resume, die at once without scoring. Expect the game-over headline to be NEW BEST and the crew-list offer (`wasBest`) to fire.
4. **F3.** `tools/check.mjs` rule: `.screen` in `www/index.html` must not use `justify-content:center` (fail with the line number).
5. **Prove each one** (scratch copy outside the repo, never committed): revert the guarded line in `www/index.html` (F1: delete `await this.saved();` at about `:3112` in `Billing.reconcile`; F2: change `prevBest=Game.bestBeforeBank??S.best` at about `:2498` to `prevBest=S.best`; F3: put `justify-content:center` back on `.screen` at about `:47`) and show that the new test or rule fails, then passes on the real code. Paste the before/after lines in the report.
6. Update the `CLAUDE.md` milestone line (019 E2 done in 020) and `NOTES.md`.

## Done when
`bash tools/check.sh` passes on the branch (run the Playwright layout test too; install Playwright outside the repo as review 019 did, and never add it to `package.json`), and each of the three mutations in step 5 makes the check fail.

## Out of scope
Any change under `www/` (including review 019 F6's `Billing.busy` idea and F4's two-tab race: leave them in Still open). Ad or product IDs, `ADS_TESTING_MODE`, `CONFIG` values, Android, Play Console, Netlify. Kit sync.

## Read first
`CLAUDE.md`, `CODING_STANDARDS.md`, `_reports/2026-12-12-019-release-review.md` (F1–F3 and the E-items table), `tools/test-billing.mjs`, `tools/test-revive.mjs`, `tools/check.mjs`, `tools/check.sh`, then `Billing` and `UI.gameOver` in `www/index.html` (read only).

## Housekeeping
Branch `fix/020-test-gaps`. No other Claude Code session may be open on this repo's working copy. Commit by name, then push this branch (never `main`, no merge). Because nothing under `www/` changes, no separate release review is needed: open a PR from `fix/020-test-gaps` to `main` titled "020: tests for review 019 F1–F3 (no game code change)", with the check output and the three mutation results in the body, and stop. If anything under `www/` did change, push the branch but don't open the PR, and say why in the report. Time box: about 60 minutes; past it, stop, commit what works, push and report. Two strikes and stop. Don't start another session, helper agent or scheduled task, and don't write new briefs. Report `_reports/2026-12-13-020-test-gaps.md` (Done, Blocked, Needs Eugene as yes/no with a recommendation, Playbook, files changed with any outside the Do list flagged, run time, production deploys: 0). Mark this brief done.
