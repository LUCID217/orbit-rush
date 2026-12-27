// Gather everything the run left behind into results.json. usage: node results.mjs <film root> <status>
import fs from "node:fs";
import path from "node:path";
const [root, status] = process.argv.slice(2), rd = f => { try { return fs.readFileSync(path.join(root, f), "utf8").trim(); } catch { return null; } };
const js = f => { try { return JSON.parse(rd(f)); } catch { return null; } };
const marks = (rd("state/marks") || "").split("\n").filter(Boolean).map(l => l.split(" ")).map(([n, s]) => [n, +s]);
const now = Math.round(Date.now() / 1000) - +(process.env.FILM_T0 || 0);
const steps = Object.fromEntries(marks.map(([n, s], i) => [n, (marks[i + 1] ? marks[i + 1][1] : Math.max(s, now)) - s]));
const list = d => { try { return fs.readdirSync(path.join(root, d)).sort(); } catch { return []; } };
const films = d => list(d).map(n => js(`${d}/${n}/result.json`)).filter(Boolean);
const alone = films("work/alone"), side = films("work/side"), a = js("work/a/result.json");
const sideSec = steps["b-side"] || null, sum = alone.reduce((n, r) => n + r.seconds.total, 0), good = l => l.filter(r => r.ok).length;
const g = js("state/gpu.json");
const out = {
  status, why: rd("state/why"), software_rehearsal: g ? g.software : null, minutes: +(now / 60).toFixed(1), step_seconds: steps, machine: (rd("state/machine") || "").split("\n"),
  gpu: g && g.pick ? { way: g.pick.way, renderer: g.pick.renderer, driver: g.pick.driver, browser: g.pick.browser, canvas: g.pick.canvas } : g,
  skipped: (rd("state/skipped") || "").split("\n").filter(Boolean),
  takes: films("work/takes"),
  A: a || (rd("state/a-missing") ? { ok: false, reason: "not ready" } : null),
  B_alone: { films: alone.length, ok: good(alone), seconds: +sum.toFixed(1), films_per_hour: good(alone) ? +(good(alone) * 3600 / sum).toFixed(1) : null, clips: alone },
  B_side: { at_once: +rd("state/side") || null, films: side.length, ok: good(side), seconds: sideSec, films_per_hour: good(side) && sideSec ? +(good(side) * 3600 / sideSec).toFixed(1) : null, clips: side },
};
fs.writeFileSync(path.join(root, "results.json"), JSON.stringify(out, null, 1));
