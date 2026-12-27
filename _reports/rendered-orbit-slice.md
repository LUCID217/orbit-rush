# Rendered Orbit Rush slice • 20 Dec 2026

## Done
Cycles frame, rail and Classic orb, exported as three transparent WebPs. Violet Gold uses the new housing, a fixed-radius luminous rail, a hollow Perfect indicator and a quieter playfield. The default tilt follows the approved test URL at 32 degrees on this branch. Use ?tilt=40 for the previous tilt. Top view and other worlds use the existing procedural rings. Shooting, scoring, saves, unlocks and level progression are unchanged.

## Checks
The Node portion of bash tools/check.sh passed, including the new size, alpha, load failure, retry and dimension tests. Playwright was omitted on the Node run because the installed Chromium launcher has no browser binary. The layout, frame budget and browser picker portions are unverified. A separate local Skia Canvas run drew the game from its existing test harness at 360x740, 412x915, 768x1024 and 1363x936. A predicted Perfect scored 2 on each. These are simulated layouts.

## Needs device checks
Inspect first load and a fast retry with the default pair, the lowest FX setting, switching worlds, and the tightest spawns on mobile Safari and Android Chrome. Near-touching rings remain possible. No spacing or scoring changes in this branch.

## Playbook
Use separate visual layers wherever geometry changes independently of the frame. The source camera is orthographic with width 2.22. The frame and blue rail are centred at unit radius. Cancel the baked vertical foreshortening once before applying the game's projected ellipse.
