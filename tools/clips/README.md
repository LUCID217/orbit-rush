# Orbit Rush clip tool (briefs 014, 015; frame-stepped since job 005)

Makes short vertical marketing clips of **real Orbit Rush gameplay**: a scripted
player plays the live game on a **stepped clock** (one new picture per 1/60 s of
game time, so clips never stutter), the game's own sound is rendered on the same
clock, waits are cut, and the hook line, PLAY FREE pill and end card are
burnt in per language.

```
node tools/clips/make.mjs                 # the newest clips-<week>.json, every language in strings.json
node tools/clips/make.mjs --week 2026-W51   # an older week
node tools/clips/make.mjs --only 03,07    # just some clips (the manifest keeps the others)
node tools/clips/make.mjs --only 09 --langs EN   # refilm one language of one clip
node tools/clips/make.mjs --reburn        # re-apply the text (after a strings or overlay change), no filming
node tools/clips/verify.mjs --week 2026-W52   # the self-check on its own
node tools/clips/smooth.mjs output/clips/<week>/_upload   # distinct frames per second of each mp4
bash tools/clips/run-calm-hd.sh           # the calm 1080p60 samples (CLIP_PROFILE=calm-hd)
bash tools/clips/run-batch.sh or-looks-1  # a calm-hd batch: films clips-<week>.json, checks, copies the files out
```

Needs Node 18+, ffmpeg/ffprobe on PATH and Playwright with Chromium
(`npm i --no-save playwright && npx playwright install chromium` if it isn't
installed globally). Filming takes about 60 ms a frame with PNG frames at 1080×1920 on the
laptop GPU (about 4 times slower than the game runs); the speed never affects smoothness.

## What it does
1. **Films the live game.** `output/live-main` is a clean `git worktree` of
   `origin/main` (what players get). Its `www/` is served on 127.0.0.1; every
   other request is blocked, so no stats hits leave the machine.
2. **One fresh browser per take** (`record.mjs`): a 390×693 window at device
   scale 2.769 (= 1080×1920), `?lang=en|es|pt-br`, a test save a player could
   reach (level 10, the eight hand-made items of each shop tab unlocked and
   bought, the clip's skin equipped, a best score set per clip). The device
   scale is the browser flag, not page emulation, so screenshots are device pixels.
   **Stepped clock** (`clock.js`, loaded before the game): `requestAnimationFrame`,
   `performance.now`, `Date.now`, `setTimeout` and `setInterval` follow one virtual
   clock. The recorder moves it 1/60 s, waits for the paint, takes a lossless PNG
   screenshot (canvas and the DOM layers: toasts, level-up flash), and repeats. CSS
   animations are paused and moved by the same step. The recorder hashes every
   picture and reports repeats (expected: 0). Never film in real time: a slow second
   then repeats frames and the clip stutters.
3. **The player is a script** (`bot.js`, runs in the page). It reads the game's
   traffic light (`Game.predictRelease()`, `Game.sim`) to choose when to tap,
   and taps through the game's own input (pointerdown on the canvas, Space on
   the game-over screen). It never writes game state. Each frame it logs the
   rings, the orbiter and the game's floating text with their positions, which
   the cut and the self-check use.
4. **Sound is the game's own** (it is all synthesised: `www/` has no music files).
   `clock.js` swaps the game's `AudioContext` for an `OfflineAudioContext` rendered
   1/60 s per step, so music and effects sit on the same virtual clock as the
   picture (within one 128-sample block, under 3 ms). An AudioWorklet listens to
   `Audio2.master` (the bus music and effects share) and streams the PCM out.
5. **Cut** (`edit.mjs`): each moment has an edit rule (`planCut`). Frame 0 is
   gameplay 2.6 s before the first landing, chosen so that for the hook's
   2.5 s no ring or the orbiter is in the hook strip, no panel is up, and no
   game text is cut by the frame edge (after every landing the next ring
   passes through the strip, so the script `hold`s ~3 s before its first
   filmed tap). Waits are cut in whole beats of the
   128 BPM track (10 ms crossfade) so the music stays on the grid. No speed
   change. 10–15 s, the last 1.5 s under the end card.
6. **Text** (`overlay.html`, `overlays.mjs`): rendered from HTML so accents are
   clean; strings in `strings.json`. Hook 0–2.5 s on a full-width dark strip
   (85%) under the score, pill from 2 s to the end card, end card the last
   1.5 s over the last frame blurred and darkened.
7. **Self-check** (`verify.mjs`), then `sheet.jpg`, `handoff.md`, `_upload/`.
   Besides format, length, loudness and overlay boxes it checks: hook strip
   clear of rings, orbiter and panels in every hook frame; frame 0 floats
   inside the frame; `nearmiss.2` only with the game's "Npx!" float; the end
   card shown with no sharp edges (game text) around it; skin+world pairs
   unique across all weeks.

