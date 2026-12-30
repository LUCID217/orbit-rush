# 0011: The game lives in the studio site, and brings saves with it

**Date:** 2026-12-30 · **Status:** Accepted (Eugene: "have all of this under the Ebon Tide Studios umbrella and just be one merge") · **Replaces:** ADR 0007

**Decision:** Players get the game at `https://ebontidestudios.com/play/orbit-rush/`, a copy of `www/` in ets-site made by ets-site's
`tools/add-build.sh orbit-rush`. A merge here publishes nothing. This repo's Netlify site keeps the old address, `ets-orbit-rush.netlify.app`, and serves
only `moved/`: it opens the new address at once with the stored save in the fragment, which browsers never send to a server.

The game can't look at the old address by itself (another site's storage is closed to it), so a new player's Home shows "Played before? Bring your
progress" for the first `OLD_HOME_RUNS` runs: it goes to the old address and straight back. A browser with no runs takes the old save as it is; one with
runs keeps the save with more lifetime XP and adds the other's coins, best and looks. `orbitRush.moved` remembers which save came, so it counts once.

**Consequences:** storage is shared with the site and the other games, so every key starts with `orbitRush.` and nothing clears storage as a whole. Paths in
`www/` are relative. The old address must stay up for as long as anyone may still hold a save there.
