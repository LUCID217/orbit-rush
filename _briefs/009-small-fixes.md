# 009: Small fixes (review items 17–18)

**Status:** done (2026-11-29; report `_reports/2026-11-29-009-small-fixes.md`)

**Goal:** fix items 17–18 of `_reports/2026-11-28-001-fresh-review.md`.
- No player-facing English outside `STR`: shop skin cells, the pause button's label, the "Npx!" float. (Item and rank names stay English by design: `CODING_STANDARDS.md`, brief 004.)
- No per-frame gradient allocation in `Game.render` / `Juice.drawScreen`.

**Done when:** a render test counts gradients over hundreds of frames and fails on the old code; `bash tools/check.sh` passes.

**Out of scope:** visual changes beyond the shop glyphs. Never push.
