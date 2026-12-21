STATUS: package built and tested; full check not green (see Blocker); not uploaded

## What the player gets
The current Orbit Rush (planets + shooters) ready to upload to itch.io and CrazyGames (Basic Launch). One zip serves both.

## What changed
- PR #7 (`after-release/portals-2026-12`) merged into main c8c3f49 with a merge commit. Conflicts: `CLAUDE.md` (kept main, added one portal sentence) and `tools/check.sh` (kept main's tests, added the portal test at the end). `www/` has no differing line against main.
- PR #7's builder was made before the art existed. It stopped on the new game (an SVG namespace address) and packed 3 files only. Now it packs every picture in `www/assets`.
- Portal copy only: Add to Home Screen tags dropped; the email invite's site and link blanked; shared text has no link; the daily clock reads the date from `icons/favicon-32.png`, because the manifest is not in the zip and without a date the gift, streak and Daily Orbit never open.
- `tools/test-portal.mjs` plays the package at 390x844 inside another site's frame: 5 landings, lose, play again, Looks, every picture. It fails on a buy or ad button, a missing file, a request to another site or a console error.

## Blocker: the full check is not green
`tools/check.sh` was run twice and stopped both times in tests of the unchanged game (`www/` and those tests are identical to main c8c3f49):
1. `test-look`: frame work p95 8.10 ms against the 8 ms limit; 5.60 ms on the second run.
2. `test-looks`: "after a reload: no second notice, no second refund". It failed 2 of 4 runs, with the refund notice open again after closing it and reloading. The cause is not known (test timing or a real save race in the live game). It needs an old save with shape orbs, so a new portal player can't meet it. Not touched here: saves are out of scope.
Every test after that point was then run on its own and passed, the portal test included.

## Not in the package
No CrazyGames SDK and no ads. Basic Launch does not need the SDK and allows no ads.

## Not checked
The real portals: whether their servers send a date (daily features) and keep progress after a reload. Real phones.

## Playbook
A portal test should run the package from a sub-folder inside another site's frame, not from file://. That is what finds missing files and a dead daily clock.
