// Finds runs whose landings fall ON THE BEAT of the game's own 128 BPM run track (no cut, no retiming needed), for two shapes:
//   node findbeat.mjs pixel  <seedFrom> <seedTo> <minutes> <out.jsonl>   a rim catch (inside the edge by < 1 px) that starts RUSH, a climb, second RUSH on a new zone
//   node findbeat.mjs listen <seedFrom> <seedTo> <minutes> <out.jsonl>   from landing 1: build, short RUSH, full music, long second RUSH on the new zone
// Only a finder (sim.mjs): mkbeat.mjs plays the finds in the real game and refuses any that differ.
import fs from "node:fs"; import { start, clone, frame, tap, predict } from "./sim.mjs";
const [shape, a, b, mins, out] = process.argv.slice(2), t1 = Date.now() + mins * 60000;
export const pos = f => (f - 8.16) / 7.03125;                      // sixteenth notes since the run track began, at script frame f (measured on d64b008)
const off = (f, g) => { const p = pos(f) / g; return Math.abs(p - Math.round(p)) * g * 7.03125; };   // frames away from the nearest multiple of g sixteenths
const N = [0, 0, 0, 0, 0]; let R = 1; const rnd = () => { R = (Math.imul(R, 1664525) + 1013904223) >>> 0; return R / 4294967296; }, pick = l => l[Math.floor(rnd() * l.length)];
function shoot(s0) { const s = clone(s0), k = s.k; tap(s); while (!s.out) { frame(s); if (s.k - k > 200) return null; } return { s, tapK: k, o: s.out, f: s.k }; }
// every tap from here with a wait of lo..hi frames, landed; keep those that pass
function shots(s0, lo, hi, want) { const s = clone(s0), r = []; for (let w = 0; w <= hi && !s.dead; w++) { if (w >= lo) { const p = s.sl > 0 ? { res: "perfect" } : predict(s); if (p.res !== "far") { const pre = want.pre(p, s); if (pre) { const h = shoot(s); if (h && want.post(h)) r.push(h); } } } frame(s); } return r; }
const P = p => p.res === "perfect", first = s => s.lap < 6.2;
const thin = l => { const m = new Map(); for (const h of l) { const g = Math.round(pos(h.f)); const e = Math.abs(pos(h.f) - g); if (!m.has(g) || m.get(g)[0] > e) m.set(g, [e, h]); } return [...m.values()].map(x => x[1]); };
const evs = l => l.map(h => ({ f: h.f, tap: h.tapK, t: h.o.t, n: h.o.n, perf: h.o.perf, inS: h.o.inS, rush: h.o.rush, end: h.o.end, combo: h.o.combo, tier: h.o.tier, score: h.o.score, edge: h.o.edge, m: h.o.m, p: +pos(h.f).toFixed(2) }));
function rushRide(s0, n, gaps) {      // n free landings, each on a chosen beat
  let s = s0, l = []; for (let i = 0; i < n; i++) { const at = Math.round(pos(s.k)) + gaps[i % gaps.length]; let c = shots(s, 8, 60, { pre: () => true, post: h => Math.abs(pos(h.f) - at) * 7.03 < 1.6 }); if (!c.length) return null; const h = c.sort((x, y) => Math.abs(pos(x.f) - at) - Math.abs(pos(y.f) - at))[0]; l.push(h); s = h.s; } return l;
}
function climb(s, n, lo, hi, tol, last, acc = []) {   // n first-lap PERFECTs on eighth notes; the last one passes `last`
  if (!n) return acc; const c = thin(shots(s, lo, hi, { pre: (p, q) => P(p) && first(q), post: h => h.o.t === "land" && h.o.perf && off(h.f, 2) < tol && (n > 1 || last(h)) })).filter(h => h.f - s.k >= 34);
  for (const h of c.sort(() => rnd() - .5).slice(0, 4)) { const r = climb(h.s, n - 1, lo, hi, tol, last, [...acc, h]); if (r) return r; } return null;
}
const save = r => fs.appendFileSync(out, JSON.stringify(r) + "\n"); let found = 0, seed = +a;
function gapsOf(l) { return l.slice(1).map((h, i) => h.f - l[i].f); }
for (; seed <= +b && Date.now() < t1; seed++) {
  R = seed * 7919 + 1; let best = null;
  if (shape === "pixel") for (const Z of [10, 25]) for (let pre = 0; pre < (Z === 10 ? 60 : 12); pre++) {
    let s = start(seed), taps = [], hist = [];
    while (s.rings < Z - 5) {
      if (s.sl === 0 && s.mom >= 7 && s.rings >= 2) {
        const rim = shots(s, 10, 70, { pre: p => p.res === "hit" && p.edge < 1.2, post: h => h.o.t === "land" && !h.o.perf && h.o.edge < 1.0 && h.o.rush && off(h.f, 4) < 2.2 && h.o.n + h.o.rush + 3 === Z });
        for (const r of rim) for (const g of [[4], [6, 6, 4], [6, 4], [4, 4, 6]]) {
          const ride = rushRide(r.s, r.o.rush, g); if (!ride) continue; const e = ride[ride.length - 1];
          const up = climb(e.s, 3, 14, 60, 2.2, h => h.o.rush >= 3 && off(h.f, 4) < 2.2); if (!up) continue;
          const z = up[2], n2 = Math.min(6, z.o.rush), r2 = rushRide(z.s, n2, [4]); if (!r2) continue; const all = [r, ...ride, ...up, ...r2], G = gapsOf(all); 
          const sc = -Math.max(...G) * .1 - (off(r.f, 16) < 2.5 ? 0 : 1.5) - (off(z.f, 16) < 2.5 ? 0 : 2) - Math.abs((r2[n2 - 1].f - r.f) - 440) * .01 + n2 * .4 - r.o.edge;
          if (!best || sc > best.sc) best = { shape, seed, Z, sc, taps: [...taps, ...all.map(h => h.tapK)], rim: r.f, rush2: z.f, last: r2[n2 - 1].f, G, ev: evs([...hist, ...all]) };
        }
      }
      const l = shots(s, 12, s.sl > 0 ? 30 : 220, { pre: p => p.res === "perfect" || p.res === "hit", post: h => h.o.t === "land" }); if (!l.length) break; const h = pick(l); taps.push(h.tapK); hist.push(h); s = h.s; if (s.k > 2600) break;
    }
  }
  else for (let pre = 0; pre < 6; pre++) {      // from the first landing: 3 or 4 landings, short RUSH, 3 more (music full at combo 5), long RUSH on the new zone at landing 10
    const s = start(seed), f0 = thin(shots(s, 28, 90, { pre: p => p.res !== "miss", post: h => h.o.t === "land" && off(h.f, 4) < 2.2 })); if (!f0.length) break;
    const h0 = pick(f0), A = climb(h0.s, h0.o.perf ? 2 : 3, 14, 62, 2.3, h => h.o.rush === (h0.o.perf ? 4 : 3) && off(h.f, 4) < 2.3); if (!A) continue; N[0]++; const z = A[A.length - 1];
    for (const g of [[6], [6, 6, 4], [4, 6, 6], [8, 4, 4], [6, 4]]) { const ride = rushRide(z.s, z.o.rush, g); if (!ride) continue; const e = ride[ride.length - 1], up = climb(e.s, 3, 14, 62, 2.4, h => h.o.rush >= 6 && off(h.f, 4) < 2.4); if (!up) continue; N[1]++; const y = up[2], r2 = rushRide(y.s, y.o.rush, [6, 6, 4]) || rushRide(y.s, y.o.rush, [4]); if (!r2) continue;
      const all = [h0, ...A, ...ride, ...up, ...r2], G = gapsOf(all), sc = -Math.max(...G) * .1 - Math.max(...G.slice(0, 3)) * .12 - (off(z.f, 16) < 2.5 ? 0 : .5) - (off(y.f, 16) < 2.5 ? 0 : 3) + y.o.rush * .4 + Math.min(...G) * .02;
      if (!best || sc > best.sc) best = { shape, seed, sc, taps: all.map(h => h.tapK), first: h0.f, rush1: z.f, rush2: y.f, last: r2[r2.length - 1].f, G, ev: evs(all) }; }
  }
  if (best) { found++; save(best); }
}
console.log(shape, "seeds", a, "to", seed - 1, "found", found, N.join());
