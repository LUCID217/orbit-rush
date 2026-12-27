# Orbit Rush on web portals: itch.io and CrazyGames (Basic Launch)

File, size and path limits re-checked on 22 Dec 2026 (the rest on 17 Dec 2026) against each portal's own developer docs (links below). Re-check them before each upload; portals change their rules.

## Make the upload zip

In Git Bash, from the `orbit-rush` folder:

```bash
node tools/build-portal.mjs
```

It writes `dist-portal/orbit-rush-web.zip` (git-ignored, about 2.4 MB, 82 files) and the same files unzipped in `dist-portal/orbit-rush-web/` for a quick look. The same zip goes to both portals.

What the build does to a copy of `www/index.html` (the source is never changed):

- `index.html` at the zip root, with `icons/favicon-32.png`, `icons/icon-192.png` and all the game's art (`assets/`) beside it.
- Relative paths only: the `/icons/...` links become `icons/...`. Both portals break on paths starting with `/`.
- The Add to Home Screen manifest, tags and apple-touch-icon links are dropped. The portal runs the game in its own frame.
- The daily clock (gift, streak, Daily Orbit) reads the date from the favicon, because the manifest it reads on our own site isn't in the zip. If a portal's server sends no date, those three stay closed; check the Daily button after each upload.
- No links out: the email invite's site and privacy link are blanked, and shared text carries no link (on a portal the page address is the portal's inner frame).
- Ads off: `ADS_ENABLED: false`, and the Google ad script address is blanked. Web ads (`WEB_ADS_ENABLED`) and the email invite (`CREW_ENABLED`) must already be off in the source, or the build stops.
- It stops with a message if any absolute path, external script or unexpected web address is left, or if `www/index.html` changed in a way the build doesn't recognise.

`bash tools/check.sh` runs `tools/test-portal.mjs`. It builds the zip into a temp folder, boots the game from it with every ad switch off, and opens it in Chromium (when Playwright is installed) at phone size inside another site's frame. There it lands five rings, loses, plays again, opens Looks and every picture, and confirms no buy or ad buttons, no missing files, zero requests to other sites and zero console errors.

## itch.io (HTML5)

Docs: [itch.io HTML5 games](https://itch.io/docs/creators/html5)

| Rule | itch.io | This zip |
|---|---|---|
| Entry point | a ZIP with `index.html` (no .rar, .tar.gz or .7z) | yes, at the root |
| Files | at most 1,000 after extraction | 82 |
| Total size | at most 500 MB unzipped, 200 MB a file | about 2.6 MB |
| Paths | relative and case sensitive; full path under 240 characters | yes |
| Requests to other domains | HTTPS only | none |
| SDK | none | none |

Upload settings to choose on the project page:

- Kind of project: **HTML**. Upload the zip and tick **This file will be played in the browser**.
- Embed: **Click to launch in fullscreen** suits a portrait one-tap game. If you use **Embed in page** instead, a portrait viewport such as 405 x 720 works. Tick **Mobile friendly** (orientation: portrait) and leave **Fullscreen button** on.
- Art to supply: a cover image (630 x 500 is the size itch.io's project edit page asks for; it isn't on the HTML5 docs page, so confirm it there), plus 3 to 5 screenshots. Screenshots can come from `fastlane/` or `tools/test-layout.mjs --shots <folder>`.
- Payments: set it to free, or "No payments". To take tips later, payouts need a payout method and tax interview in the account's Payouts settings (see "Eugene's steps").

## CrazyGames: Basic Launch

Docs: [requirements overview](https://docs.crazygames.com/requirements/intro/), [technical](https://docs.crazygames.com/requirements/technical/), [gameplay](https://docs.crazygames.com/requirements/gameplay/), [game covers](https://docs.crazygames.com/requirements/game-covers/)

| Rule (Basic Launch) | CrazyGames | This zip |
|---|---|---|
| SDK | optional for Basic Launch; required only if picked for Full Launch | not added |
| Ads | none: "No external ads", and CrazyGames monetisation is off | `ADS_ENABLED: false` |
| Revenue | none in Basic Launch (revenue share starts at Full Launch) | n/a |
| Total size | at most 250 MB (50 MB without the SDK); initial download at most 50 MB, at most 20 MB for the mobile homepage | about 2.6 MB |
| Files | at most 1,500 | 82 |
| Paths | relative only | yes |
| Orientation | portrait allowed (set it in the submission; the site shows black bars on desktop and asks phones to rotate) | portrait |
| Fullscreen | CrazyGames adds its own; custom fullscreen buttons are not allowed | the game has none |
| Language | English required | English plus 4 others |
| Text selection | `user-select: none` on `body` recommended | already set |
| Audio on iOS | resume the audio context in a tap or click | the game unlocks audio on tap |
| Cross-promotion | no links to other platforms, and never app store links in game | email invite off; see the note below |

Covers (3 required, no borders, title text only, no "Play now", no icons or store logos):

- Landscape 16:9: **1920 x 1080**
- Portrait 2:3: **800 x 1200**
- Square 1:1: **800 x 800**

Preview video: 15 to 20 seconds, 50 MB at most, no sound, no fast-forward. Both a landscape 1080p (16:9) and a portrait 1080p (2:3) version are required. No black bars, logo intros, default mouse cursor or "Play now" text. Make these on the laptop under the clip rules (full HD, calm pace, smooth playback).

Metadata: a game description and the controls (tap to launch, tap to land).

**Buy buttons:** since 20 Dec 2026 the web game hides the Shop, the ad buttons and the privacy button, so the old "Purchases work in the Android build" messages can no longer be reached.

## Cover art still needed (not made here)

| Portal | Asset | Size |
|---|---|---|
| itch.io | cover image | 630 x 500 (confirm on the project edit page) |
| itch.io | screenshots | 3 to 5, any size |
| CrazyGames | landscape cover | 1920 x 1080 |
| CrazyGames | portrait cover | 800 x 1200 |
| CrazyGames | square cover | 800 x 800 |
| CrazyGames | preview video, landscape | 1080p 16:9, 15-20 s, silent, max 50 MB |
| CrazyGames | preview video, portrait | 1080p 2:3, 15-20 s, silent, max 50 MB |

The Play Store art on PR #1 (`claude/project-thread-mpe7o7`) may give a starting point for the covers.

## Eugene's steps (by hand: agents never make accounts or enter payout details)

1. **itch.io:** make or sign in to the creator account, create the project, upload the zip, set the options above and publish (or keep it as a draft first). Set payouts only if you take tips. Put payouts and the tax form in the company's name (Salt and Wool Pty Ltd, trading as Ebon Tide Studios) with the company bank account.
2. **CrazyGames:** sign up on the CrazyGames Developer Portal, submit the zip with the 3 covers, both videos, the description and controls, and portrait orientation. Basic Launch pays nothing. If the game is picked for Full Launch, the SDK and payout details come then, again in the company's name.
3. Before each upload, run `bash tools/check.sh` and `node tools/build-portal.mjs`, then upload the fresh zip.
