# 006: Scoring (review items 11–12)

**Status:** done (2026-11-29; report `_reports/2026-11-29-006-scoring.md`)

**Goal:** fix items 11–12 of `_reports/2026-11-28-001-fresh-review.md`. Eugene chose "predict arrival" on 29 Nov 2026.
- The traffic light is exact on moving rings: green always means a perfect, as `CONFIG` and ADR 0006 promise.
- `capture()` scores through `classifyShot()`; the perfect threshold lives in one place.

**Done when:** a node test releases thousands of shots (static and moving rings, random and exact colour-change moments, jittery frame rates) and every outcome matches the light; it fails on the old code. `check.mjs` fails if the threshold is copied. `bash tools/check.sh` passes.

**Out of scope:** any `CONFIG` value that changes difficulty (moving the miss slack `10` into `CONFIG` unchanged is fine). Never push.
