# Game over sequence + Daily Orbit + share card (2026-12-20, branch or/gameover-daily)

## Done
- **Game over:** the near-miss slow-mo and crystal shatter are unchanged. After a miss a **ghost marker** shows where a release would have landed: a dashed orb on the orbit (green = PERFECT, amber = a landing), its flight line and "release here". `Game.ghostRelease()` flies the shot again from the same orbit at release times either side of the real one, through `launchFlight`/`flightStep`/`classifyShot`. It reads the run and never writes to it. It does a coarse pass and then a fine one, about 1.4 ms in the worst case. The slow-mo lasts at least `GHOST_DYING_S` (0.95 s) when a ghost is shown. The **breakdown** (best combo with its tier, perfects/landings, XP and coins, level bar, missions, next unlock) reveals one row after another (`OVER_STEP_MS`). A tap skips it, and the next tap replays. Space and Enter always replay at once, and so does the button. The first-run wording is unchanged.
- **Daily Orbit:** a "Daily" chip in the home rewards row opens a sheet. The sheet shows the date, the rules, PLAY DAILY or PRACTICE, and today's result with Share.
  - Everyone gets the same rings for a **UTC day** (chosen over a fixed zone so the whole world shares one day; it rolls over at 10–11 am in Melbourne).
  - The seed comes from the day number (`Daily.seed`). Rings come from their own stream `DayRng`, so how someone plays (SUPER rolls, edge landings, revives) never changes what they're dealt. Difficulty is fixed at `DAILY_LEVEL` 1, and rings are laid out in the 480-wide design frame and centred, so every screen width gets the same rings.
  - The day comes from `RewardClock` (the host's HTTP Date on the web, as the gift uses). In the app it is the device clock with a moved-back guard, same as the gift.
  - **One counted try a day.** It is used the moment it starts and pays like a normal run.
  - **Replays are PRACTICE:** no coins, XP or missions, marked on the HUD and game over.
  - No continues in a daily (ad or coins).
  - A daily never touches the normal best or last-run marker.
- **Share:** the Share button on game over (any run) and in the Daily sheet. It uses `navigator.share`, with a 1080×1350 PNG card (crest, date, score, combo tier, perfects, over the worn world) where files can be shared. Otherwise it copies the text and shows a "Copied!" toast. The link is the page address + `?daily=YYYYMMDD`. That link opens that day's sheet: today's open try is counted, a past day is practice, and a bad or future date opens today.
- **Save:** additive key `daily:{day,t,score,combo,perf,rings,best}`, cleaned on load by `cleanDaily()`, with a safe default. There is no schema bump. main ignores the key and keeps it on rollback (test-save).
- **Words:** in 5 languages through `tr()`. Web ads stay off. The only network call is the existing date check.

## Tests
- `tools/test-daily.mjs` (node):
  - Same day = same rings at FX hi/lo, at 360, 480 and 1366 widths, at level 1 and 60, with different play styles and forced SUPER. The next day differs.
  - Normal runs deal exactly what d37b512 dealt.
  - Moving the device clock ±days and reloading never reopens a used day; the host's next day does.
  - One counted try. Practice pays 0 coins, XP and missions. No continues. Replay stays on the day.
  - The share text in 5 languages, and that the app has no link.
  - `?daily=` links for a past, today, future or bad date.
  - The ghost never changes a score and its release lands as marked (20/20).
- `tools/test-gameover-daily.mjs` (Chromium over http):
  - The chip at 360, 412 and 1366.
  - Sheet → counted try → ghost → breakdown → tap skip → tap / Enter / Space replay as practice.
  - Share copies the text and shows a toast. The PNG card draws.
  - A link for yesterday opens it as practice.
  - No console errors.
- Both tests are added to `check.sh`. `test-save` now allows the new `daily` key.
- Green: check.mjs, revive, save, shot, ads, render, billing, resume, super, audit, guards, web-progress, looks, hero, tabs, performance, web-ads, layout (all 5 languages × 4 sizes), daily, gameover-daily.
- `test-look`'s frame-time p95 check fails on and off under the 4-helper load. It fails on the base too and passed on a rerun (known, NOTES).
- The full `check.sh` was not run (lane rule).
- Shots: `_reports/shots/or-gameover-daily.jpg`.

## Needs Eugene
- E1 (yes/no): set `CONFIG.DAILY_SHARE_URL` to the public Orbit Rush address? Recommend yes before the Play build. On the web, links use the page's own address. In the app the link is left out until this is set.
- E2 (yes/no): practice pays nothing (it stops anyone farming a sequence they can learn). Recommend keeping this.
- E3 (yes/no): play one daily on the S24: check the ghost is readable in 0.95 s and the breakdown pace (`OVER_STEP_MS` 230).

## Playbook
- Seeded daily modes: keep the shared ring stream (`DayRng`) apart from rolls that depend on play, fix difficulty and the layout frame, and test "same rings" across FX, width, level and play style. Otherwise "same rings for everyone" quietly breaks.
