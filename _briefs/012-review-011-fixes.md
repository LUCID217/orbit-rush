# 012: Fixes from the 011 review

**Status:** done (2026-11-29; report `_reports/2026-11-29-012-review-011-fixes.md`)

**Goal:** fix "Needs Eugene" 1–3 of `_reports/2026-11-29-011-fresh-review-005-010.md`, with the checks it proposed. Eugene approved on 29 Nov 2026.
1. Consent withdrawn then given again in one session: banner back and both ads reload, no restart.
2. The consent form never opens during a run: retry only the info request; show the form on the home or game-over screen.
3. Off-screen flight bounds into `CONFIG` (pure move); a test that they stay outside every ring; the tuning-number scan covers the flight code.
Also (review's Playbook note): `check.sh` says "Node not found" clearly.

**Done when:** `test-ads.mjs` covers 1–2 and `test-shot.mjs` 3, all failing on the code before this brief; `bash tools/check.sh` passes.

**Out of scope:** any value change. Never push.
