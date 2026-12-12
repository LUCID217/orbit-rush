# Blind-Spot Review — Orbit Rush (sweep, skill v2: narration + backward trace from sinks)

**Scope:** `main` at `5265946` (same commit as the first review, so the two are directly comparable). `www/index.html`, Android/Capacitor config, plus the **source of the pinned billing plugin** `@capgo/native-purchases@7.19.3` (downloaded with `npm pack` into a scratch folder to read only, never run; `CODING_STANDARDS.md` asks for plugin behaviour to be checked against the pinned version)
**Baseline:** clean checkout · **Excluded:** `node_modules/`, generated Android files, images
**Checks run:** `bash tools/check.sh` (Node v22.23.5) → **OK**, 2 warnings (test ad IDs, testing mode). Nothing installed in the project, no device. **All findings are code-traced.**
**Caveat on the comparison:** the same reviewer did both passes, and already knew the code. A fresh agent running v2 cold would be the cleaner test. See "What v2 added" at the end for which findings came from the new steps.
**Passes with no new findings:** 1, 2, 3, 5, 8, 9 (first-review findings still stand)
**Findings:** 5 new (High 2 · Medium 1 · Low 2) · 3 confirmed, 2 plausible · plus all 10 from the first review, re-checked and unchanged

## Sink trace

| Sink (`www/index.html` unless noted) | Entry points | Limited? | Double fire? | Wrong time? | Halfway? | Promise? |
|---|---|---|---|---|---|---|
| Coins from a run (`:2376`) | death → `UI.gameOver` | ✓ pays only what's new since the last payout (`Game.payout`, tested) | ✓ state leaves "dying" first | ✓ | ✓ | ✓ |
| Coins from a coin pack (`:2913`) | buy button `:2904`; boot `reconcile` `:2864` | ✓ token list `S.iapGranted` | ✓ tested | ✓ | **✗ purchase path consumes before granting → N1** | ✓ |
| Remove Ads entitlement (`:2942`) | buy `:2932`; boot `reconcile` `:2856`; Restore `:2963` | ✓ | ✓ | ✓ | **✗ boot path never acknowledges → N2** | ? never revoked after a refund → N4 |
| Coins spent: coin revive (`:1664`) | CONTINUE (coins) | ✓ price × 3 each use, resets per run | ✓ state check | ✓ only on game over | ✓ | ✓ |
| Coins spent: shop (`:2525`) | shop cell, two taps | ✓ price, XP tier gate | ✓ becomes "owned" | ✓ | ✓ | ✓ |
| XP per landing (`:1572`) | `capture()` | ✓ one capture per flight | ✓ `break` after capture | ✓ | ✓ | ✓ |
| XP: rewarded 2× (`:1646`) | ad reward event | ✓ once per run (`doubleXPUsed`) | ✓ `pendingReward` cleared first | ✓ | ✓ | ✓ |
| XP: daily bonus (`:1348`) | boot only | ✓ once per calendar day (device clock; accepted risk, XP only) | ✓ | **✗ never on resume → first review #1** | ✓ | **✗ "first launch of the day" → first review #1** |
| XP: missions (`:1186`) | landings, runs, levels, rebirth | **✗ "Play N runs" clears via pause → Restart in seconds → N3** | ✓ completed mission removed | ✓ | ✓ | ✗ stuck slots → first review #5 |
| Rebirth reset (`:1354`) | two-tap button | ✓ level ≥ 50 | ✓ level drops to 1 | ✓ menu only | ✓ | ✓ keeps unlocks |
| Save written (`:763`) | ~25 callers | – | ✓ batched once per frame | ✓ | ? a failed write is only logged → N5 | ✓ |
| Unreadable save backed up (`:756`) | `loadSave` | ✓ first backup kept | ✓ | ✓ | ✓ | ✓ |
| Interstitial shown (`:2741`) | Retry, Home, tap, Space, back, game over | ✓ every 3rd death, 60 s, 6/session | ✓ pending cleared first | **? starts with the next run → first review #3** | ✓ | ✓ |
| Rewarded shown / paid (`:2753`, `:2765`) | CONTINUE, 2× XP | ✓ continue once per run | ✓ | ✓ | ✓ | **✗ buttons stale → first review #2** |
| Banner shown (`:2662`) | `Ads.start` | ✓ after consent | ✓ `started` flag | ✗ not back after re-consent → first review #4 | ✓ | ✓ |
| Consent form shown (`:2622`) | boot, retry, Privacy button | ✓ | ✓ | **✗ can open mid-run → first review #4** | ✓ | ? Privacy button outside consent regions → first review #6 |
| Email sent off device (`:3051`) | crew card, web only | ✓ once, then never shown again | ✓ button disabled | ✓ never in the app or mid-run | ✓ | ✓ |
| Hit / miss / perfect (`:1785`, `:1804`) | `flightStep`, `classifyShot` | ✓ single source, tested | ✓ | ✓ | ✓ | ? off-screen limits outside it → first review #4 |

