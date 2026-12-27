# One unlock system: Looks for every look, Shop for real money (or/looks-unify, 2026-12-20)
Base: release/or-2026-12-20 `d37b512` (PR #10). Production deploys: 0. Billing code and product IDs untouched.

## Done
- **Looks** has five tabs: Orbs, Worlds, Trails, Sounds, Effects (arrow keys move along the tabs). Every look is **Owned** (tap to wear; sounds preview, effects burst) or **Locked** with "Lvl N" and a progress bar; tapping a locked one says "reach level N (n to go), or buy it for C coins" with a Buy button. Coins and level sit at the top.
- **One unlock rule: player level.** Painted orbs/worlds keep their `LOOK_LVL_*` levels. The older tiers (trails, sounds, effects, shop orbs/worlds) open at `tierLevel(i)`: the highest level whose total XP is still within the old lifetime-XP threshold `unlockCost(i)`. Worked out from the XP curve, so it follows CONFIG. Tier 1 at Lvl 3, 2 at 4, 3 at 5, ... 10 at 12, 20 at 19, 30 at 25. A tier that opens is owned (no second coin step). A save already past the old XP threshold keeps the tier, which covers rebirth players.
- **One price rule:** buying early costs the price it already had: painted = level × 45, tiers = `coinPrice(i)` (old shop price). No new prices.
- **Shop = real money only:** coin packs, Remove Ads, Restore. It's app-only: on the web the Shop button is hidden (nav = Looks, Missions, Settings, laid out as three columns) and the click handler refuses without Billing, so no path reaches an empty Shop. The app keeps the Shop button.
- NEW dot moved from Shop to the Looks button (tiers opened since last seen). Level-up toast "NEW LOOKS: {tier} unlocked".
- New/changed strings in all 5 languages: `looks_trails`, `looks_sounds`, `looks_fx`, `looks_help`, `shop_help`, `new_in_shop`.

## Saves
No schema change and no migration. Unlocked status is derived from `looks.peak` and `lifetimeXP`. `owned[]` only grows: when a tier that opened by level is worn or bought, it's written into `owned[]`, so main's code still wears it after a rollback (tested). `equip` is untouched on load. Saves from main and from PR #10 wear exactly what they wore before.

## Tests (green)
check.mjs; test-save (new section 11: the mapping is never later for tiers 1-300; at every level 1-80 at least the old XP tiers are open; an old XP-tier rebirth save keeps every unlocked and owned item, wears the same, owned only grows; a level-opened tier worn here is still worn in origin/main); test-looks (5 tabs, 4 locked tiers per tab with the right level and bar, locked trail offers Buy early, old save: XP-unlocked tier now Owned, buy early charges the old price once, trail/sound/effect wear + mark + record, hero matches); test-layout (web nav = 3, app nav = 4 incl. Shop with 4 packs + Remove Ads + Restore and Escape; nav and every Looks tab/tile ≥ 44 px, on screen and no sideways scroll at 360/412/1366 in 5 languages; home button count 7 on web); test-tabs (Escape: Looks, gift); test-billing, test-audit, test-ads, test-web-ads, test-render, test-guards, test-resume, test-hero unchanged and green. Full check.sh not run (shared box). test-tabs failed once under load 5 on 2 CPUs, then green twice; base green.
Screenshots: `_reports/shots/or-looks-unify.jpg` (412x915; top row: fresh save, Orbs/Worlds/Trails/Sounds/Effects, then an old XP-tier save on Orbs; bottom row: old save Worlds/Trails/Sounds/Effects, web home 412 and 360 with the 3-button nav).

## Needs Eugene
E1 Opening by level now *gives* the tier (before, XP opened it and coins still bought it), so coins are spent only on buying early. That's one rule, but there's less to spend coins on. Recommend: yes, then watch the coin balance in the balance sim.
E2 Rebirth saves have `looks.peak` of at least 50 (PR #10 rule), so they now own every tier up to level 50 (about tier 60). That's generous but nothing is taken away. Recommend: yes.
E3 Tier names (procedural, e.g. "Quantum Drift") stay English in every language, as in the old Shop. Recommend: leave for now.

## Playbook
- When merging two unlock systems, derive the new gate from the old one (here: the highest level whose total XP is within the old XP threshold), prove "never later" in a loop over every tier, and keep the old gate as an OR so special saves (rebirth) can't lose anything. No migration needed.
- Write derived ownership into the old field when it's used, so a rollback build still honours it.
