# Report: release review follow-up (2026-12-20, branch or/followup from release/or-2026-12-20 91a28ac)

## Done
- F1 daily gift: clock guard. A claim needs a later local day number than the last claim (`gift.dn`) and a clock no earlier than the last claim (`gift.t`). Moving the clock back never reopens a day; a far jump forward gives one claim, and after it the gift waits until real time passes that claim. The gift claims on the newest stored save (`syncSave` first, `saveNow` after). The daily streak XP (`checkDaily`) uses the same guard (`lastDn`, `lastT`). An honest next day still continues the streak. Save: additive keys only, filled in from `day`/`lastDay` on old saves; no schema bump. `lastDay`/`gift.day` are still written, so rolling back to `main` stays safe.
- Two tabs: only one tab plays (`Session`, localStorage `orbitRush.tab`, 1 s heartbeat, 3.5 s stale). A second tab shows "Orbit Rush is open in another tab" with PLAY HERE (5 languages). PLAY HERE takes the game and pauses a run in the other tab. When another tab's newer save is loaded, progress that only goes up is merged from this tab's copy, never overwritten: best, owned items, purchase tokens, Remove Ads, looks have/peak and the gift/streak clocks. Coins and XP are not merged (runs bank onto the loaded save, as before). The app (one WebView) skips the lock.
- F5 Escape: leaves Looks, the gift, the shop and game over for home (`UI.backHome`, shared with the Android back button).
- F4: boot counts the daily streak before the home strip draws.
- F2: the home hero falls back to the default orb for a look id the catalog dropped.
- Gestures: removed `user-scalable=no`. Menus use `touch-action: manipulation` and `pan-y/pan-x pinch-zoom`. A run sets `body.inrun` with `touch-action: none`, and the game canvas is always `none`. Taps still go through `pointerdown` with no delay.
- Deleted unreferenced legacy art: `www/assets/skins` (24 files) and `www/assets/worlds` (12 files), 36 files, 966,098 bytes. Only the retired `tools/build-looks-art.py` writes there; nothing reads them.

## Tests
New: `tools/test-guards.mjs` (node vm: clock forward/back/far, streak, old save, boot order, hero, two-tab lock and racing writes) and `tools/test-tabs.mjs` (Chromium: two real tabs, Escape, phone emulation gestures). Both are added to `check.sh`. Updated: `test-save.mjs` (new additive keys), `test-looks.mjs` line 135 (sets the new gift fields when faking a missed stretch). Green: check.mjs, test-save, test-resume, test-revive, test-billing, test-ads, test-web-ads, test-super, test-shot, test-render, test-hero, test-audit, test-layout, test-look, test-looks, test-guards, test-tabs. The full check.sh is left to the integrator.

## Needs Eugene
- None blocking. Behaviour note: if a player's clock ran far ahead and they claimed a gift, the gift stays shut until real time catches up. This is deliberate and matches MFT.

## Playbook
- Daily-reward clock guard (day number + last-claim time, refuse on a clock moved back), and one-tab-plays with a stale heartbeat: useful in every web game with daily rewards.
