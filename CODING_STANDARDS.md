# Coding standards

Every agent reads this before writing code. The reviewer checks every change against it. When a review or playtest finds a new mistake, add a rule here, or better, a check in `tools/check.mjs`.

## Language and naming
- Use the terms in `GLOSSARY.md` exactly.
- Top-level systems are `PascalCase` objects (`Game`, `UI`, `Ads`); functions and variables `camelCase`; config keys `UPPER_SNAKE`.

## Data, not hard-coding
- Every tuning number lives in the `CONFIG` block (ADR 0002). `JUICE_*` keys are presentation only and must never affect hit detection, scoring or difficulty.
- Every word the player sees lives in `STR` and is read with `tr("key")`; a new key goes in every language block (`check.sh` fails on a key missing from English and warns on gaps elsewhere).
- On-screen text that states a tuning number builds it from `CONFIG`.
- Read `CONFIG` keys with no fallback default (`CONFIG.REVIVE_COST`, never `CONFIG.REVIVE_COST || 60`): a default hides a misspelt key behind an old number. The only allowed default is a "no effect" value for an optional effect (×1, +0).
- Item, skin-shape and rank names stay English by design (they are names, not text); everything else the player reads goes through `STR`.

## Fair play
- A flying dot moves only through `flightStep()` (fixed steps of `FLIGHT_STEP_S`), and a capture is scored only by `classifyShot()`. Assists such as the traffic light run the same steps from the same game time; they never approximate. `check.mjs` fails if the perfect threshold is copied anywhere else.
- No hidden rigging of outcomes. Any comeback mechanic is visible to the player and described in an ADR first (ADR 0006).

## Robustness
- `"use strict"`. Storage access is wrapped in `try/catch`; a corrupt or missing save falls back to `DEFAULT_SAVE`.
- Native plugins (AdMob, purchases, haptics, keep-awake) are optional: in a browser or on failure the game keeps running and the related buttons hide.
- No per-frame allocation in the game loop (pooled particles); respect `lowFX()` and `DPR_CAP`.
- Plugin versions stay pinned (ADR 0003). Check every plugin call, event name and return value against the pinned version's own type definitions (`node_modules/<plugin>/dist/**/*.d.ts`), never memory or docs for another version. Money, odds and saves hide the worst bugs.
- Saves never break. A change to the save format bumps a schema version and adds a migration and a test; `SAVE_KEY` never changes (one-way door, Eugene signs off). Never overwrite an unreadable save without keeping a copy.
- No hard-coded screen size: lay out from the viewport, and check layouts at 16:9, 19.5:9 and 4:3 (tablet).
- Every action works with touch, mouse and keyboard. No hover-only information.
- Ads only after consent: nothing is initialized, shown or loaded unless UMP reports `canRequestAds` (`Ads.checkConsent()`).
- Grant IAP only on a completed purchase; reconcile getPurchases() at boot; never grant a purchase token twice.

## Tests and checks
- Test behaviour through a system's public entry point (as `tools/test-revive.mjs` does), not its internals. Never weaken a test or a check to make it pass.
- Every bug fix in money, odds or saves gets a check or test that fails on the old code.
- `bash tools/check.sh` must pass before any commit.

## Scope
- Build only what the current brief asks for. Ideas go in `NOTES.md` under "Ideas".
