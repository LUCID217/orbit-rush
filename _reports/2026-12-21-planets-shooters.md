STATUS: done

Replay determinism: unchanged. The same seed + taps give the same landings, scores, combos and SUPER triggers as main 46d4348 (golden trace, 5 scripts, with and without painted looks worn). Scripted clip takes still replay exactly.

## What a player can now do
- See a painted PLANET in the centre of every ring, under the thin landing ring and PERFECT zone (the zone now has a dark keyline so it reads over any planet).
- Fly a painted SHOOTER about a third of a planet's size (17 vs 51 world units; small rings shrink their planet to 0.9 × ring radius, so the rail and neighbouring rings stay clear).
- Pick a planet (Looks > Planets) and a shooter (Looks > Shooters) separately, from the painted orbs their level has opened, next to Worlds. Any planet with any shooter; owning or buying an orb opens it for both. Classic is the default for both.
- Players who owned old shape orbs get their coins back once, with a one-time notice naming the orbs and the amount. A worn shape orb falls back to Classic.

## Removed shapes (the full list)
Shop orb tiers 1 and up, all of them: the hand-made Halo, Cube, Gem, Comet, Star, Watcher, Dart (tiers 1-7) and the endless generated ones after them (tier 8+, named by the word lists, e.g. "Quantum Rush", "Quantum Echo", "Neon Rush", "Quantum Wave", "Retro Core"). Their draw code and previews are gone. Classic (tier 0, the rendered crystal orb) stays. Old shop worlds, trails, sounds and effects are untouched.

## Saves (schema 1 → 2)
- `CONFIG.SAVE_SCHEMA` 2, `MIGRATIONS` + `migrateSave()`. The v1 → v2 step refunds each owned shape orb at the higher of the old shop price (90 · i^1.35) and the current early-buy price, so nobody gets back less than they paid. It records `S.refund {coins, names, free, seen}` and writes the save at boot.
- Applied once per save: a reload, a second tab and a restored copy of the stepped save never pay again. A restored copy from before the update is stepped once on its own coins. A v2 save that an older build wrote shapes back into is stripped and not refunded again.
- Coins, levels, XP, best, painted looks and every other owned item are kept. Rollback: main 46d4348 loads a v2 save and keeps its `v`, coins and looks (tested).
- Real money: no shape orb was ever sold for real money (the Android Shop has only coin packs and Remove Ads), so nothing real-money was removed.

## Branch and commits
`or/planets-shooters-2026-12-21` (from main 46d4348): the replay test with its golden trace recorded first on untouched main, then the feature, then tests, shots and docs.

## Checks run
- `bash tools/check.sh` under the flock: all green, Playwright included. That is the check, 22 test files, plus the new `test-planets` and `test-replay`.
- Frame work p95 is 3.4 ms at 390x844 DPR 3 (limit 8 ms). There is no per-frame allocation after warm-up (test-look); planets use baked sprites (384 px).
- Tests changed because the feature changed what they expected:
  - test-save: v2 refund fields; shape orbs can't be worn.
  - test-looks: six tabs, planet picks, the refund notice flow.
  - test-audit: the Classic tile.
- No test was weakened.
- `test-daily` needed full git history (a shallow clone has no d37b512). I unshallowed the clone; no code change.

## Preview
https://deploy-preview-11--ets-orbit-rush.netlify.app (draft PR #11, https://github.com/LUCID217/orbit-rush/pull/11). Screenshots are in `_reports/shots/planets-shooters/`: 6 planet/shooter/world combinations, both Looks tabs and the refund notice.

## Page size
`www/index.html` 438 KB → about 446 KB. No new assets.

## Failed / not done
- Nothing failed.
- Readability was checked on 6 of the 17 worlds, not all 17. The planet sits inside the ring's own dark bowl, so the world matters less.

## Needs Eugene
- E1 (your open call): give owners of old shapes a free painted orb as well? It is built behind `REFUND_FREE_ORB` (OFF) and gives the lowest painted orb they haven't opened yet. **Recommendation: no.** The coin refund already covers what they paid and buys that orb early anyway; the extra orb is a second reward for the same thing.
- E2: Classic as the default planet for new players (they have no painted orb until level 2, so the first rings show the crystal orb big and small)? **Recommendation: yes for now.** The alternative is a free starter planet, which would be an unlock rule change.
- E3: refund price = the higher of the old and current price. Yesterday's release recorded a level-opened shape you wore as owned, so a few players get coins for a shape they wore free. **Recommendation: yes** (the amounts are small and it never short-changes anyone).
- E4: your phone check on the preview: planet size and shooter size (`PLANET_R` 51, `SHOOTER_R` 17). **Yes/no on the sizes.**

## Playbook
- A golden replay trace (seed + scripted taps → landings, scores, SUPER) recorded on main before a visual change. It proves "look only" changes never move gameplay, and it protects scripted clip takes. Worth adding to every ETS game that films from seeds.
- Save steps that need tables defined later in the file must run after them. At boot, `let S=loadSave()` ran before `const` look tables existed, so loading would have thrown and reset the save. The fix is `migrationsReady` + `migrateSave(S)` after the tables. Any one-file game that loads its save early should test a migration through a real boot, not only through `loadSave()`.

## Follow-up 21 Dec
STATUS: done (all green, pushed to the same branch; draft PR #11 preview updates, not merged)
- A new player's first ring has a painted planet. The first painted orb (Obsidian Gold) is now open from the start (`LOOK_LVL_SKIN[0]` 2 → 0). It is the default planet (`PLANET_DEFAULT`) for new saves and for any save that never chose a planet. The default shooter stays Classic, so the two contrast. Every other orb keeps its unlock level and order.
- E1 is off and E3 is unchanged, as you said.
- Readability on all 17 worlds: `/home/claude/reports/shots/or-planets/worlds-17.jpg` (also in `_reports/shots/planets-shooters/`). Each world has a dark planet (Obsidian Gold) and a light planet (Pearl Moonlight). No world needed a fix: on every one, the planet and the PERFECT zone (dark outline plus white tick marks) read clearly. The weakest is the light planet on Violet Rose Gold and Magenta Gold, where the zone's rim colour is close to the planet, but the outline and ticks still carry it.
- Tests:
  - test-looks: a new player gets a painted planet, the first load fetches the world and the planet, 20 orbs locked instead of 21, and the locked-orb example is now Lava Magma at level 3.
  - test-looks: the reload step now waits until the reloaded tab has taken the game back. It timed out once on the busy machine.
  - test-planets: new cases for the default planet.
  - Replay is still identical to main.
- Full `tools/check.sh` under the flock: EXIT 0, frame time p95 3.2 ms (limit 8 ms).
- New tool: `tools/shots-planets-worlds.mjs` (the 17-world sheet).
- The follow-up ran about 40 minutes, mostly queued behind the other helpers' heavy runs on the shared lock.
