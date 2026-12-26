// Search for Eugene's 8 s shape (27 Dec 2026): burst by 1.4 s, a turn at 2-3 s, climbing run 3-6 s with the biggest moment last.
// node find.mjs <seedFrom> <seedTo> <minutes> <out.jsonl>
import fs from "node:fs"; import { start, clone, frame, tap, predict } from "./sim.mjs";
const [a, b, mins, out] = process.argv.slice(2), t1 = Date.now() + mins * 60000;
let R = 1; const rnd = () => { R = (Math.imul(R, 1664525) + 1013904223) >>> 0; return R / 4294967296; };
const pick = l => l[Math.floor(rnd() * l.length)];
// orbit on from s; list the frames (0-based wait) where a tap does something we want
function opts(s0, lo, hi, want) { const s = clone(s0), r = []; for (let w = 0; w <= hi && !s.dead; w++) { if (w >= lo) { const p = s.sl > 0 ? { res: "perfect", edge: 99 } : predict(s); if (want(p, s)) r.push({ w, p, s: clone(s) }); } frame(s); } return r; }
function shoot(o) { const s = o.s; const k = s.k; tap(s); while (!s.out) { frame(s); if (s.k - k > 200) return null; } return { s, tapK: k, out: s.out, f: s.k }; }
export function score(ev, start) {   // ev: visible events with t = clip frame
  const L = ev.filter(e => e.t === "land"), burst = L.find(e => e.rush), c = {}; let sc = 0;
  const belt = L.find(e => e.n === 10), save = ev.find(e => e.t === "save"), end1 = L.find(e => e.end), r2 = L.filter(e => e.rush)[1];
  const inW = (e, x, y) => e && e.c >= x && e.c <= y;
  sc += burst.c <= 78 ? 2 : 1;
  c.pivot = inW(belt, 118, 186) ? "belt" : inW(save, 120, 200) ? "save" : inW(end1, 118, 180) ? "calm" : null; sc += { belt: 5, save: 4, calm: 1.5 }[c.pivot] || 0;
  // words a viewer sees after the pivot, one per landing
  const W = ["", "", "PERFECT", "GREAT", "AWESOME", "AMAZING", "INCREDIBLE", "UNSTOPPABLE", "LEGENDARY"];
  c.words = ev.map(e => e.t === "save" ? "SAVED" : e.rush ? "RUSH" : e.end ? "BRILLIANT" : e.perf ? W[e.tier] : "-"); const late = ev.filter(e => e.c > 178).map(e => e.rush ? "RUSH" : e.end ? "BRILLIANT" : e.t === "land" && e.perf ? W[e.tier] : "-");
  c.distinct = new Set(late.filter(x => x !== "-")).size; sc += 1.6 * c.distinct; let rep = 0; for (let i = 1; i < c.words.length; i++) if (c.words[i] === c.words[i - 1]) rep++; sc -= rep * .8; c.rep = rep;
  let up = 0; const T = L.filter(e => e.c > 178 && e.perf && !e.inS); for (let i = 1; i < T.length; i++) if (T[i].tier > T[i - 1].tier) up++; sc += up; c.up = up;
  c.peak = inW(r2, 300, 350) ? "RUSH2" : inW(belt, 300, 350) ? "belt" : L.some(e => e.tier === 8 && e.c >= 290) ? "LEGENDARY" : null; sc += c.peak ? 3 : 0; const pk = c.peak === "RUSH2" ? r2 : c.peak === "belt" ? belt : null; if (pk) sc += pk.c >= 312 && pk.c <= 334 ? 2 : 0; if (inW(r2, 280, 299)) sc += 2;
  let g = []; for (let i = 1; i < ev.length; i++) g.push(ev[i].c - ev[i - 1].c); c.gaps = g; for (const x of g) sc -= x < 36 ? (36 - x) * .12 : x > 54 ? (x - 54) * .07 : 0;
  const late2 = 354 - ev[ev.length - 1].c; sc -= Math.max(0, late2 - 30) * .05; c.clean = !save && L.every(e => e.perf); if (c.clean) sc += .5;
  return { sc: +sc.toFixed(2), ...c };
}
const best = []; let tried = 0, bursts = 0, seed = +a;
for (; seed <= +b && Date.now() < t1; seed++) {
  R = seed * 7919 + 1; let top = null; { const s = start(seed), z = clone(s).q; let t = (z.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); if (3 + Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * 6) > 4) continue; }
  for (let pre = 0; pre < 36; pre++) {
    let s = start(seed), taps = [], hist = [], bad = false; const slow = rnd() < .75, B = 3 + Math.floor(rnd() * 7);
    while (s.rings < 10) {
      // is a burst reachable from here? then try the visible part
      const need = s.sl === 0 && s.rings >= 2 && s.mom >= 6;
      if (need) {
        const bo = opts(s, 18, 56, (p, q) => (p.res === "perfect") || (p.res === "hit" && s.mom >= 7));
        for (let i = 0; i < Math.min(3, bo.length); i++) {
          const o = pick(bo), h = shoot({ s: clone(o.s) }); if (!h || !h.out.rush) continue; const g0 = h.f - s.k; if (g0 < 34 || g0 > 60) continue; bursts++;
          const base = s.k - 24;
          for (let roll = 0; roll < 14; roll++) {
            tried++; let q = clone(h.s), tp = [h.tapK], ev = [{ ...hist[hist.length - 1].o, c: 24 }, { ...h.out, c: h.f - base }];
            for (let g = 0; g < 14; g++) {
              const c0 = ev[ev.length - 1].c; if (c0 > 322) break;
              const inS = q.sl > 0, l = inS ? opts(q, 16, 28, () => true) : opts(q, 14, 62, p => p.res === "perfect" || (p.res === "miss" && p.miss < 14 && q.saves > 0 && c0 > 90 && c0 < 185));
              if (!l.length) break; const ms = l.filter(x => x.p.res === "miss"), o2 = ms.length && rnd() < .5 ? pick(ms) : pick(l), h2 = shoot({ s: clone(o2.s) }); if (!h2 || h2.out.t === "death") break;
              const c = h2.f - base; if (c > 352) break; ev.push({ ...h2.out, c }); tp.push(h2.tapK); q = h2.s;
            }
            if (ev[ev.length - 1].c < 285) continue; const r = score(ev);
            if (!top || r.sc > top.sc) top = { seed, ...r, base, taps: [...taps, ...tp], ev: ev.map(e => [e.c, e.t === "save" ? "SAVE" + e.m.toFixed(0) : (e.perf ? "P" : "h") + e.n + (e.rush ? "R" + e.rush : "") + (e.end ? "E" : ""), e.score]) };
          }
        }
      }
      const l = opts(s, 8, slow && s.rings > 1 && s.mom >= 3 && s.rings < B - 1 ? 480 : 230, p => p.res === "perfect" || p.res === "hit"); if (!l.length) { bad = true; break; }
      const pf = l.filter(x => x.p.res === "perfect"), late = slow && s.mom >= 6 && s.rings < B - 2 ? l.filter(x => x.s.lap > 6.3) : []; const o = pick(late.length ? late : pf.length && rnd() < .75 ? pf : l), h = shoot(o); if (!h) break;
      taps.push(h.tapK); hist.push({ o: h.out, f: h.f }); s = h.s;
    }
  }
  if (top && top.sc > 15) { fs.appendFileSync(out, JSON.stringify(top) + "\n"); best.push(top); }
}
best.sort((x, y) => y.sc - x.sc); console.log("seeds", a, "to", seed - 1, "bursts", bursts, "rollouts", tried, "kept", best.length);
for (const t of best.slice(0, 12)) console.log(t.seed, t.sc, t.pivot, t.peak, "rep" + t.rep, t.words.join(" "), JSON.stringify(t.ev), "base", t.base);
