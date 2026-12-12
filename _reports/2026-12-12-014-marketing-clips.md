# 014: Marketing clips, 10 Orbit Rush clips for W51 (2026-12-12)

Branch `tools/clip-pipeline` from `origin/main` (`5265946`), pushed; no PR, no merge. Run in a Claude Code cloud session, with the brief read from Eugene's laptop (it wasn't on GitHub).

**Bottom line:** ten real-gameplay clips, each in EN, ES and PT-BR, 10 to 13.4 s, with the game's own music and sound. `SELF-CHECK: OK (40 files)`. `git diff origin/main -- www/` is empty. `bash tools/check.sh` passes.

## Done
- `tools/clips/` (see its README): `make.mjs` (runs it all), `record.mjs` (one take: fresh browser, test save, screencast + audio tap), `bot.js` (the scripted player), `edit.mjs` (cut, master, burn), `overlay.html` + `overlays.mjs` (text), `verify.mjs` (self-check), `clips.json` (the W51 plan), `strings.json` (ETS lines and hooks).
- What's filmed is the live game: a clean `git worktree` of `origin/main` at `output/live-main`, served on 127.0.0.1; every other request is blocked (no stats hits).
- 1080×1920: a 390×693 window at device scale 2.769. Page emulation gave 390 px screencast frames, so the scale is set with `--force-device-scale-factor`, which gives true device pixels.
- Sound: an AudioWorklet listens to `Audio2.master` (music and effects share it). Audio and frames are put on one clock. Landings line up within 7 ms in the audio and within one frame in the picture (checked on clip 01).
- The player taps through `pointerdown` on the canvas (Space to restart), choosing the moment from `Game.predictRelease()`. It never writes game state. The test save is level 10, 12,500 lifetime XP, the 8 hand-made items of each shop tab owned, 35 coins, the email card closed twice, and a best score per clip.
- Cuts remove whole beats (468.75 ms) of the 128 BPM track, with a 10 ms crossfade. No speed change.
- Each language is its own take (`?lang=`), so the in-game words are the game's own.
- Output: `output/clips/2026-W51/` laid out as the brief says. A copy of `_upload/`, `handoff.md`, `sheet.jpg` and `manifest.json` is in the project's files (`orbit-rush-clips-2026-W51/`).

| # | moment | skin | hook |
|---|---|---|---|
| 01 | fever | Classic ● | fever.1 |
| 02 | nearmiss (9–11 px) | Halo ○ | nearmiss.1 |
| 03 | record (24 → 27) | Cube ■ | record.1 |
| 04 | onemore | Gem ◆ | onemore.1 |
| 05 | perfects (moving rings) | Comet ☄ | perfects.1 |
| 06 | fever | Star ★ | fever.2 |
| 07 | nearmiss (6–10 px) | Watcher ◉ | nearmiss.1 |
| 08 | record (31 → 35) | Dart ▲ | record.1 |
| 09 | onemore | Halo ○ | onemore.1 |
| 10 | fever | Watcher ◉ | fever.1 |

No moment was swapped. Trails, worlds, sound packs and FX packs differ between clips too (see `handoff.md`).

## Blocked
Nothing.

## Interpretations
- "Master" is the EN take with no text. ES and PT-BR are separate plays, so each has its own text-free cut in `<id>/_work/`.
- The near misses and the deaths in `onemore` were aimed for by the script (a miss the light predicts 2–12 px or 32–60 px outside the ring). The game decided the miss and the px. The free save is spent with a wide miss before the filmed part (cut out). The hand-off says this plainly.
- `onemore` ends when run 2 reaches FEVER (run 1 dies at 5, run 2 reaches 14).
- Sound: the brief's "game's own audio" wins over the ets-creative Pixabay music-bed rule for these clips.
- MFT's `tools/clips/` isn't in that folder's working copy (only `Music/`), so the tool was built from the brief and ets-creative.

## Needs Eugene
1. **Watch a few clips and say if they're ready for the W51 batch?** Recommendation: yes. Look at 05 first: the hook line sits over a ring for part of the first 2.5 s, and the self-check doesn't catch that.
2. **Merge `tools/clip-pipeline` into `agent-kit`?** Recommendation: yes. Your laptop's `NOTES.md` and `CLAUDE.md` (LF, from agent-kit `14e5ff6`) are newer than GitHub's. This branch carries the laptop text plus this run's lines, so the merge should only conflict on those lines: keep both. Briefs 012–013 and their reports are only on the laptop; this branch adds only 014.

## Playbook
- Clip capture for any web game: set the device scale with Chromium's `--force-device-scale-factor` plus `--window-size`, not page emulation. With page emulation, the CDP screencast returns CSS-pixel frames.
- Real game audio: an AudioWorklet on the game's master bus, with `(performance.now, ctx.currentTime)` pairs logged each frame to put audio and video on one clock. No screen recorder is needed.
- Cut waits in whole beats of the game's own track so the music never skips.
- The self-check proves the text is burnt in: it compares the file with its master plus the overlay. It caught 4 clips that still had an old hook style.

## Files changed
`.gitignore` (`output/`), `tools/clips/*` (new), `_briefs/014-marketing-clips.md` (from the laptop, marked done), this report, `NOTES.md`, `CLAUDE.md`.

Run time: about 75 minutes. Production deploys: 0.
