#!/usr/bin/env node
// iPhone sound (23 Dec 2026): Safari reports its own sound state "interrupted" after a call or the lock screen. The next
// sound resumes it. Every other state behaves as before: suspended resumes, running is never touched, mute stays silent.
// Usage: node tools/test-iphone-sound.mjs [path/to/index.html]   (exit 1 on failure)
import { boot } from "./boot-game.mjs";
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const g = boot(new Map(), { file: process.argv[2] });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const resumes = (state, muted = false) => {
  const ctx = { state, n: 0, resume() { this.n++; return Promise.resolve(); } };
  g.ctx.__fake = ctx;
  g.run(`S.muted=${muted}; Audio2.ctx=globalThis.__fake; Audio2.ensure();`);
  return ctx.n;
};
ok(resumes("interrupted") === 1, "interrupted (iPhone) resumes");
ok(resumes("suspended") === 1, "suspended (every browser) resumes once, as before");
ok(resumes("running") === 0, "running is never touched");
ok(resumes("interrupted", true) === 0, "muted stays silent");
process.exit(fails ? 1 : 0);
