// A real miss, seen clearly (passes outside the drawn ring), the game's own free save, then three PERFECTs into RUSH. node findsave.mjs <minutes> <out>
import fs from "node:fs"; import { start, clone, frame, tap, predict } from "./sim.mjs";
const t1 = Date.now() + process.argv[2] * 60000; let R = 1; const rnd = () => { R = (Math.imul(R, 1664525) + 1013904223) >>> 0; return R / 4294967296; }, pick = l => l[Math.floor(rnd() * l.length)];
function opts(s0, lo, hi, want) { const s = clone(s0), r = []; for (let w = 0; w <= hi; w++) { if (w >= lo) { const p = s.sl > 0 ? { res: "perfect" } : predict(s); if (want(p)) r.push({ w, p, s: clone(s) }); } frame(s); } return r; }
function shoot(o) { const s = clone(o.s), k = s.k; tap(s); while (!s.out) { frame(s); if (s.k - k > 200) return null; } return { s, k, o: s.out, f: s.k }; }
const C = { pre: 0, shots: 0, saves: 0, rush: 0 }; const res = []; let seed = 1;
for (; Date.now() < t1; seed++) { R = seed * 7919 + 5; let top = null;
  for (let pre = 0; pre < 8; pre++) { let s = start(seed), T = [], n = 4 + Math.floor(rnd() * 5), ok = true;
    while (s.rings < n) { const l = opts(s, s.sl > 0 ? 16 : 10, 240, p => p.res !== "miss" && p.res !== "far"); if (!l.length) { ok = false; break; } const h = shoot(pick(l.slice(0, 40))); if (!h || h.o.t !== "land") { ok = false; break; } T.push(h.k); s = h.s; } if (!ok || s.sl > 0) continue;
    C.pre++; const l = opts(s, 10, 200, p => p.res === "miss" && p.miss > 24 && p.miss < 36).filter(o => Math.abs(Math.cos(o.s.d.angle)) > .93); 
    C.shots += l.length; for (const o of l.filter(() => rnd() < .5)) { const h = shoot(o); if (!h || h.o.t !== "save") continue; C.saves++; const base = h.f - 74;   // SAVED! at about 1.25 s once the flight is slowed
      for (let m = 0; m < 60; m++) { let z = h.s, t3 = [...T, h.k], ev = [{ f: h.f, x: "SAVE" + h.o.m.toFixed(0) }];
        for (let i = 0; i < 12; i++) { const inS = z.sl > 0, q = opts(z, inS ? 16 : 14, inS ? 28 : 80, inS ? () => true : p => p.res === "perfect"); if (!q.length) break; const g = shoot(pick(q)); if (!g || g.f - base > 350) break; t3.push(g.k); ev.push({ f: g.f, x: "P" + g.o.n + (g.o.rush ? "R" + g.o.rush : "") + (g.o.end ? "E" : ""), R: g.o.rush, E: g.o.end, n: g.o.n }); z = g.s; }
        const r = ev.find(e => e.R); if (r) C.rush++; if (!r || ev[ev.length - 1].f - base < 270) continue; let sc = 0, p = h.f; for (const e of ev.slice(1)) { const g = e.f - p; p = e.f; sc -= g < 35 ? (35 - g) * .12 : g > 50 ? (g - 50) * .07 : 0; } if (ev.some(e => e.n === 10 && e.f > r.f)) sc += 2; if (ev.some(e => e.E)) sc += 1; sc -= (r.f - base) / 100;
        if (!top || sc > top.sc) top = { seed, sc, base, save: h.f, tapF: h.k, miss: h.o.m, taps: t3, ev: ev.map(e => [e.f - base, e.x]) }; } } }
  if (top) { res.push(top); fs.appendFileSync(process.argv[3], JSON.stringify(top) + "\n"); } }
res.sort((a, b) => b.sc - a.sc); console.log("seeds", seed, "found", res.length, C); for (const t of res.slice(0, 6)) console.log(t.seed, t.sc.toFixed(2), "miss", t.miss.toFixed(1), "flight", t.save - t.tapF, "frame", t.save, JSON.stringify(t.ev));
if (res[0]) fs.writeFileSync("/home/claude/or-next/savetop.jsonl", JSON.stringify(res[0]));
