// Planets chain: judge the logged runs offline (job 261221-1425). A window = N landings in a row (any start landing)
// with no miss, shield, toast or level-up before the last landing + 40 frames; waits = landing to next tap inside it.
// Tiers: every wait <= 45, then <= 55, then <= 70 frames. Prints the best window per seed and the six picks.
// usage: node tools/clips/planets/plan.mjs [--log output/planets-chain/search.jsonl] [--n 11] [--stats]
import fs from "node:fs";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const runs = fs.readFileSync(arg("log", "output/planets-chain/search.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).sort((a, b) => a.seed - b.seed);
export function windows(r, n) {
  const ev = r.events, lands = ev.filter(e => e.type === "landing"), taps = ev.filter(e => e.type === "tap");
  const badF = Math.min(...ev.filter(e => ["death", "save", "over", "levelup", "toast"].includes(e.type)).map(e => e.f), 1e9);
  const sup = ev.find(e => e.type === "super"), out = [];
  for (let s = 0; s + n <= lands.length; s++) {
    const W = lands.slice(s, s + n); if (W[n - 1].f + 40 >= badF) break;
    const waits = [], flights = [];
    for (let i = 0; i < n - 1; i++) { const t = taps.find(t => t.f > W[i].f); waits.push(t.f - W[i].f); flights.push(W[i + 1].f - t.f); }
    const supIn = sup && sup.at > s && sup.at <= s + n ? sup.at - s : 0;   // landing index (1-based in the window) SUPER starts on
    out.push({ seed: r.seed, start: s, n, lands: W.map(l => l.f), waits, flights, maxWait: Math.max(...waits), frames: W[n - 1].f - W[0].f, superAt: supIn });
  }
  return out;
}
const N = +arg("n", 11), tiers = [45, 55, 70];
if (process.argv.includes("--stats")) {
  const w = [], fl = [], len = [];
  for (const r of runs) for (const x of windows(r, 2)) { w.push(...x.waits); fl.push(...x.flights); }
  for (const r of runs) { const b = windows(r, 11).sort((a, b) => a.maxWait - b.maxWait)[0]; if (b) len.push(b.frames); }
  const q = a => { a.sort((x, y) => x - y); return `min ${a[0]} median ${a[a.length >> 1]} max ${a[a.length - 1]} (n ${a.length})`; };
  console.log("seeds", runs.length, "\nwaits", q(w), "\nflights", q(fl), "\n11-landing span (best window per seed, frames L1..L11)", q(len));
  for (const t of tiers) console.log(`seeds with an 11-landing window, every wait <= ${t}:`, runs.filter(r => windows(r, 11).some(x => x.maxWait <= t)).length);
  console.log("deaths/shields:", runs.filter(r => /death|save/.test(r.verdict)).length, "verdicts:", JSON.stringify(runs.reduce((m, r) => (m[r.verdict] = (m[r.verdict] || 0) + 1, m), {})));
}
for (const t of tiers) {
  const picks = [];
  for (const r of runs) {
    const c = windows(r, N).filter(x => x.maxWait <= t);
    if (!c.length) continue;
    // prefer SUPER in the second half (or none), then the start landing nearest the run start
    c.sort((a, b) => ((a.superAt && a.superAt <= N / 2) - (b.superAt && b.superAt <= N / 2)) || a.start - b.start);
    picks.push(c[0]);
  }
  console.log(`tier wait <= ${t}: ${picks.length} seeds` + picks.slice(0, 12).map(p => `\n  seed ${p.seed} start L${p.start + 1} span ${p.frames} f max wait ${p.maxWait} super@${p.superAt} waits ${p.waits.join("/")}`).join(""));
  if (picks.length >= 6) { fs.writeFileSync(arg("out", "output/planets-chain/picks.json"), JSON.stringify({ tier: t, picks }, null, 1)); console.log("wrote picks (tier " + t + ")"); break; }
}
