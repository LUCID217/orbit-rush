# Orbit Rush: design thesis

The same playbook as Stop the Spuds. The full method is in `..\_playbook\PLAYBOOK.md`; this file is how it applies to Orbit Rush.

**The thesis:** agents do the building, files do the remembering, `tools/check.sh` decides when work is done, a fresh agent reviews it, and Eugene makes only the calls that are hard to undo.

## The game
One-tap hypercasual orbit game (built at an airport). The whole game is `www/index.html`: plain HTML/CSS/JS, no build step, wrapped for Android with Capacitor 7. Code lives in GitHub `LUCID217/orbit-rush`. **`main` deploys the public Netlify site**, so agents work on a branch and Eugene merges.

## Where it fits
First ad-revenue launch, aimed for before end of 2026. Teaches: Google Play release, ads and in-app purchases, retention tuning, paid user acquisition (LATAM and Southeast Asia first, US$100/day baseline).

## How the playbook applies
- **Data, not hard-coding:** every tuning number and ad/billing ID in `CONFIG`; every player-facing word in `STR` via `tr()`, in all five languages (en, es, pt-BR, id, fil).
- **The check:** parse every script, every `CONFIG` key read exists, every `tr()` key exists in English, language gaps flagged, ad/billing bug patterns fail.
- **Fair, never rigged:** retention from spacing rewards and difficulty (Block Blast's thesis), not hidden manipulation. One function (`classifyShot()`) decides hits; assists read from it. The "rogue asteroid" idea needs an ADR and must be visible to the player.
- **One-way doors (Eugene only):** the app ID `com.etsholdings.orbitrush`, `SAVE_KEY` and save format, real ad/product IDs, keystores, anything uploaded to Play, anything pushed to `main`.
- **Money, odds and saves hide the worst bugs.** Verify plugin APIs against the pinned versions' own type definitions.
- **First run is the hook:** easy rings first, so a new player doesn't lose in the first seconds.

## Status (28 Nov 2026)
The kit, brief 001 (fresh review), 002 (ads and billing fixes) and 003 (revive payout) are pushed to the `agent-kit` branch on GitHub and copied into this folder. `main` and the live site are unchanged until Eugene merges `agent-kit`. Next: device tests in `NOTES.md`, then merge and upload to Play.
