# 005: Saves (review items 8–9)

**Status:** done (2026-11-29; report `_reports/2026-11-29-005-saves.md`)

**Goal:** fix items 8–9 of `_reports/2026-11-28-001-fresh-review.md`. Eugene approved on 29 Nov 2026.
- The game boots on WebViews without `structuredClone` (older than 98). Save format unchanged.
- An unreadable save is copied to a backup key before it is reset, so the next `save()` can't destroy the player's progress (including Remove Ads). A later corruption never overwrites the first backup.

**Done when:** a node test boots the game with no `structuredClone`, with a valid old save and with a corrupt save, and fails on the old code; `tools/check.mjs` fails on `structuredClone`; `bash tools/check.sh` passes.

**Out of scope:** `SAVE_KEY` or the save format (one-way door); restoring from the backup. Never push.
