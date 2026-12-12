# Orbit Rush clip tool (briefs 014, 015)

Makes short vertical marketing clips of **real Orbit Rush gameplay**: a scripted
player plays the live game, the picture and the game's own sound are recorded
together, waits are cut, and the hook line, PLAY FREE pill and end card are
burnt in per language.

```
node tools/clips/make.mjs                 # the newest clips-<week>.json, EN/ES/PT-BR
node tools/clips/make.mjs --week 2026-W51   # an older week
node tools/clips/make.mjs --only 03,07    # just some clips (the manifest keeps the others)
node tools/clips/make.mjs --only 09 --langs EN   # refilm one language of one clip
node tools/clips/make.mjs --reburn        # re-apply the text (after a strings or overlay change), no filming
node tools/clips/verify.mjs --week 2026-W52   # the self-check on its own
```

Needs Node 18+, ffmpeg/ffprobe on PATH and Playwright with Chromium
(`npm i --no-save playwright && npx playwright install chromium` if it isn't
installed globally). One run of ten clips takes about 25 minutes.

## What it does
1. **Films the live game.** `output/live-main` is a clean `git worktree` of
   `origin/main` (what players get). Its `www/` is served on 127.0.0.1; every
   other request is blocked, so no stats hits leave the machine.
2. **One fresh browser per take** (`record.mjs`): a 390×693 window at device
   scale 2.769 (= 1080×1920), `?lang=en|es|pt-br`, a test save a player could
   reach (level 10, the eight hand-made items of each shop tab unlocked and
   bought, the clip's skin equipped, a best score set per clip). The device
   scale is the browser flag, not page emulation: the CDP screencast only
   returns device pixels that way.
3. **The player is a script** (`bot.js`, runs in the page). It reads the game's
   traffic light (`Game.predictRelease()`, `Game.sim`) to choose when to tap,
   and taps through the game's own input (pointerdown on the canvas, Space on
   the game-over screen). It never writes game state. Each frame it logs the
   rings, the orbiter and the game's floating text with their positions, which
   the cut and the self-check use.
4. **Sound is the game's own**: an AudioWorklet listens to `Audio2.master` (the
   bus music and effects share) and streams PCM out. Audio and frames are put
   on one clock (epoch ms); landings line up within ~10 ms.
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
