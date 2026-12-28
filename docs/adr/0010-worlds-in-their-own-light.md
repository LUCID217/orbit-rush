# 0010 · Worlds in their own light

28 December 2026 · Accepted (Eugene: "This is definitely the direction that we should be pushing in").

During a run the game drew a near-black layer over every world and drained its colour, so all 17 painted worlds played at the same dark 24 to 30 out of 100. That layer is gone. Each world shows in its own full colours, still outer space, and the things in play light it.

- **Lamps.** The orbited ring, the target ring, the orb and each landing throw light in their own colour. Only the clouds and planets behind them catch it, so empty space stays dark. RUSH and SUPER lift the whole sky in gold, then let it fall.
- **Zones** (ADR 0009) colour the top of the sky, where their planet hangs, and leave the lower half to the world. Planets have a sunlit side and a bright rim.
- **Readability.** A soft dark pool sits behind each ring. Praise words have a darker edge and a paler face. Big words never run off the screen.
- **Cost.** The sky is its own layer and is redrawn in steps, not every frame. The light is a 180 px wide layer that the browser's compositor adds to the sky. Nothing copies the full screen each frame. The lowest tiers and FX: LO switch the light layer off and keep the bright world.
- **Deep Space** in the shop worlds stays dark on purpose, for night play.

Draw only: hit zones, odds, scores, prices and saves are unchanged (`tools/test-replay.mjs`). Don't bring back a full-screen dark layer; darken locally behind what must be read.
