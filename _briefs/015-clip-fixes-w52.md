# 015: Clip tool fixes, then 10 Orbit Rush clips for W52

**Status:** done (2026-12-12; report `_reports/2026-12-12-015-clip-fixes-w52.md`)
**Written:** 2026-12-12 by Claude (chat). Approval comes from Eugene: run this only from a prompt he pastes that says CONFIRMED.
**Eugene, 12 Dec:** wants a last push before the weekly limit resets: next week's Orbit Rush clips made now.

## Goal
Fix the four overlay problems chat found in the W51 clips, then make ten new W52 clips (EN, ES, PT-BR) with new looks, using the tool from brief 014. The game stays untouched.

## What chat saw in W51 (frames at 0, 0.8, 1.6, 2.4, 5 s and the last second, all 30 files)
1. **Hook over the play.** The hook text sits on top of a ring for part of the first 2.5 s in several clips (05 worst; also 03-ES, 04-ES, 10-PT-BR).
2. **Hook over the game-over panel.** 09-PT-BR: the hook runs across the game-over screen's text.
3. **Clipped game text at frame 0.** 05 opens mid-run with the game's "LEGENDARY!" float cut off at the left edge.
4. **Ghost text behind the end card.** The end card's background shows faded game text (scores, "LEGENDARY!", "SO CLOSE! 20"), which reads as clutter.

## Do
1. `git fetch --all`, then work on `tools/clip-pipeline`. Eugene's laptop has newer `NOTES.md`/`CLAUDE.md` than GitHub (see report 014, Needs Eugene 2); don't merge anything, only this branch.
2. **Hook placement.** Keep the hook in its top band, but give the band a solid backdrop strip (the game's own dark tone at about 85% opacity, full width) so nothing in play shows through behind the words, and choose each clip's filmed window so no ring or the orbiter is inside that band during the hook's 2.5 s (use `Game.sim` positions per frame). Add to `verify.mjs`: the hook box overlaps no ring or orbiter box in any frame it shows.
3. **No hook over game screens.** The hook never shows over the game-over, shop or pause panels: if such a panel is on screen in the first 2.5 s, move the cut, never the text. Add to the self-check.
4. **Clean frame 0.** Frame 0 has no game float (PERFECT, LEGENDARY!, Npx!, etc.) cut by the frame edge. Choose the start frame, never crop the game differently. Add to the self-check.
5. **Clean end card.** The end card background is the clip's last gameplay frame blurred and darkened enough that no game text can be read through it (or a solid studio colour). Add a check: no readable text under the end card (for example, an edge/contrast threshold in the text areas).
6. **More hook lines** in `tools/clips/strings.json` (keep the W51 ones). Use them only where true:

   | key | EN | ES | PT-BR |
   |---|---|---|---|
   | fever.3 | WATCH THE COMBO CLIMB | MIRA CÓMO SUBE EL COMBO | OLHA O COMBO SUBINDO |
   | nearmiss.2 | MISSED BY A FEW PIXELS | FALLÓ POR UNOS PÍXELES | ERROU POR POUCOS PIXELS |
   | record.2 | THE BEST SCORE JUST FELL | CAYÓ EL RÉCORD | O RECORDE CAIU |
   | onemore.2 | ONE MISS. TRY AGAIN. | UN FALLO. OTRA VEZ. | UM ERRO. DE NOVO. |
   | perfects.2 | CAN YOU TAP THIS CLEAN? | ¿PUEDES TOCAR ASÍ DE LIMPIO? | CONSEGUE TOCAR ASSIM? |

   `nearmiss.2` only on clips where the game's own "Npx!" float is on screen.
7. **Re-burn W51** with fixes 2 to 5 where it needs no refilming (`--reburn`), so the held clips 04, 05 and 09 become usable. If a W51 clip needs a new cut, refilm that clip only. Move the old W51 files to `output/clips/2026-W51/_replaced/` (don't delete).
8. **W52 plan in `clips.json`:** ten clips, the same moment mix as W51 (3 fever, 2 nearmiss, 2 record, 2 onemore, 1 perfects), new `look` combinations (skin, trail, world, sound, fx) so no W52 clip repeats a W51 skin + world pair, and hooks rotated so neighbouring clips never share a line. Run `node tools/clips/make.mjs` for W52.

## Done when
`verify.mjs` prints `SELF-CHECK: OK` for all W52 files and all re-burnt W51 files, including the new checks; `output/clips/2026-W52/` has `_upload/` (30 files), `handoff.md`, `sheet.jpg`, `manifest.json`; `git diff origin/main -- www/` is empty; `bash tools/check.sh` passes.

## Out of scope
Any change to the game (`www/`); posting, scheduling or uploading anywhere; ID and FIL; added or downloaded music; merging branches.

## Read first
`tools/clips/README.md`, `_reports/2026-12-12-014-marketing-clips.md`.

## Housekeeping
Branch `tools/clip-pipeline`. Commit, then push this branch when done (Eugene's standing yes for build briefs pushing their own branch; never `main`, no PR, no merge). Time box: about 120 minutes; past it, commit what works, report where it got to, push, stop. Two strikes and stop. Don't start another session, helper agent or scheduled task, and don't write new briefs. If you run in the cloud, put `_upload/`, `handoff.md`, `sheet.jpg` and `manifest.json` for both weeks where Eugene can download them, and say so. Report in `_reports/` (Done, Blocked, Needs Eugene as yes/no with a recommendation, Playbook, files changed, run time, production deploys: 0). Mark this brief done; update `NOTES.md`.
