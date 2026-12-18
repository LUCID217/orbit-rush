# 032: catalog worlds and orbs wired in (2026-12-19)

Branch `look/premium-2026-12`. Look only: no gameplay, ads, billing or wording changes beyond the new world names.

## Done
- LOOKS picker (Home → Looks) now shows the approved catalog: Classic + 21 orbs (`assets/catalog/skins`, catalog order, best first) and Classic + 17 painted worlds (`assets/catalog/worlds`). The 24 code worlds and the 3 orbs not in the catalog (comet_ice, opal_shimmer, rose_pearl) left the picker; a save pointing at one draws Classic.
- A world is the backdrop behind play and brings its catalog ring colours (outer/middle/inner) and trail colour. `LOOK_WORLDS` in code mirrors `worlds.json`; `tools/test-looks.mjs` fails if they drift.
- New players start on `violet_magenta_gold` (catalog default, always open, `LOOK_LVL_WORLD[0] = 0`) with the Classic orb. Saves from before LOOKS keep Classic, as before.
- Unlocks unchanged: same level ladder (`LOOK_LVL_*`, cut to 21 and 17), coins (level × 45), daily gift, nothing taken away.
- Save: `looks` key unchanged in shape; only the default world id for new saves changed. No format change.
- Performance: only the chosen world/orb is fetched (decode before swap, as before). Picker thumbnails (`assets/catalog/thumbs`, 128 px orbs, 144x256 worlds, 243 KB total; `tools/build-catalog-thumbs.py`) load only when the picker opens (was ~550 KB of full orb pictures). First load for a new player: +58 KB (the default world).
- Tests: `tools/test-looks.mjs` updated (catalog match, colours, files + thumbs on disk, size cap, default world, first load fetches only the chosen world, picker loads thumbs only). `bash tools/check.sh` green with Playwright.
- Phone test 390x844 DPR 3, touch + mouse moves: home, picker, pick world + orb, locked tile info, back, play taps; no page errors.

## Needs Eugene
- None blocking. Look at the preview: default world on first load, picker on Home → Looks.

## Ideas
- `www/assets/skins` and `www/assets/worlds` (old painted art) are no longer loaded; delete them in a tidy-up once the catalog is merged.
- A short fade when a painted world first appears at boot (it swaps in once decoded, after first paint).

## Playbook
- Mirror an art catalog JSON in code and test they match, rather than fetching JSON at boot (no extra request, no async boot step).