## Moments (`record.mjs` MOMENTS, `edit.mjs` planCut)
| moment | scripted taps | payoff |
|---|---|---|
| `fever` | perfects | FEVER at combo 5, ends after max combo 8 |
| `nearmiss` | wide miss (spends the free save, cut out), 5 perfects, a miss 2–12 px outside the ring | the game's "SO CLOSE!" + "Npx!" |
| `record` | perfects; the save's best is set so the run passes it | the game's live NEW BEST |
| `onemore` | wide miss (free save), 2 perfects, a 32–60 px miss, Space to restart, perfects | run 2 passes run 1 and reaches FEVER |
| `perfects` | perfects; filmed from the first moving ring | a clean chain on moving rings |

## Plan a week
Copy the last `clips-<week>.json` to a new week (`week`, and per clip
`moment`, `hook`, `best`, `look`) and add hooks to `strings.json`. `look` is
shop indexes: `skin` (shape), `trail` (colour), `bg` (world), `sound`, `fx`;
keep them within 0–7. No two clips in a week may share moment + skin; no
skin + world pair may repeat across weeks; neighbouring clips never share a
hook line.

## Output (`output/clips/<week>/`, gitignored)
`<id>/_master-no-text.mp4` (EN take), `<id>/<id>_EN|ES|PT-BR.mp4`,
`<id>/cover.jpg`, `<id>/strip.jpg`, `<id>/_work/` (per-language plan, frame
timeline, text-free cut), `_upload/` (all language files, flat),
`_overlays/`, `manifest.json`, `sheet.jpg`, `handoff.md`.

Each language is its own take (the in-game words come from `?lang=`), so the
three files of one clip are three plays of the same moment and skin.

## Calm HD profile (`CLIP_PROFILE=calm-hd`, jobs 002 and 005)
1080×1920 at 60 fps, CRF 15 `-preset slow`, 15–20 s with no cuts and no FEVER, GPU
flags on. The test save is a beginner at level 3 with 360 lifetime XP: the first shop
tier is already open and seen and the next is out of reach of one clip, so the
"NEW IN SHOP" banner never covers the play (nothing in `www/` is changed).
`CLIP_FRAME_FMT=jpeg` films JPEG 100 instead of PNG.

## Calm batches (`run-batch.sh <week>`, job 261214-1340)
`clips-or-looks-1.json` is the first: 8 calm-hd clips, one shop look each, in the five
languages of `strings.json` (EN, ES, PT-BR, ID, FIL; ID and FIL text is not yet checked by a
native speaker). A plan with `"profile": "calm-hd"` only runs through `run-batch.sh`.
- **Order:** every language of a clip is filmed before the next clip starts. A second run
  films only clips that don't have every language yet. `CLIP_DEADLINE="15:55"` stops
  starting new clips after that time; the checks still run on what exists.
- **Save per clip** (`save` in the plan): the lowest level and lifetime XP at which every item
  of the look is unlocked, moved 15 XP into the next level when a level-up would be within
  800 XP (a clip earns about 150 to 550 XP). Only item 0 of each tab and the look are owned;
  every open tier is marked seen. Before filming, the page checks the save with the game's
  own `xpForLevel`, `unlockCost` and `unlockedCount`, and the take is thrown away if a
  toast or the level-up flash shows at any time.
- **File names** start `or-<week>`; a week already named `or-…` is not doubled.
- The skin + world check in `verify.mjs` now reads every `clips-*.json` (weeks, calm-hd, batches).

