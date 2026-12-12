# 014: Marketing clips: 10 Orbit Rush clips (W51)

**Status:** done (2026-12-12; report `_reports/2026-12-12-014-marketing-clips.md`)
**Written:** 2026-12-12 by Claude (chat). Approval comes from Eugene: run this only from a prompt he pastes that says CONFIRMED.
**Eugene, 12 Dec:** "lets batch 10 orbit rush clips now there tons of shapes colours and noises to choose from so it shouldnt be an issue to have 10 unique clips for it". Orbit Rush is back in the ETS posting schedule (one LATAM slot a day on every platform), and there are no clip files for it.

## Goal
Ten different short vertical clips of real Orbit Rush gameplay, each in EN, ES and PT-BR, with the ETS call to action, ready for the weekly social batch. Real gameplay only: a scripted player plays the real game; nothing is staged, edited into the game or faked.

## Do
1. **Branch** `tools/clip-pipeline` from `main`. Add `output/` to `.gitignore`.
2. **Tooling in this repo.** Build `tools/clips/` here. You may read Monster Fusion Tycoon's clip tool for the approach (`../Monster Fusion Tycoon/tools/clips/`: `overlay.html`, `overlays.mjs`, `burn.mjs`, `verify.mjs`, `strings.json`, `README.md`) and copy what fits into this folder. Never write, run jobs or put output in the Monster Fusion Tycoon folder.
3. **What gets filmed: the live game.** Serve `www/` from a clean checkout of `origin/main` (a `git worktree` under `output/`, or a temp folder outside the repo), because `main` is what players get. Playwright, a fresh browser context per clip, `?lang=en|es|pt-br`, the web build (ads and purchases hide themselves there). Record at 1080×1920 (390 CSS px wide × device scale), 30 fps.
4. **Sound is the game's own.** Orbit Rush's music builds with the combo; that is the sound of these clips. Record the game's real Web Audio output (for example a `MediaStreamAudioDestinationNode` tapped from the game's `AudioContext` plus `MediaRecorder`, kept in sync with the video). No added music, no downloaded audio. If the game's audio can't be captured in sync after two attempts, stop and report; don't make silent clips.
5. **The player is a script, the game is untouched.** Tap through the game's own input (pointer or keyboard). The script may read game state to choose when to tap (the traffic light, `predictRelease()`), but must never change `www/`, `CONFIG`, odds, scores or saves beyond what a player could reach. A test save may start with coins and cosmetics a player can unlock in the shop; never anything that isn't in the game. `git diff origin/main -- www/` must be empty at the end.
6. **Ten clips, all different.** Each clip is one moment and one skin (the 8 shop shapes, and any colours or themes the game really has: find them in `CONFIG` and the shop). No two clips share the same moment and skin. Moments, aiming for:
   - `fever` ×3: a perfect streak building into FEVER with the music rising, ending on the payoff;
   - `nearmiss` ×2: a real close call (the game's own "Npx!" float), from real play;
   - `record` ×2: a run that beats the save's best, ending on the game's own new-best moment;
   - `onemore` ×2: a death, an instant restart, then a better run;
   - `perfects` ×1: a clean chain of perfect taps on moving rings.
   If a moment can't be reached honestly in a few minutes of scripted play, swap it for another moment from the list and say so in the hand-off.
7. **Shape of each clip** (same rules as MFT's clips, see `ets-creative`):
   - 10 to 15 s; frame 0 is already gameplay in motion (no menu, logo, consent or loading frame); the first payoff by about 2 s;
   - no speed-up (the music is the point): cut waits instead;
   - hook line from frame 0 for 2.5 s; "PLAY FREE" pill from about 2 s, never covering the score, combo or the orbiter's path; end card for the last 1.5 s with the Orbit Rush name and "by Ebon Tide Studios", then "link in bio" and the sub line;
   - loopable ending where it fits.
8. **Strings** in `tools/clips/strings.json`. Pill, bio line and sub line from the ETS table: EN `PLAY FREE` / `link in bio` / `in your browser · no download`; ES `JUEGA GRATIS` / `enlace en el perfil` / `en tu navegador · sin descargas`; PT-BR `JOGUE GRÁTIS` / `link na bio` / `no navegador · sem download`. Hook lines (one per clip, rotate within a moment, and only on clips where they're true):

   | key | EN | ES | PT-BR |
   |---|---|---|---|
   | fever.1 | WAIT FOR THE MUSIC TO BUILD | ESPERA A QUE SUBA LA MÚSICA | ESPERA A MÚSICA CRESCER |
   | fever.2 | HOW LONG CAN THE STREAK LAST? | ¿CUÁNTO DURA LA RACHA? | ATÉ ONDE VAI A SEQUÊNCIA? |
   | nearmiss.1 | THAT WAS SO CLOSE | ¡ESTUVO CERCA! | FOI POR POUCO! |
   | record.1 | NEW BEST. ONE MORE RUN? | NUEVO RÉCORD. ¿OTRA PARTIDA? | NOVO RECORDE. MAIS UMA? |
   | onemore.1 | JUST ONE MORE RUN | SOLO UNA PARTIDA MÁS | SÓ MAIS UMA PARTIDA |
   | perfects.1 | ONE TAP. PERFECT TIMING. | UN TOQUE. TIEMPO PERFECTO. | UM TOQUE. NO TEMPO CERTO. |

   In-game text in each language version comes from the game itself (`?lang=`).
9. **Output** in `output/clips/2026-W51/` (gitignored), the same layout as MFT: `<id>/_master-no-text.mp4`, `<id>/<id>_EN.mp4`, `_ES`, `_PT-BR`, `cover.jpg`, `strip.jpg` (EN at 0, 1, 2, 5, 8 s); `_upload/` with the 30 language files flat; `manifest.json`; `sheet.jpg`; `handoff.md` with the `ets-creative` hand-off table (one row per clip: id, moment, skin, hook key, length, real-gameplay check, CTA present, anything unchecked). Ids: `or-2026-W51-<nn>-<moment>`.
10. **Self-check** (a `verify` step that fails loudly): every file 1080×1920, 30 fps, H.264, 10 to 15 s; audio present and not silent in every file (mean volume above -40 dB); frame 0 shows gameplay with the orbiter visible; hook fits its box at the set size in all three languages; pill box never overlaps the score/combo HUD; end card present; no two clips share moment + skin; `www/` unchanged against `origin/main`.

## Done when
The clip tool ends with `SELF-CHECK: OK` on all 30 language files plus 10 masters, `handoff.md` and `sheet.jpg` are written, `git diff origin/main -- www/` is empty, and `bash tools/check.sh` passes.

## Out of scope
Any change to the game (`www/`); posting or scheduling; ID and FIL versions; added or downloaded music; store builds.

## Read first
`CLAUDE.md`, `GLOSSARY.md`, the `CONFIG` and shop/skin sections of `www/index.html` (use the section banners), and MFT's `tools/clips/README.md` for the approach.

## Housekeeping
Branch `tools/clip-pipeline`. Commit, then push this branch when done (Eugene's standing yes for build briefs pushing their own branch, 10 Dec 2026; never `main`, no PR, no merge). Time box: about 120 minutes (this builds the tool and makes the clips); past it, commit what works, report where it got to, push, stop. Two strikes and stop. Don't start another session, helper agent or scheduled task, and don't write new briefs. Report in `_reports/` (Done, Blocked, Needs Eugene as yes/no with a recommendation, Playbook, files changed, run time, production deploys: 0). Mark this brief done; update `NOTES.md` and the milestone line in `CLAUDE.md`.
