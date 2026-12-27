# 0009 · Earned RUSH

22 December 2026 · Accepted for release 23 December 2026 (Eugene: "latest versions"). The `?classic=1` and `?lesson=1` switches work only in tests and on deploy previews.

Test whether first-lap rewards make the one-tap game more compelling while still letting cautious players wait. Keep ADR 0008 available as a control on the preview with `?classic=1`. Daily always uses the same RUSH rules, with no coach.

A full revolution is the absolute angle travelled since capture, even after a flip. Measure the lap at release. Outside the opening lesson, a first-lap Perfect adds three segments, any other first-lap landing adds two, a second-lap landing adds one and later landings add none. Stored charge lasts until a miss or activation.

Nine segments start RUSH on the next orbit. A miss clears momentum even when a shield catches it. Reviving never restores charge.

## Gold auto-lock

Keep the reward from ADR 0008. Earning RUSH starts a burst of three to eight guaranteed hits. A separate random stream seeded at run start chooses the length, so a lock cannot change upcoming planets. The same Daily seed reproduces the same sequence of reward lengths.

The shooter turns gold and a dotted line points to the next planet. Each release tracks its centre through the ordinary flight simulation, including when the target moves. Waiting costs nothing. Each landing consumes one lock, counts as a Perfect and pays twice the held combo. Orbit speed increases by 14% while locked. No locked hit raises the combo tier or charges another RUSH. After the final landing, the meter empties and manual aim returns.

## Opening lesson

On ordinary Play, a best below nine points at run start enables the lesson. Nine points is the score from three consecutive opening Perfects. This gives a player who lands two Perfects another chance next run. It is a proxy for experience. A player who scores nine without seeing RUSH can still graduate.

Show three slots until the first activation or the fifth landing. Each successful landing in this stretch fills one slot regardless of lap or accuracy. A shielded miss clears all three slots. The score and Perfect count always reflect the real shot. Once RUSH starts, normal RUSH rules apply and the three-slot lesson cannot return that run.

Keep the early manual targets closer to the centre of the approach and taper the slowdown until RUSH activates or the fifth landing. During RUSH, show the gold countdown in place of the green timing cue. Only the opening planet has a fixed green arc. The live cue uses the same shot prediction as the indicator. Pausing and hit-stop freeze the lap clock. The preview adds no persisted fields. The preview switch `?lesson=1` keeps the guide available on every ordinary run. Classic takes precedence over the lesson. Daily ignores both switches.

## Journey

Change scenery at 10, 25, 50, 75 and 100 landings. Each crossing gets a numbered arrival title in the score area for 2.6 seconds. Keep the score, combo, release cue and RUSH countdown visible. After the lesson, show the current zone above the remaining distance to the next one. At ring 35 the player is in Crimson Nebula, with 15 landings to Frozen Expanse. Render each zone using a translucent sky and distant planet over the selected world. Bake the six scenes at startup from independent seeds. Reduced motion skips the drift and crossfade.

Add ETS and the zone reached to the picture card when a player chooses Share. Sharing stays optional. Keep the challenge link and Daily format.

## Cruise playtest

Keep the standard and Daily difficulty curves. Cruise is a separate unranked option with unlimited returns to the same planet. Manual orbit speed tops out at 2.1 rad/s, target movement at 1.25 rad/s and radius stays at least 44 world units. Keep flips and gold RUSH. A miss still breaks the charge. Pause offers Restart or Home. Restart keeps Cruise, Home exits it.

Cruise has no saved checkpoint, best, coins, XP, mission credit or counted Daily try. The explainer states the reward rules before the player starts. The score is local to the current run. These are playtest defaults.

## Before any production change

Test with fresh and returning players. Compare first landing, voluntary replays and RUSH duration. Check the extra score's effect on XP and coins, since those still follow points. All preview variants share browser storage. Use separate browser profiles for independent scores. Retire the preview switches or isolate records before release.