---

## N1. [HIGH · CONFIRMED (order) / PLAUSIBLE (how often) · Sink: halfway] A coin pack is consumed before the game grants it, so a crash mid-purchase loses the player's money
**Where:** `www/index.html:2904` (`purchaseProduct(… isConsumable:true)`), `:2905–2906`; plugin `NativePurchasesPlugin.java:208–224` (CONSUME → `consumeAsync`) then `:271–273` (`purchaseCall.resolve`)
**Narration:**
- *`buyCoinPack` (from the statements):* asks the plugin to buy with `isConsumable:true`. When the promise resolves, it checks the state is "1" and grants coins once per token.
- *Plugin `handlePurchase`, Android:* on PURCHASED with `isConsumable`, it calls `consumeAsync` first and only then resolves the JS call. If `purchaseCall` is null (the JS side is gone), it logs "cannot resolve" and moves on.
**Evidence:** the two halves come apart in the dangerous direction: **consumed, but not granted**. A consumed purchase no longer appears in `getPurchases()`, so `Billing.reconcile` at the next boot (`:2853`) can't find it. The boot-reconcile path does it the safe way round: grant (`:2864`), then consume (`:2866`). The purchase path doesn't.
**Why it matters:** if Android kills the game's process while the Play purchase sheet is open (common on low-RAM phones, which is your LATAM/SEA market), or the WebView reloads before the promise resolves, the player is charged and gets nothing, and nothing can recover it. That means refund requests and 1-star reviews on your first paid product. Your own standard says "Money, odds and saves hide the worst bugs."
**Proposed fix:** buy with `isConsumable:false`. The plugin then only acknowledges, and the token stays owned. Grant with `grantPack()`, then call `NP.consumePurchase({purchaseToken})`, the same order `reconcile` already uses. If anything dies in between, the next boot's `reconcile` grants it once (the token list stops a double payment) and consumes it.
**Blast radius:** `Billing.buyCoinPack` only; `reconcile` unchanged
**Could break:** a pack can't be bought again until it's consumed, so if the consume fails, the next boot fixes it (already handled by `reconcile`).
**Verify by:** extend a billing test with a fake plugin: (a) purchase resolves → coins granted once, then consume called; (b) purchase "dies" after the store charges → next boot's `getPurchases` returns it → granted once and consumed; assert (b) fails on the old code. Device: license tester buys a pack and kills the app from recents while the Play sheet is closing, then relaunches and checks the coins arrived.
**Behaviour change:** yes (order only) · **Depends on:** none

## N2. [HIGH · CONFIRMED · Sink: halfway] A Remove Ads purchase that was pending (cash payment) is never acknowledged, so Google refunds it after 3 days
**Where:** `www/index.html:2851–2856` (`reconcile` → `grantRemoveAds`), `:2933` (pending → toast, no grant); plugin `getPurchases` `NativePurchasesPlugin.java:1019–1060` (no acknowledge); plugin docs `definitions.d.ts:397` ("Purchases must be acknowledged within 3 days or they will be refunded")
**Narration:** *`reconcile(true)`:* reads `getPurchases()`; if a completed Remove Ads purchase exists, it grants it. Nothing acknowledges it. Coin packs are consumed, which also counts as acknowledging, but Remove Ads isn't touched.
**Evidence:** a purchase is only acknowledged in two places: inside `purchaseProduct` when it completes immediately, and in `restorePurchases` (`handlePurchases`, plugin `:634–638`). A cash or "slow card" payment (OXXO, boleto, convenience-store payments, which are big in LATAM and SEA) makes `purchaseProduct` reject as pending. When it clears later, the boot `reconcile` grants Remove Ads but never acknowledges it. Unless the player happens to tap Restore within 3 days, Google refunds it automatically, while `S.removeAds` stays `true` forever (see N4).
**Why it matters:** every delayed-payment Remove Ads sale in your launch markets turns into a refund, and the player keeps the product. That's lost revenue, and it's invisible: nothing errors.
**Proposed fix:** in `reconcile`, for the Remove Ads purchase, if `t.isAcknowledged` is false, call `NP.acknowledgePurchase({purchaseToken:t.purchaseToken})` (in the pinned 7.19.3 typings, `definitions.d.ts:969`), with a warning on failure (it will retry next boot).
**Blast radius:** `Billing.reconcile` only
**Could break:** nothing visible; failure is logged and retried at the next boot
**Verify by:** fake plugin test: `getPurchases` returns a completed, unacknowledged Remove Ads → assert `acknowledgePurchase` called once with its token; an acknowledged one → not called. Device: the NOTES "slow test card" case with Remove Ads instead of a coin pack, then check Play Console shows the order as acknowledged (not "refunded") after 3 days.
**Behaviour change:** no (player-side) · **Depends on:** none

