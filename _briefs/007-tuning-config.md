# 007: Tuning numbers into CONFIG (review item 13)

**Status:** done (2026-11-29; report `_reports/2026-11-29-007-tuning-config.md`)

**Goal:** fix item 13 of `_reports/2026-11-28-001-fresh-review.md` (ADR 0002). A pure move: every number listed in item 13 becomes a `CONFIG` key with the same value.

**Done when:** old and new code produce identical missions, ring speeds and spawn positions over a wide range of inputs; `check.mjs` fails on tuning numbers in the difficulty, spawn, mission and daily-streak code; `bash tools/check.sh` passes.

**Out of scope:** changing any value. Never push.
