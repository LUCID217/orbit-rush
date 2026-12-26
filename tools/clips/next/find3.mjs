// One run, three openings: landing N flips the sky (gate 10 or 50), N+2 is a rim catch (plain landing, under 3 px inside) that sets off RUSH.
// Flip clip starts before N, gold clip before N+1, near-miss clip on the shot to N+2. Everything after N+2 is then the same footage.
// node find3.mjs <gate> <from> <to> <minutes> <out>
import fs from "node:fs"; import { start, clone, frame, tap, predict } from "./sim.mjs";
const [gate, a, b, mins, out] = process.argv.slice(2), G = +gate, t1 = Date.now() + mins * 60000; let R = 1; const rnd = () => { R = (Math.imul(R, 1664525) + 1013904223) >>> 0; return R / 4294967296; }, pick = l => l[Math.floor(rnd() * l.length)];
function opts(s0, lo, hi, want) { const s = clone(s0), r = []; for (let w = 0; w <= hi && !s.dead; w++) { if (w >= lo) { const p = s.sl > 0 ? { res: "perfect", edge: 99 } : predict(s); if (want(p)) r.push({ w, p, s: clone(s) }); } frame(s); } return r; }
function shoot(o) { const s = clone(o.s), k = s.k; tap(s); while (!s.out) { frame(s); if (s.k - k > 200) return null; } return { s, k, o: s.out, f: s.k }; }
const cap = p => p.res === "perfect" || p.res === "hit", res = []; let seed = +a, tr = 0;
const rec = (h) => ({ f: h.f, n: h.o.n, q: h.o.perf ? "P" : "h", R: h.o.rush, E: h.o.end, e: +h.o.edge.toFixed(1), s: h.o.score, w: h.o.tier });
for (; seed <= +b && Date.now() < t1; seed++) { R = seed * 7919 + 3; let top = null;
  for (let pre = 0; pre < 5; pre++) { let s = start(seed), T = [], ok = true;
    while (s.rings < G - 3) { const l = opts(s, s.sl > 0 ? 16 : 10, s.sl > 0 ? 24 : 260, cap); if (!l.length) { ok = false; break; } const e = l.filter(x => x.w < l[0].w + 40), h = shoot(pick(e)); if (!h || h.o.t !== "land") { ok = false; break; } T.push(h.k); s = h.s; } if (!ok) continue;
    for (let r = 0; r < 150; r++) { tr++; let q = s, tp = [], ev = [], good = true;
      while (q.rings < G) { const l = opts(q, q.sl > 0 ? 16 : 10, 230, cap); if (!l.length) { good = false; break; } const h = shoot(pick(l)); if (!h || h.o.t !== "land") { good = false; break; } tp.push(h.k); ev.push(rec(h)); q = h.s; }
      if (!good || q.sl > 0 || q.mom < 4 || q.mom > 6) continue; const fN = ev[ev.length - 1].f;
      const l1 = opts(q, 16, 46, cap); if (!l1.length) continue; const h1 = shoot(pick(l1)); if (!h1 || h1.o.t !== "land" || h1.s.sl > 0 || h1.s.mom < 7) continue; const g1 = h1.f - fN; if (g1 < 32 || g1 > 52) continue;
      const l2 = opts(h1.s, 12, 40, p => p.res === "hit" && p.edge < 3.2); if (!l2.length) continue;
      for (const o of l2) { const vert = Math.abs(Math.cos(o.s.d.angle)); if (vert < .93) continue; const h2 = shoot(o); if (!h2 || !h2.o.rush || h2.o.perf || h2.o.rush > 4) continue; const g2 = h2.f - h1.f; if (g1 + g2 > 74) continue;
        for (let m = 0; m < 40; m++) { let z = h2.s, t3 = [...tp, h1.k, h2.k], e3 = [...ev, rec(h1), rec(h2)], base = h2.f - 72;   // burst at 1.2 s
          for (let i = 0; i < 12; i++) { const c0 = z.k - base; if (c0 > 325) break; const inS = z.sl > 0, l = opts(z, inS ? 16 : 14, inS ? 28 : 60, inS ? () => true : p => p.res === "perfect"); if (!l.length) break; const h = shoot(pick(l)); if (!h || h.o.t !== "land" || h.f - base > 350) break; t3.push(h.k); e3.push(rec(h)); z = h.s; }
          const post = e3.filter(x => x.f > h2.f), r2 = post.find(x => x.R), last = post[post.length - 1]; if (!r2 || last.f - base < 296) continue; let sc = 10 - o.p.edge * .8 - Math.abs(g1 - 44) * .06 - Math.abs(g2 - 30) * .05 - (h2.o.rush - 3), prev = h2.f;
          for (const x of post) { const g = x.f - prev; prev = x.f; sc -= g < 35 ? (35 - g) * .12 : g > 54 ? (g - 54) * .07 : 0; } const c = r2.f - base; sc -= c < 290 ? (290 - c) * .04 : c > 340 ? (c - 340) * .1 : 0; const fl = h2.f - h2.k; sc += Math.min(3, (fl - 10) * .4);
          if (!top || sc > top.sc) top = { seed, sc: +sc.toFixed(2), gate: G, burst: h2.f, edge: o.p.edge, vert: +vert.toFixed(3), flight: fl, g1, g2, rush: h2.o.rush, taps: [...T, ...t3], ev: e3 }; } } } }
  if (top) { res.push(top); fs.appendFileSync(out, JSON.stringify(top) + "\n"); } }
res.sort((x, y) => y.sc - x.sc); console.log("gate", G, "seeds to", seed - 1, "tries", tr, "found", res.length); for (const t of res.slice(0, 7)) console.log(t.seed, t.sc, "edge", t.edge.toFixed(2), "vert", t.vert, "flight", t.flight, "g", t.g1, t.g2, "R", t.rush, t.ev.map(x => ((x.f - t.burst) / 60).toFixed(2) + ":" + x.q + x.n + (x.R ? "R" + x.R : "") + (x.E ? "E" : "") + "/" + x.s).join(" "), "frame", t.burst);