## Upgrade moments (`clips-or-upgrades-sample.json`, job 261214-1341)
Two calm-hd moments that show the game's own progression. EN samples only so far (`"langs": ["EN"]` in a plan films just those languages).
| moment | save (`save.expect`) | what the bot does | payoff |
|---|---|---|---|
| `levelup` | `levelup`: a little under the next level and the next shop tier (level 2, 203 lifetime XP: level 3 at 345, first tier at 350) | the usual calm taps | the game's level-up flash, then its "NEW IN SHOP — <tier> tier available!" banner, shown its whole 3.2 s after the hook has gone |
| `newlook` | `newtier`: the newest tier opened under 100 XP ago and not yet seen in the shop, coins for one item of it (`buy` in the plan) | one landing with the old skin, pause → Home, Shop → tab → the item twice (the game's two-tap buy, which also equips) → Back → PLAY, calm landings | the new skin in play |
- The bot's `{ ui: selector, after: ms }` intent clicks the game's own DOM buttons; it still never writes game state. It logs `levelup`, `banner` (the toast whose text is the game's own `new_in_shop` line) and `toast` (any other).
- `newlook` has ONE cut, a whole number of beats, from just before the pause tap to the home screen (the pause panel is never seen). The shop plays at the game's own speed. In `smooth.mjs` the menu and shop seconds read below 58 because almost nothing moves there; the take's `repeats` stays 0.
- A take with any other toast (a mission, a milestone) is thrown away. A step that doesn't return in 30 s ends the take (seen once: the page stalled at frame 911).
- `verify.mjs` for these: the language count comes from the plan's `langs`; the pill-over-orbiter check skips `newlook` frames with a menu up (the orbiter isn't drawn there). Everything else is unchanged.
- A hook of three short sentences ("UNLOCK IT. EQUIP IT. PLAY.") puts the last one on the second line.

## 12 s standard (`"len": 12` in a plan, job 261215-1225, `clips-or-calm-2.json`)
Eugene's content standard of 15 Dec: 10–14 s (aim 12), calm, the payoff held 1.5 s before the end card, the game's own effects and sound at 1x, plain cuts only. `run-batch.sh` sets `CLIP_LEN=12` from the plan; `make.mjs` and `verify.mjs` refuse a 12 s plan without it.
| moment | what changes at 12 s |
|---|---|
| `record` | end card 1.5 s after NEW BEST. Pick `best` so the run passes it on the 6th landing (best 14 → 17 points): clips come out 10.3–12.8 s. |
| `levelup` | `save.expect: "tierlevel"`: 40 XP under the next tier and at most 260 XP under the next level, so the tier banner comes on the second landing (after the hook) and the level-up a few landings later, held 1.5 s. Only tier 5 → level 8 is close enough (130 XP apart). `save.expect: "tier"`: 60–110 XP under the tier, no level-up in reach: the banner alone is the payoff, shown its whole 3.2 s. (Level-up first, as in the sample, only exists at level 2 → 3, where no shop item is open yet.) |
| `newlook` | the cut starts 0.7 s after the opening landing; shop taps 0.1 s closer; ends after two landings with the new skin (the first held 1.5 s). `save.room` lowers the XP room the save check asks for (default 350) when the tier sits close under a level. |
| `nearmiss` (calm) | wide miss (spends the free save, cut out), hold, six landings under FEVER, then a miss 2–12 px outside the ring. Ends 1.5 s after the miss: 0.9 s of the game's slow-mo with "SO CLOSE!" and the px float, then 0.6 s of its game-over panel. |
- Landing pace varies a lot between takes (the 6th landing comes anywhere from 6.7 to 10.6 s), so some takes are refused as too early or too late and filmed again.
- Two `make.mjs` runs on different clips of one week can film at the same time (the manifest is read again before each write). Finish with `run-batch.sh <week>`, which then only checks and copies.
- Smoothness: menu and shop seconds of `newlook` and the game-over hold of `nearmiss` read under 58 in `smooth.mjs` (little moves there); a low-contrast look (pink Comet on Jungle) needs `--diff 12`. The takes' `repeats` must still be 0.
- The skin + world check in `verify.mjs` also counts the skin a `newlook` clip buys.

## Scripted takes (2026-12-20: no more lucky bot runs)
A take is a script, `{ seed, taps: [stepped-clock frames] }`, that plays out identically every time.
`scripts/<moment>.json` holds it with the test save it assumes, the game commit, the clip window and the
expected event log (landings, words, SUPER, deaths, each with its frame).
```
node tools/clips/find-script.mjs --www output/live-main/www                 # search seeds headless (no screenshots), write scripts/superlook.json
node tools/clips/find-script.mjs --www output/live-main/www --replay tools/clips/scripts/superlook.json --n 3   # must print REPLAY: IDENTICAL
```
- `record.mjs` films `CLIP_SCRIPT=<path>`; without it a moment with `scripts/<moment>.json` (superlook) uses that
  script. Dice takes (bot.js aim) only with `CLIP_DICE=1`. A scripted take ends at the script's `endFrame` and is
  refused if its events differ from `expect` (another game build or save).
- Determinism: the clock is frozen from the page's first line and the menu gets exactly 60 boot steps, because the
  game never resets `Game.time` and flights sub-step from an accumulator whose last bits depend on the step count
  (a real-time boot moved one SUPER landing by a frame). The run seed is `Game.runSeed`, set before PLAY.
- A script is tied to the game build it was found on (`game.commit`): refind after a gameplay change.
- Laptop merge (job 261220-2015): the superlook cut of a scripted take uses the script's window
  (`clip.startFrame`–`clip.endFrame`, anchored on the first scripted release); a scripted take is filmed
  once (one try, drift fails with the first differing event) and `make.mjs` burns every other language
  onto that one master. Film: `CLIP_SCRIPT=tools/clips/scripts/superlook.json CLIP_PROFILE=calm-hd
  CLIP_GPU=headless CLIP_FPS=60 CLIP_LEN=12 CLIP_LIVE_DIR=../wt-film node tools/clips/make.mjs --week or-newlook-v2 --only 01`.
- Known false FAIL: "text readable under the end card" on the painted end card (146a4d4): the card's own
  art (stars, ring) has edge energy ~4.3 in the "empty" bands. The check predates the opaque card.