## N3. [MEDIUM · PLAUSIBLE (design decision) · Sink: limited?] "Play N runs" missions can be cleared in seconds with pause → Restart
**Where:** `:2222` (pause → Restart calls `Game.startRun()`), `:1493–1495` (a run counts at start), `:1150` (runs mission, 40 XP per run, 3–7 runs)
**Evidence:** a run counts the moment it starts (a 28 Nov interpretation in `NOTES.md`, not your decision). Pause → Restart → pause → Restart clears a "Play 7 runs" mission (280 XP) in a few seconds, every time one rolls. Mission XP skips no limits and feeds lifetime XP, which unlocks shop tiers.
**Why it matters:** it's XP, not coins, and normal play earns similar XP. But it's a farmable loop, and ADR 0006 pacing assumes missions take play.
**Proposed fix (your call):** count a run when it ends (at game over), or only count a run that passed at least one ring.
**Behaviour change:** yes · **Depends on:** your decision

## N4. [LOW · PLAUSIBLE · Sink: promise] Remove Ads is never taken away after a refund
**Where:** `:2942` (the only write to `S.removeAds`); `reconcile` only ever grants
**Evidence:** after a refund (requested, or the automatic one in N2), `getPurchases` no longer lists the product, but nothing sets `S.removeAds` back to false.
**Proposed fix (your call):** in `reconcile` (not silent restores only), if the check succeeds and lists no Remove Ads purchase while `S.removeAds` is true, turn ads back on. Risky if a network glitch returns an empty list, so require a successful response and maybe two boots in a row. Fixing N2 removes most of the cases, so this can wait.
**Behaviour change:** yes · **Depends on:** your decision

## N5. [LOW · CONFIRMED · Sink: halfway] A failed save is only logged
**Where:** `:766–767`
**Evidence:** if `localStorage` refuses a write (storage full, or the WebView's storage cleared or blocked), the error is logged to the console and play goes on. Coins and unlocks earned after that point are lost at the next launch, with no warning.
**Proposed fix:** on a failed write, show one toast per session ("Progress couldn't be saved; free up storage"), through `tr()` in all five languages.
**Behaviour change:** yes (a message) · **Depends on:** none

---

## Comparison with the first pass

**The first pass (10 findings):** re-checked on the same commit, and all still stand. Six of the ten also appear in the sink table: #1, #2, #3, #4, #5 and #6 each sit on a sink row, and the table shows which question each fails. #7–#10 are structural (allocation, hover-only text, dead fields, drift), which is the forward passes' territory.

**What v2 added:**
| New | Severity | Came from |
|---|---|---|
| N1 coin pack consumed before granted | High | Pass 11 "Halfway?" on the coin sink, which forced a look at the plugin's order of operations |
| N2 pending Remove Ads never acknowledged | High | Pass 11 "Halfway?" on the entitlement sink, following the boot path into the plugin |
| N3 runs mission farmable | Medium | Pass 11 "Limited?" on the mission-XP sink |
| N4 Remove Ads never revoked | Low | Pass 11 "Promise?" on the entitlement sink |
| N5 failed saves only logged | Low | Pass 11 "Halfway?" on the save sink |

**Did narration earn its place?** Yes, for N1. `buyCoinPack`'s comment ("the plugin consumes the token so the pack can be bought again") reads as a feature. Narrating the plugin's statements in order shows the consume happens *before* the game hears about the purchase, which is what makes the "halfway" case dangerous.

**Did the table earn its place?** Yes. It makes coverage visible: 18 sinks, every cell answered, every ✗ or ? linked to a finding. It also shows the first review's findings were real sink failures, not one-offs.

**Bottom line:** v2 found **two new High money bugs** that the first pass missed entirely, both in Billing, the part your own standards call the riskiest and that earlier agent reviews had already passed. Both are small fixes (a few lines each, plus a test).

## Suggested fix order
1. **N1 and N2** (billing order and acknowledgement): small, money-critical. A good **brief 013** after 012.
2. Then the order from the first review (#4 decisions, #5 missions, release config, device tests with #3, #6, plus N1 and N2 device checks).
3. **N3, N4:** decide when convenient. **N5:** tidy-up brief.

**Nothing has been changed. All fixes await Eugene's approval.**
