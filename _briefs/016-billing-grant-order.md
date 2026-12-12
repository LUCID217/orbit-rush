# 016: Billing: grant coin packs before consuming, acknowledge Remove Ads

**Status:** done (2026-12-12; report `_reports/2026-12-12-016-billing.md`)
**Written:** 2026-12-12 by Claude (chat). Approval: Eugene, 12 Dec 2026, in chat, replying to the 2026-12-12 Fable review: "Lets get this fixed tonight please" (review item E1: build the billing fixes before any Play upload, and let this brief change the check rule at `tools/check.mjs:114`). Runs as a one-off cloud session Claude starts for him.
**Replaces:** brief 013 on branch `brief-012-resume-and-ad-buttons` (that number clashes with the laptop's 013 kit-sync brief, so it's renumbered here). Its text is the spec: `git show origin/brief-012-resume-and-ad-buttons:_briefs/013-billing-grant-order-and-acknowledge.md`.

## Goal
Two real-money bugs in `Billing`, both confirmed in the pinned `@capgo/native-purchases` 7.19.3 source: a coin pack is consumed before the game grants it (N1), and a Remove Ads purchase that cleared after being pending is never acknowledged, so Google refunds it after 3 days (N2). This is money, so it is its own brief.

## Do
1. Base: branch `fix/016-billing` from `origin/briefs/2026-12-12` (that branch already holds the laptop's 29 Nov brief-012 work, which `main` lacks).
2. **N1:** in `Billing.buyCoinPack` (`www/index.html`), buy with `isConsumable:false`, grant through `grantPack()` (records the token in `S.iapGranted`, saves), then `NP.consumePurchase({purchaseToken})`. Same grant-then-consume order `Billing.reconcile` already uses. A failed consume only warns; the next boot's `reconcile` consumes it, never grants twice.
3. **N2:** in `Billing.reconcile`, when the Remove Ads purchase is completed and `isAcknowledged` is false, call `NP.acknowledgePurchase({purchaseToken})` once; on failure warn and let the next boot retry.
4. Check every plugin call and field (`purchaseProduct`, `consumePurchase`, `acknowledgePurchase`, `isAcknowledged`, `purchaseToken`, `purchaseState`) against the 7.19.3 typings and Android source: `npm pack @capgo/native-purchases@7.19.3` into a scratch folder outside the repo and read it. Don't install into the project. Say in the report that you did this.
5. **Check rule (approved change):** in `tools/check.mjs` (the block at about line 110), replace the rule that fails unless coin packs use `isConsumable:true` with: fail if `isConsumable:true` appears anywhere in `Billing`; fail if `buyCoinPack` doesn't call `grantPack` before `consumePurchase`. Keep the Remove Ads and `restorePurchases()` rules.
6. New `tools/test-billing.mjs` with a fake purchases plugin, using `tools/boot-game.mjs` like the other tests. Add one line for it at the **end** of `tools/check.sh` (other briefs are adding lines in parallel; keep the merge simple).

## Evidence (from `_reports/2026-12-12-fable-review.md` on `origin/review/2026-12-12-fable`)
- N1 Coin pack consumed before it is granted: still present, confirmed in plugin source (`www/index.html:2904` on main; plugin `NativePurchasesPlugin.java:224` consumes, `:273` resolves after).
- N2 Pending Remove Ads never acknowledged: still present, confirmed in plugin source (`:2851-2856`; the plugin's `getPurchases` never acknowledges).
- F9: `tools/check.mjs:114` (`fail("coin packs are bought without isConsumable:true…")`): brief 013's fix (buy non-consumable, grant, then consume) cannot pass the check as written.

## Done when
- `tools/test-billing.mjs` proves all of these, and fails on the code before this brief:
  - a coin pack is bought with `isConsumable:false`; coins are granted once, then `consumePurchase` is called with that token;
  - a pack charged but never resolved (the app "died") is paid once at the next boot's `reconcile` and consumed; a second boot pays nothing;
  - `reconcile` with a completed, unacknowledged Remove Ads purchase calls `acknowledgePurchase` once with its token; an acknowledged one doesn't call it.
- `check.mjs` fails if `isConsumable:true` comes back in `Billing` (show this in the report by trying it once).
- `bash tools/check.sh` passes.

## Out of scope
N3–N5 of the 30 Nov v2 review, taking Remove Ads away after a refund (N4), real product IDs, prices, the save format or `SAVE_KEY`, plugin versions. Any code outside `Billing`, `tools/check.mjs`, `tools/check.sh` and the new test. Ads, layout, saves and run code are being changed by briefs 017 and 018 at the same time: don't touch them.

## Read first
`CLAUDE.md`, `CODING_STANDARDS.md` (money rules, pinned plugin APIs), `docs/adr/0003-capacitor-7-pinned-plugins.md`, the 013 brief text named above, `Billing` in `www/index.html`, `tools/check.mjs` section 5, `tools/boot-game.mjs`, `tools/test-ads.mjs` (fake-plugin pattern).

## Housekeeping
Branch `fix/016-billing`. Commit, then push this branch when done (never `main`, no PR, no merge). Time box: about 60 minutes; past it, stop and report where it got to. Don't start another session, helper agent or scheduled task, and don't write new briefs. Two strikes and stop. Report `_reports/2026-12-12-016-billing.md` (Done, Blocked, Needs Eugene as yes/no with a recommendation, Playbook, files changed with any outside the Do list flagged, run time, production deploys: 0). Add the device checks to the test list in `NOTES.md`: (a) a license tester buys a coin pack and swipes the app away as the Play sheet closes, relaunches, and the coins arrive exactly once; (b) Remove Ads with the "slow test card": after it approves, relaunch, ads are gone, and Play Console shows the order acknowledged (not refunded) 3 days later. Mark this brief done. Leave `CLAUDE.md` alone (the release review updates the milestone line once).
