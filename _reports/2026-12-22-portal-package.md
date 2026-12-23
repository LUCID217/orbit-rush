STATUS: done, not uploaded (Eugene uploads)

## What the player gets
The current Orbit Rush (planets + shooters) ready to upload to itch.io and CrazyGames (Basic Launch). One zip serves both.

## What changed
- PR #7 (`after-release/portals-2026-12`) merged into main c8c3f49 with a merge commit. Conflicts: `CLAUDE.md` (kept main, added one portal sentence) and `tools/check.sh` (kept main's tests, added the portal test at the end). `www/` has no differing line against main.
- PR #7's builder was made before the art existed. It stopped on the new game (an SVG namespace address) and packed 3 files only. Now it packs every picture in `www/assets`.
- Portal copy only: Add to Home Screen tags dropped; the email invite's site and link blanked; shared text has no link; the daily clock reads the date from `icons/favicon-32.png`, because the manifest is not in the zip and without a date the gift, streak and Daily Orbit never open.
- `tools/test-portal.mjs` plays the package at 390x844 inside another site's frame: 5 landings, lose, play again, Looks, every picture. It fails on a buy or ad button, a missing file, a request to another site or a console error.

## Check
`bash tools/check.sh` passed in full on 2026-12-22 (one run, exit 0, browser tests and the portal test included).

Earlier runs the same day stopped twice, both in tests of the unchanged game:
1. `test-look`: frame work p95 8.10 ms against the 8 ms limit, once; 5.60 ms on the next run. The machine was shared.
2. `test-looks`: "after a reload: no second notice, no second refund". Cause: the test, not the game. It opened the game from `file://`, where headless Chromium sometimes returns empty or stale storage after a reload (a blank page: 11 of 80 reloads; over http 0 of 80). The test's setup then put the old save back and the game refunded it again. Over http the game kept the save and the single refund in all 54 reloads, also when reloaded in the same instant as OK. Why Chromium does this was not found.
Fix, tests only: `tools/serve-www.mjs` serves `www/` over http to `test-looks` and `test-tabs`.

## Not in the package
No CrazyGames SDK and no ads. Basic Launch does not need the SDK and allows no ads.

## Not checked
The real portals: whether their servers send a date (daily features) and keep progress after a reload. Real phones.

## Playbook
A portal test should run the package from a sub-folder inside another site's frame, not from file://. That is what finds missing files and a dead daily clock.
Tests that save and reload should load the game over http, never `file://`.
