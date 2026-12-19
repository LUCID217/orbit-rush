# Home lobby (2026-12-20, branch or/menu from art/rendered-orbit-slice cc882ef)

## Done
- Home screen recomposed as a lobby: crest + tagline; one glass performance strip (Best, Streak, Coins, Level + XP bar);
  hero showcase (rendered frame + rail from `assets/hero/`, equipped orb floating in it: painted look, classic crystal or
  the shop skin's gem; gentle bob, pauses after `CONFIG.HOME_HERO_IDLE_MS` untouched, off in low FX / reduced motion);
  rewards row (daily gift chip, glows "Gift ready!" when ready; mission chip with the nearest mission's progress);
  rebirth (unchanged, only when available); one PLAY; nav row Looks (highlighted) · Shop · Missions · Settings.
- Settings sheet: sound, music, effects, language, privacy & ad options (still shown only where required).
  Missions sheet: the full missions list. Sheets: Escape / tap outside / Close / Android back close them, focus
  moves in, Tab stays inside, focus returns to the opener.
- First run (no best): Best shows "—" and a line "Land your first ring to set a best".
- Wide landscape (>= 900 px, 4:3 or wider): hero on the left, lobby column on the right.
- Space on a focused menu button presses that button (the game's Space handler no longer swallows it in the menu).
- New STR keys in all five languages: settings, missions, close, set_sound, set_music, set_fx, set_lang, home_first,
  home_mdone, gift_chip_ready. New gear icon. No gameplay, save, ads or billing change.
- `tools/test-layout.mjs`: also checks the Settings sheet at every size/language, plus keyboard checks (Tab order,
  Space/Enter, Escape, focus trap/return).

## Tests (run individually; full check.sh not run: shared 2-CPU box)
check.mjs OK, test-layout OK (incl. new sheet + keyboard checks), test-looks OK, test-ads OK, test-web-ads OK,
test-billing OK, test-revive OK, test-shot OK, test-save OK, test-resume OK, test-render OK, test-super OK, test-hero OK.
test-look: FAIL on its frame-time checks, the same on the base commit (load average 15-17 during the run;
idle-cap check flips pass/fail run to run on both). Rerun on a quiet machine.

## Shots
`_reports/shots/or-home.jpg` (412x915, 360x740, 320x568 with banner space, 1366x768; home, Settings, Missions, first run).

## Needs Eugene
- None blocking. Play the home on a phone: is the hero ring the right size, and is Looks prominent enough?

## Playbook
- Layout tests should open every sheet/dialog on a screen (hidden buttons are skipped by visibility checks).
