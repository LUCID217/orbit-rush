# 013: Billing: grant coin packs before consuming; acknowledge Remove Ads

**Goal:** fix findings N1 and N2 of `_reports/2026-11-30-blind-spot-review-v2.md`. Eugene chose these on 30 Nov 2026. Both are money bugs in `Billing`, found by reading the pinned plugin's own Android source (`@capgo/native-purchases` 7.19.3, `NativePurchasesPlugin.java`).

1. **Grant a coin pack before it is consumed (N1).** `Billing.buyCoinPack` calls `purchaseProduct(… isConsumable:true)`. The plugin then consumes the purchase (`consumeAsync`) *before* resolving to JS. If the app or WebView dies in between (common on low-RAM phones while the Play sheet is open), the player is charged, the purchase is gone from `getPurchases()`, and boot `reconcile` can never pay it. Buy with `isConsumable:false` (the plugin only acknowledges; the token stays owned), grant through `grantPack()`, then call `NP.consumePurchase({purchaseToken})`: the same grant-then-consume order `Billing.reconcile` already uses. If anything dies in between, the next boot's `reconcile` grants it once (`S.iapGranted`) and consumes it.
2. **Acknowledge Remove Ads found by reconcile (N2).** A Remove Ads purchase that was pending at buy time (cash or slow card, common in LATAM/SEA) and clears later is granted by boot `reconcile` but never acknowledged: `getPurchases()` doesn't acknowledge, and only the Restore button's `restorePurchases()` does. Google refunds unacknowledged purchases after 3 days. In `reconcile`, when the Remove Ads purchase has `isAcknowledged` false, call `NP.acknowledgePurchase({purchaseToken})` (in the 7.19.3 typings); on failure, warn and let the next boot retry.

**Read:** `CLAUDE.md`, `GLOSSARY.md`, `CODING_STANDARDS.md` (money rules, pinned plugin APIs), `docs/adr/0003-capacitor-7-pinned-plugins.md`, findings N1 and N2 of the v2 review, then `Billing` in `www/index.html`. Check every plugin call and field (`purchaseProduct`, `consumePurchase`, `acknowledgePurchase`, `isAcknowledged`, `purchaseToken`) against `node_modules/@capgo/native-purchases/dist/**/*.d.ts` at 7.19.3. If `node_modules` isn't present, `npm pack @capgo/native-purchases@7.19.3` into a scratch folder outside the project and read it there; don't install into the project. Say which you did in the report.

**Done when:**
- A node test with a fake purchases plugin (a new `tools/test-billing.mjs`, run from `check.sh`, or extend an existing one) proves, and fails on the old code:
  - a coin-pack purchase is made with `isConsumable:false`; coins are granted once, then `consumePurchase` is called with that token;
  - a pack charged but never resolved (the app "died") is paid once at the next boot's `reconcile` and consumed; a second boot pays nothing;
  - boot `reconcile` with a completed, unacknowledged Remove Ads purchase calls `acknowledgePurchase` once with its token; an acknowledged one doesn't call it.
- `check.mjs` fails if `isConsumable:true` comes back in `Billing` (the plugin would consume before the grant).
- `bash tools/check.sh` passes.
- Report in `_reports/`, brief marked done, `NOTES.md` updated, with device checks added to the test list: (a) license tester buys a coin pack and swipes the app away as the Play sheet closes → relaunch → coins arrive exactly once; (b) Remove Ads with the "slow test card" → after it approves, relaunch → ads gone, and Play Console shows the order acknowledged, not refunded, after 3 days.

**Out of scope:** N3–N5 of the v2 review, revoking Remove Ads after a refund (N4, Eugene's call), real product IDs, prices, the save format or `SAVE_KEY`, plugin version. Never push.
