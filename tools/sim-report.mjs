#!/usr/bin/env node
// Prints the markdown tables for _reports/2026-12-20-balance-sim.md from the
// JSON that tools/sim-players.mjs writes. Usage: node tools/sim-report.mjs <sim.json>
import fs from "node:fs";
const o = JSON.parse(fs.readFileSync(process.argv[2] || "_reports/sim-2026-12-20.json", "utf8"));
const P = Object.keys(o.profiles);
const row = a => "| " + a.join(" | ") + " |";
const hdr = a => row(a) + "\n" + row(a.map(() => "---"));
const L = [];
const pr = s => L.push(s);

pr(`Runs simulated: **${o.totalRuns.toLocaleString("en")}** in ${(o.cpuSeconds / 60).toFixed(1)} min of one CPU.\n`);
pr("### Player profiles\n");
pr(hdr(["Profile", "Reaction time (s)", "Timing error sd (ms)", "Lapse (4x error)"]));
for (const p of P) { const x = o.profiles[p]; pr(row([p, `${x.rtMean} ± ${x.rtSd}`, x.errMs, (x.lapse * 100).toFixed(1) + "%"])); }

pr("\n### Per run at level 1\n");
pr(hdr(["Profile", "Score med", "Score p90", "Rings med", "Rings p90", "Secs med", "PERFECT %", "SUPER / run", "runs with SUPER", "x8 LEGENDARY / run", "runs with x8", "Coins / min", "XP / min", "Endless (600 rings)"]));
for (const p of P) { const s = o.fixed[p].L1; pr(row([p, s.scoreMed, s.scoreP90, s.ringsMed, s.ringsP90, s.secsMed, (s.perfectRate * 100).toFixed(0), s.superPerRun, (s.runsWithSuper * 100).toFixed(0) + "%", s.legendaryPerRun, (s.runsWithLegendary * 100).toFixed(0) + "%", s.coinsPerMin, s.xpPerMin, (s.endless * 100).toFixed(1) + "%"])); }

pr("\n### Player level held fixed (same skill): median score / median rings\n");
pr(hdr(["Profile", "L1", "L10", "L25", "L50", "L50 vs L1"]));
for (const p of P) {
  const f = o.fixed[p], c = k => f[k] ? `${f[k].scoreMed} / ${f[k].ringsMed}` : "–";
  pr(row([p, c("L1"), c("L10"), c("L25"), c("L50"), f.L50 ? ((f.L50.scoreMed / f.L1.scoreMed - 1) * 100).toFixed(0) + "% score, " + ((f.L50.ringsMed / f.L1.ringsMed - 1) * 100).toFixed(0) + "% rings" : "–"]));
}

pr("\n### Per-shot miss rate by condition, level 1 (all shots, free save included)\n");
const keys = [...new Set(P.flatMap(p => Object.keys(o.hazard[p] || {})))].sort();
pr(hdr(["Condition", ...P.filter(p => p !== "Bot")]));
for (const k of keys) pr(row([k.replace(/^ring [a-h] /, "rings ").replace(/^y r /, "ring radius (n≥8) ").replace(/^[zx] /, ""), ...P.filter(p => p !== "Bot").map(p => { const h = o.hazard[p][k]; return h && h.shots >= 200 ? h.missPct + "%" : h ? `(${h.shots} shots)` : "–"; })]));

pr("\n### Where the run-ending miss happened (level 1)\n");
pr(hdr(["Profile", "ring 0-4", "5-7", "8-14", "15-24", "25-39", "40-59", "60+", "on a moving ring", "right after a flip", "near miss (≤30 px)", "ring radius med"]));
for (const p of P) {
  const d = o.fixed[p].L1.death, n = Object.values(d.byRing).reduce((a, b) => a + b, 0) || 1, b = k => ((d.byRing[k] || 0) / n * 100).toFixed(0) + "%";
  if (p === "Bot") continue;
  pr(row([p, b("0-4 easy"), b("5-7"), b("8-14"), b("15-24"), b("25-39"), b("40-59"), b("60+"), (d.moving * 100).toFixed(0) + "%", (d.afterFlip * 100).toFixed(0) + "%", (d.nearMiss * 100).toFixed(0) + "%", d.ringR?.toFixed(0)]));
}

pr("\n### Ring spacing: TARGET_DIST_MIN 170 (now) vs 195 (max stays 250), level 1\n");
pr(hdr(["Profile", "Score med 170 → 195", "Rings med 170 → 195", "Secs med 170 → 195", "Miss % rings 15-24, 170 → 195", "Coins/min 170 → 195"]));
for (const p of Object.keys(o.spacing)) {
  const a = o.spacing[p][170], b = o.spacing[p][195], hk = "e ring 15-24".slice(2);
  const h = (x) => { const e = Object.entries(x.hazard).find(([k]) => k.includes("15-24")); return e ? e[1].missPct + "%" : "–"; };
  pr(row([p, `${a.scoreMed} → ${b.scoreMed} (${((b.scoreMed / a.scoreMed - 1) * 100).toFixed(0)}%)`, `${a.ringsMed} → ${b.ringsMed}`, `${a.secsMed} → ${b.secsMed}`, `${h(a)} → ${h(b)}`, `${a.coinsPerMin} → ${b.coinsPerMin}`]));
}

pr("\n### Careers from a fresh save: minutes of play (incl. 4 s per run between runs) to reach a level, median of careers\n");
const LV = [2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 36, 42, 50, 55];
pr(hdr(["Profile", "careers", ...LV.map(l => "L" + l)]));
const med = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length < a.length / 2 ? null : s[Math.floor(a.length / 2)] ?? null; };
for (const p of Object.keys(o.careers)) {
  const cs = o.careers[p];
  pr(row([p, cs.length, ...LV.map(l => { const m = med(cs.map(c => c.atLevel[l] ?? null)); return m == null ? ">" + Math.round(cs[0].minutes) : m.toFixed(m < 10 ? 1 : 0); })]));
}
pr("\nCoins earned by the end of each career (for buying looks):\n");
pr(hdr(["Profile", "minutes", "runs", "coins", "coins / min", "final level"]));
for (const p of Object.keys(o.careers)) for (const c of o.careers[p].slice(0, 1)) pr(row([p, c.minutes.toFixed(0), c.runs, c.coins, (c.coins / c.minutes).toFixed(0), c.level]));
console.log(L.join("\n"));
