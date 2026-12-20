#!/usr/bin/env node
// Brief 009 (updated 2026-12-18 for the premium look): no per-frame allocation
// of canvas gradients or canvases (CODING_STANDARDS, ETS performance standard).
// Renders a run with FEVER on against a counting canvas stub — on the game
// canvas AND on every offscreen canvas the Look layer bakes into — and asserts:
//   · after the first frame (warm-up), 300 more frames build no gradient and no canvas
//   · changing the world rebakes the backdrop on the next frame only, then nothing
//   · a screen-size change rebuilds on the next frame only, then nothing
// Usage: node tools/test-render.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

const g = boot(new Map(), { seed: 5 });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const { Game, S, CONFIG } = g;

let made = 0, canvases = 0;
const counting = () => {
  const store = {};
  const fn = function () { return counting(); };
  return new Proxy(fn, {
    get(t, k) {
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => { made++; return { addColorStop() {} }; };
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === "then") return undefined;
      if (k in store) return store[k];
      return (store[k] = counting());
    },
    set(t, k, v) { store[k] = v; return true; },
  });
};
// offscreen canvases (Look's baked sprites) get counting contexts too
g.ctx.document.createElement = tag => {
  if (tag !== "canvas") return counting();
  canvases++;
  return { width: 0, height: 0, getContext: () => counting() };
};
Game.ctx = counting();
S.lowFX = false;
// re-bake every Look sprite on counting canvases (as at boot), so a sprite
// first baked mid-run would show up below as a per-frame allocation
g.run("Look.bg=null; for (const c of [Look.glowCache, Look.hazeCache, Look.innerCache, Look.orbCache]) c.clear(); Look.goldGrad=null; Look.warm();");
Game.startRun();
Game.combo = CONFIG.JUICE_FEVER_COMBO;            // FEVER on: its glow is drawn every frame
const frames = n => { for (let i = 0; i < n; i++) { Game.time += 1 / 60; Game.update(1 / 60); Game.render(); } };

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

frames(1);
let m0 = made, c0 = canvases;
frames(300);
ok(made === m0 && canvases === c0, `300 frames with FEVER after warm-up built ${made - m0} gradient(s), ${canvases - c0} canvas(es) (want 0)`);

S.equip.bg = S.equip.bg === 0 ? 1 : 0;
frames(1);
ok(made > m0, "changing the world rebakes the backdrop");
m0 = made; c0 = canvases; frames(10);
ok(made === m0 && canvases === c0, "…once: nothing more over the next 10 frames");

Game.vh += 50; frames(1);
ok(made > m0, "a screen-size change rebuilds the backdrop and FEVER glow");
m0 = made; c0 = canvases; frames(10);
ok(made === m0 && canvases === c0, "…once: nothing more over the next 10 frames");

console.log(fails ? "RENDER TEST: FAIL" : "RENDER TEST: OK");
process.exit(fails ? 1 : 0);
