// Fast copy of the live game's run rules (b3df47e www/index.html: Game.frame/update/capture/onTap, flightStep). No pictures.
// Only a finder: nothing found here counts until the real game replays it.
const TAU = Math.PI * 2, STEP = 1000 / 60, H = 1 / 240, FLY = 760, VW = 480, VH = 854.1538461538462, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const nx = o => { let t = (o.s = (o.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rg = (o, a, b) => a + nx(o) * (b - a);
const speed = n => clamp(1.85 + 0.045 * Math.max(0, n - 5) + 0, 0, 4.6);
const targR = n => n < 5 ? 56 : clamp(56 - 2.6 * Math.sqrt(n - 5) - 0, 30, 56);
const flipC = n => n < 6 ? 0 : clamp((n - 6) * 0.012 + 0, 0, 0.35);
const mk = (g, x, y, r, n) => ({ x, y, baseX: x, r, pf: n < 5 ? .68 : .55, amp: n < 8 ? 0 : clamp((n - 8) * 2.2, 0, 46), spd: clamp(1.1 + n * .02, 0, 2.2), ph: rg(g, 0, TAU) });
const rx = (r, t) => r.amp > 0 ? r.baseX + Math.sin(t * r.spd + r.ph) * r.amp : r.baseX;
export const tier = s => s <= 0 ? 1 : s >= 10 ? 8 : Math.min(s + 1, 7);
function spawn(s) {
  const n = s.rings, g = s.g, dist = rg(g, 170, 250), cone = 52 * Math.PI / 180; let a = rg(g, -cone, cone), x = s.cur.x + Math.sin(a) * dist;
  if (x < 70 || x > VW - 70) { a = -a; x = s.cur.x + Math.sin(a) * dist; }
  x = clamp(x, 70, VW - 70); s.next = mk(g, x, s.cur.y - Math.cos(a) * dist, targR(n), n);
}
export function start(seed) {
  const s = { seed, k: 0, n: 61, lastT: 61 * STEP, time: 0, hs: 0, g: { s: (seed >>> 0) || 1 }, q: { s: ((seed ^ 0x52555348) >>> 0) || 1 }, rings: 0, combo: 1, tr: 0, score: 0, mom: 0, sl: 0, lap: 0, saves: 1, dead: false, out: null,
    d: { x: 240, y: 82, angle: Math.PI / 2, dir: 1, omega: speed(0), orbR: 82, orbRT: 82, fly: false, vx: 0, vy: 0, minDist: 1e9, perp: 0, acc: 0, simT: 0, home: false } };
  s.time = 0; for (let i = 0; i < 61; i++) s.time += ((i + 1) * STEP - i * STEP) / 1000;
  s.cur = mk(s.g, 240, 0, 56, 0); spawn(s); frame(s); s.k = 0; return s;
}
export const clone = s => ({ ...s, g: { s: s.g.s }, q: { s: s.q.s }, d: { ...s.d }, cur: { ...s.cur }, next: { ...s.next } });
function launch(s, f) {
  const d = s.d, top = s.cur.y - VH * .62; f.x = d.x; f.y = d.y; f.vx = -Math.sin(d.angle) * d.dir * FLY; f.vy = Math.cos(d.angle) * d.dir * FLY; f.minDist = 1e9; f.perp = 0;
  f.home = s.sl > 0; f.L = -40; f.R = VW + 40; f.T = top - 120; f.B = top + VH + 80;
}
function seg(ax, ay, bx, by, cx, cy) { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy; if (L2 === 0) return Math.hypot(cx - ax, cy - ay); let t = ((cx - ax) * dx + (cy - ay) * dy) / L2; t = clamp(t, 0, 1); return Math.hypot(cx - (ax + dx * t), cy - (ay + dy * t)); }
function fstep(f, r, t) {
  const px = f.x, py = f.y;
  if (f.home) { const dx = rx(r, t) - f.x, dy = r.y - f.y, L = Math.hypot(dx, dy); if (L > 0) { f.vx = dx / L * FLY; f.vy = dy / L * FLY; } }
  f.x += f.vx * H; f.y += f.vy * H; const x = rx(r, t), y = r.y, sd = seg(px, py, f.x, f.y, x, y); f.minDist = Math.min(f.minDist, sd);
  if (sd <= r.r) { const v = Math.hypot(f.vx, f.vy), p = Math.abs((x - f.x) * (f.vy / v) - (y - f.y) * (f.vx / v)); f.perp = Math.min(p, f.minDist); return 1; }
  if (f.home) return 0;
  if (f.x < f.L || f.x > f.R || f.y < f.T || f.y > f.B) return 2;
  if ((x - f.x) * f.vx + (y - f.y) * f.vy < 0 && Math.hypot(f.x - x, f.y - y) > r.r + 10) return 2;
  return 0;
}
const P = {}, FAR = { res: "far", n: 0 };
export function predict(s) {
  launch(s, P); const r = s.next, ax = r.baseX - P.x, ay = r.y - P.y;
  if (ax * P.vx + ay * P.vy < 0 || Math.abs(ax * P.vy - ay * P.vx) / FLY > r.r + r.amp + 48) return FAR;   // nowhere near: skip
  let t = s.time;
  for (let i = 1; i <= 720; i++) { t += H; const q = fstep(P, r, t); if (q === 1) return { res: P.perp <= r.r * r.pf ? "perfect" : "hit", edge: r.r - P.perp }; if (q === 2) return { res: "miss", miss: Math.max(0, P.minDist - r.r) }; }
  return FAR;
}
export function tap(s) { const d = s.d; if (d.fly || s.dead) return; s.hs = 0; launch(s, d); d.fly = true; d.simT = s.time; d.acc = 0; }
function capture(s) {
  const r = s.next, d = s.d, perf = d.perp <= r.r * r.pf, inS = s.sl > 0; s.rings++; let pts, rush = 0, end = 0;
  if (perf) { if (!inS) { s.combo = Math.min(s.combo + 1, 8); s.tr++; } pts = s.combo * (inS ? 2 : 1); s.hs = .045 * (s.combo >= 5 ? 1.6 : 1); }
  else { s.combo = Math.max(1, s.combo - 2); s.tr = 0; pts = 1; }
  s.score += pts;
  if (inS) { s.sl--; if (s.sl <= 0) { s.sl = 0; s.mom = 0; end = 1; } }
  else { const g = s.lap < TAU ? (perf ? 3 : 2) : s.lap < 2 * TAU ? 1 : 0; s.mom = Math.min(9, s.mom + g); if (s.mom === 9) { s.sl = 3 + Math.floor(nx(s.q) * 6); rush = s.sl; } }
  s.lap = 0; s.cur = r; spawn(s);
  d.fly = false; d.angle = Math.atan2(d.y - r.y, d.x - r.x); d.orbR = Math.max(Math.hypot(d.x - r.x, d.y - r.y), r.r * .3); d.orbRT = r.r + 26; d.omega = speed(s.rings) * (s.sl > 0 ? 1.14 : 1);
  if (nx(s.g) < flipC(s.rings)) d.dir *= -1;
  s.out = { t: "land", n: s.rings, perf, inS, rush, end, edge: r.r - d.perp, combo: s.combo, tier: tier(s.tr), score: s.score };
}
export function frame(s) {
  s.n++; const t = s.n * STEP; let dt = (t - s.lastT) / 1000; s.lastT = t; s.out = null; s.k++;
  if (s.hs > 0) { s.hs -= dt; return; }
  s.time += dt; const d = s.d; s.cur.x = rx(s.cur, s.time); s.next.x = rx(s.next, s.time);
  if (!d.fly) {
    d.orbR = d.orbR + (d.orbRT - d.orbR) * (1 - Math.exp(-dt * 10)); const dl = d.omega * dt; d.angle += d.dir * dl; s.lap += dl;
    d.x = s.cur.x + Math.cos(d.angle) * d.orbR; d.y = s.cur.y + Math.sin(d.angle) * d.orbR;
  } else {
    d.acc += dt;
    while (d.fly && d.acc >= H) {
      d.acc -= H; d.simT += H; const q = fstep(d, s.next, d.simT);
      if (q === 1) { capture(s); break; }
      if (q === 2) {
        const m = Math.max(0, d.minDist - s.next.r); if (s.saves <= 0) { s.dead = true; s.out = { t: "death", m }; return; }
        s.saves--; s.mom = 0; s.sl = 0; s.lap = 0; const c = s.cur; d.fly = false; d.angle = Math.atan2(d.y - c.y, d.x - c.x); d.orbR = Math.min(Math.hypot(d.x - c.x, d.y - c.y), 260); d.minDist = 1e9; d.omega = speed(s.rings);
        s.combo = Math.max(1, s.combo - 2); s.tr = 0; s.out = { t: "save", m }; break;
      }
    }
  }
}
export function run(seed, taps, end) { const s = start(seed), w = taps.slice(), ev = []; while (s.k < end && !s.dead) { while (w.length && w[0] <= s.k) { w.shift(); tap(s); } frame(s); if (s.out) ev.push({ f: s.k, ...s.out }); } return ev; }
