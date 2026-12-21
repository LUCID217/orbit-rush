# 026: portal package (itch.io HTML5, CrazyGames Basic Launch), 2026-12-17

**Done.** No earlier portal package was found on any branch, so this one is new. `node tools/build-portal.mjs` writes `dist-portal/orbit-rush-web.zip` (git-ignored): `index.html` at the root plus 2 icons, relative paths, ads off (`ADS_ENABLED: false`, ad script address blanked), no manifest. Every edit must match exactly once, so a later change to `www/index.html` stops the build rather than slipping through. `tools/test-portal.mjs` (added to `check.sh`) boots the zip's game with ads off and opens it in Chromium: no requests to other sites, no console errors. `_portals/README.md` covers each portal's rules with links to the docs, the cover art still needed, and Eugene's steps. `www/` is unchanged.

**Needs Eugene.** E1: make the portal accounts and upload (by hand, payouts in the company's name). E2: the cover art and videos listed in the README. E3 (only if CrazyGames flags it): the web toasts "Purchases work in the Android build" could be read as cross-promotion. If so, a small brief hides those buttons in the portal copy.

**Playbook.** A portal copy made by a script with exact-match edits and a "no outside requests" Chromium test can be reused for MFT and Solar Surfer.
