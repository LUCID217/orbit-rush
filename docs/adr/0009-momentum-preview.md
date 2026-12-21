# 0009 · Earned RUSH preview

22 December 2026 · Proposed for playtesting

Test whether first-lap rewards make the one-tap game more compelling while still letting cautious players wait. Keep ADR 0008 available as a control on the preview with `?classic=1`. Daily always uses the same RUSH rules, with no coach.

A full revolution is the absolute angle travelled since capture, even after a flip. Measure the lap at release. Outside the opening lesson, a first-lap Perfect adds three segments, any other first-lap landing adds two, a second-lap landing adds one and later landings add none. Stored charge lasts until a miss or activation.

Nine segments start RUSH on the next orbit. Each first-lap landing keeps it going and pays double, including plain hits. Orbit speed increases 14%. The gold catch rim adds four world units to the outer target and leaves the Perfect zone unchanged. Every shot follows its actual tangent. The first full revolution without release ends RUSH, with no loss of life. A miss clears momentum even when a shield catches it. Reviving never restores charge.

## Opening lesson

On ordinary Play, a best below nine points at run start enables the lesson. Nine points is the score from three consecutive opening Perfects. This gives a player who lands two Perfects another chance next run. It is a proxy for experience. A player who scores nine without seeing RUSH can still graduate.

Show three slots until the first activation or the fifth landing. Each successful landing in this stretch fills one slot regardless of lap or accuracy. A shielded miss clears all three slots. The score and Perfect count always reflect the real shot. Once RUSH starts, normal RUSH rules apply and the three-slot lesson cannot return that run.

Keep the first five static targets closer to the centre of the approach and taper the slowdown across them, even in RUSH. Only the opening planet has a fixed green arc. The live cue uses the same shot prediction as the indicator. Pausing and hit-stop freeze the lap clock. The preview adds no persisted fields. The preview switch `?lesson=1` keeps the guide available on every ordinary run. Classic takes precedence over the lesson. Daily ignores both switches.

## Journey

Change scenery at 10, 25, 50, 75 and 100 landings. After the opening lesson, show the next destination and progress towards it. Count successful landings so the distance stays consistent across different combos and multipliers. Preserve the chosen background. Bake the six illustrations once with a separate seed. Reduced motion skips the drifting and the crossfade.

## Before any production change

Test with fresh and returning players. Compare first landing, voluntary replays and RUSH duration. Check the extra score's effect on XP and coins, since those still follow points. All preview variants share browser storage. Use separate browser profiles for independent scores. Retire the preview switches or isolate records before release.
