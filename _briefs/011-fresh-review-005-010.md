# 011: Fresh review of briefs 005–010

**Status:** done (2026-11-29; report `_reports/2026-11-29-011-fresh-review-005-010.md`)

**Goal:** review the work of briefs 005–010 (commits `5b08e0a`..`13595fe` on `agent-kit`) using `REVIEW.md`. You did not write this code: your job is to find problems, not to approve. For each brief, check that the fix does what the brief and the matching item of `_reports/2026-11-28-001-fresh-review.md` asked, that its test really fails on the old code, and that it broke nothing nearby.
- 005 saves: boot without `structuredClone`, backup of unreadable saves, save format unchanged.
- 006 scoring: traffic light exact on moving rings, `flightStep()`, one perfect threshold.
- 007 tuning: values unchanged after the move into `CONFIG`.
- 008 ads: 6 interstitials per session, back on game over, consent gating vs the pinned 7.2.0 `.d.ts`.
- 009 small fixes: no English outside `STR`, cached gradients.
- 010 docs: rank follows level, GLOSSARY and README match the code.

**Read:** `CLAUDE.md`, `GLOSSARY.md`, `CODING_STANDARDS.md`, `docs/adr/`, `README.md`, briefs 005–010 and their reports, then `git diff 5b08e0a~1..13595fe`.

**Done when:** a report is in `_reports/` in the format of `_reports/README.md`, covering `REVIEW.md` sections 1–4 for each brief, with a merge-danger rating per brief; `bash tools/check.sh` passes. Fix only what you rate two-way and small. Everything else goes under "Needs Eugene", each with a proposed automated check or rule.

**Out of scope:** new features, retuning, real ad/billing IDs, keystores, `SAVE_KEY` or save format, anything pushed. Never push.
