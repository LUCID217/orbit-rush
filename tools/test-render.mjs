#!/usr/bin/env node
// Brief 009: no per-frame allocation of canvas gradients (CODING_STANDARDS).
// Renders 300 frames of a run with FEVER on against a counting canvas stub and
// asserts the background and FEVER gradients are built once, then rebuilt only
// when the world (bg), trail colour or screen size changes.
// Usage: node tools/test-render.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

const g = boot(new Map(), { seed: 5 });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const { Game, S, CONFIG } = g;

let made = 0;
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
Game.ctx = counting();
S.lowFX = false;
Game.startRun();
Game.combo = CONFIG.JUICE_FEVER_COMBO;            // FEVER on: its glow is drawn every frame
const frames = n => { for (let i = 0; i < n; i++) { Game.time += 1 / 60; Game.render(); } };

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

frames(300);
ok(made <= 2, `300 frames with FEVER built ${made} gradient(s) (want ≤ 2: background + FEVER, once each)`);
const before = made;
S.equip.bg = S.equip.bg === 0 ? 1 : 0; frames(10);
ok(made === before + 1, "changing the world rebuilds the background gradient once");
const before2 = made;
Game.vh += 50; frames(10);
ok(made === before2 + 2, "a screen-size change rebuilds both once");

console.log(fails ? "RENDER TEST: FAIL" : "RENDER TEST: OK");
process.exit(fails ? 1 : 0);
