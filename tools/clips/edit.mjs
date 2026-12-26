// Orbit Rush clip tool: cut a take into a clip, then burn the text (brief 014).
// No speed change anywhere. Waits are cut instead, and every cut removes a whole
// number of beats of the game's 128 BPM track so the music stays on the grid
// (with a 10 ms crossfade at the join).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

// CLIP_PROFILE=calm-hd: CLIP_FPS (60 or 30, set by make.mjs from the measured capture),
// 15–20 s with no cuts, CRF 15. The default profile is unchanged.
const CALM = process.env.CLIP_PROFILE === "calm-hd";
export const FPS = +(process.env.CLIP_FPS || 30);
const CRF = CALM ? "15" : "17", MASTER_CRF = CALM ? "12" : "17";
export const W = 1080, H = 1920;
export const PX = W / 480;                  // game virtual unit → output pixel (390/480 CSS × 1080/390)
const BEAT = 60000 / 128;                   // Music.SONGS.game.bpm
// CLIP_LEN=12 (content standard of 15 Dec, set by run-batch.sh from the plan's "len"): calm-hd at
// 10–14 s, aimed at 12 s, the payoff held 1.5 s before the end card.
export const SHORT = CALM && process.env.CLIP_LEN === "12";
export const HOLD = 1500;
export const LEN = SHORT ? { min: 10000, max: 14000, target: 12000, endCard: 1500, hook: 2500, pillFrom: 2000 } : CALM ? { min: 15000, max: 20000, target: 17500, endCard: 1500, hook: 2500, pillFrom: 2000 }
  : { min: 10000, max: 15000, target: 13000, endCard: 1500, hook: 2500, pillFrom: 2000 };

/* Edit decision for one take: source time ranges (epoch ms) and where the payoff
   lands. Returns { ok:false, reason } when the take doesn't hold the moment. */
export function planCut(log, { band = [236, 386] } = {}) {
  const ev = log.events, moment = log.clip.moment;
  const startOK = makeStartCheck(log, band);
  const of = (type, after = -Infinity, pred = () => true) => ev.find(e => e.type === type && e.t > after && pred(e));
  const all = (type, a = -Infinity, b = Infinity) => ev.filter(e => e.type === type && e.t > a && e.t <= b);
  const lastFrameT = log.frames[log.frames.length - 1].t;
  let s, payoff, payoffEnd, note = "", anchor;
  // the clip opens on ~2.5 s of play with no landing (the hook shows over it), then the
  // first landing: try each candidate landing in turn until one passes startOK
  const pick = cands => { for (const c of cands) { const t0 = startOK(c); if (t0 !== null) { anchor = c; return t0; } } return null; };
  if (CALM) return planCalm(log, ev, startOK, of, all, lastFrameT);
  if (moment === "fever" || moment === "record") {
    payoff = moment === "fever" ? of("capture", -Infinity, e => e.combo >= 8) : of("newbest");
    if (!payoff) return { ok: false, reason: `no ${moment} payoff in the take` };
    if (moment === "fever" && !of("capture", -Infinity, e => e.combo >= 5)) return { ok: false, reason: "no FEVER" };
    s = pick(all("capture", -Infinity, payoff.t - 1).filter(c => c.combo <= 3));
    if (s === null) return { ok: false, reason: "no clean opening" };
    if (all("capture", anchor.t - 1, payoff.t).some(e => !e.perfect)) return { ok: false, reason: "streak broken" };
    payoffEnd = payoff.t + (moment === "fever" ? 1300 : 1500);
    note = moment === "fever" ? "perfect streak → FEVER (combo 5) → max combo 8" : `beats the save's best (${log.clip.best}) at ${payoff.score}`;
  } else if (moment === "nearmiss" || moment === "onemore") {
    const save = of("save");
    const death = save && of("death", save.t);
    if (!death) return { ok: false, reason: "no death after the save" };
    s = pick(all("capture", save.t, death.t).slice(0, 2));
    if (s === null) return { ok: false, reason: "no clean opening" };
    if (moment === "nearmiss") {
      if (!(death.margin >= 1 && death.margin <= 12)) return { ok: false, reason: `miss margin ${death.margin}` };
      payoff = death; payoffEnd = death.t + 950;
      note = `near miss: missed by ${Math.max(1, Math.round(death.margin))} px (the game's own float)`;
    } else {
      const run2 = of("start", death.t);
      payoff = run2 && of("capture", run2.t, e => e.combo >= 5 && e.score > death.score);   // run 2 hits FEVER
      if (!payoff) return { ok: false, reason: "second run never beat the first" };
      payoffEnd = payoff.t + 1200;
      note = `run 1 dies at ${death.score}, instant restart, run 2 reaches FEVER at ${payoff.score}`;
    }
  } else if (moment === "perfects") {
    s = pick(all("capture").filter(e => e.moving && e.perfect));
    if (s === null) return { ok: false, reason: "no clean opening on moving rings" };
    const caps = all("capture", s, s + LEN.target - LEN.endCard);
    if (caps.length < 6 || caps.some(e => !e.perfect || !e.moving)) return { ok: false, reason: "chain not clean on moving rings" };
    payoff = caps[caps.length - 1]; payoffEnd = payoff.t + 900;
    note = `${caps.length} perfects in a row on moving rings`;
  }

  // protected moments: the run-up to each tap, each landing's feedback, deaths/game over/restart
  const prot = [];
  for (const e of ev) {
    if (e.type === "tap") prot.push([e.t - 450, e.t + 60]);
    if (e.type === "capture") prot.push([e.t - 50, e.t + 800]);
    if (e.type === "newbest") prot.push([e.t, e.t + 1500]);
    if (e.type === "death") { const r = of("tap", e.t, x => x.intent === "restart"); prot.push([e.t - 300, (r ? r.t : e.t + 2000) + 700]); }
  }
  prot.push([s, anchor.t + 800]);                      // the opening plays uncut
  prot.sort((a, b) => a[0] - b[0]);
  // free gaps inside [s, payoffEnd]
  const gaps = []; let cur = s;
  for (const [a, b] of prot) { if (b <= cur) continue; if (a > cur && a < payoffEnd) gaps.push([cur, Math.min(a, payoffEnd)]); cur = Math.max(cur, b); if (cur >= payoffEnd) break; }
  if (cur < payoffEnd) gaps.push([cur, payoffEnd]);
  const cuts = [];
  const cutGaps = (keep, minGap) => {
    for (const [a, b] of gaps) {
      const g = b - a, done = cuts.filter(c => c[0] >= a && c[1] <= b).reduce((n, c) => n + c[1] - c[0], 0);
      if (g < minGap) continue;
      const k = Math.floor((g - keep) / BEAT) - Math.round(done / BEAT);
      if (k < 1) continue;
      for (let i = cuts.length - 1; i >= 0; i--) if (cuts[i][0] >= a && cuts[i][1] <= b) cuts.splice(i, 1);
      const kk = k + Math.round(done / BEAT), len = kk * BEAT, c0 = a + (g - len) / 2;
      cuts.push([c0, c0 + len]);
    }
  };
  const total = () => payoffEnd - s - cuts.reduce((n, c) => n + c[1] - c[0], 0) + LEN.endCard;
  cutGaps(350, 900);                                        // dead air always goes
  if (total() > LEN.max - 300) cutGaps(120, 300);           // tighter if still long
  if (total() > LEN.max - 200) return { ok: false, reason: `too long after cuts (${(total() / 1000).toFixed(1)} s)` };
  if (total() < LEN.min + 300) payoffEnd += LEN.min + 300 - total();   // let the play run on a little
  const end = payoffEnd + LEN.endCard;
  if (end > lastFrameT) return { ok: false, reason: "take ends too early" };
  cuts.sort((a, b) => a[0] - b[0]);
  const segs = []; let a = s;
  for (const [c0, c1] of cuts) { segs.push([a, c0]); a = c1; }
  segs.push([a, end]);
  const outOf = t => { let o = 0; for (const [x, y] of segs) { if (t >= x && t <= y) return o + t - x; o += y - x; } return null; };
  const len = segs.reduce((n, [x, y]) => n + y - x, 0);
  return { ok: true, segs, len, payoffOut: outOf(payoff.t), endCardAt: len - LEN.endCard, cuts: cuts.length, note,
    events: ev.map(e => ({ ...e, out: outOf(e.t) })).filter(e => e.out !== null) };
}

/* calm-hd: one uncut range of real play from the start of the run. The hook and frame-0
   rules are the same (startOK); no beat cuts, no FEVER (combo stays under 5). */
function planCalm(log, ev, startOK, of, all, lastFrameT) {
  const moment = log.clip.moment, caps = all("capture");
  if (moment === "superlook") return planSuperlook(log, ev, startOK, of, all, lastFrameT, caps);
  if (caps.some(e => e.combo >= 5)) return { ok: false, reason: "combo reached FEVER" };
  let anchor = null, s = null;
  // nearmiss: the filmed part starts after the wide miss that spends the run's free save
  const saveEv = moment === "nearmiss" ? of("save") : null;
  if (moment === "nearmiss" && !saveEv) return { ok: false, reason: "the free save was not spent" };
  for (const c of (saveEv ? all("capture", saveEv.t) : caps).slice(0, 3)) { const t0 = startOK(c); if (t0 !== null) { anchor = c; s = t0; break; } }
  if (s === null) return { ok: false, reason: "no clean opening at the start of the run" };
  let payoff, end, note;
  if (moment === "nearmiss") {
    // payoff: a real miss 1–12 px outside the ring, the game's own "SO CLOSE!" and "Npx!" float,
    // held 1.5 s (0.9 s of the game's slow-mo, then its game-over panel) before the end card
    const death = of("death", saveEv.t);
    if (!death) return { ok: false, reason: "no miss after the save" };
    if (!(death.margin >= 1 && death.margin <= 12)) return { ok: false, reason: `miss margin ${death.margin}` };
    if (anchor.t > death.t) return { ok: false, reason: "no landing before the miss" };
    end = death.t + HOLD + LEN.endCard;
    if (end - s < LEN.min + 300) return { ok: false, reason: `miss too early (${((death.t - s) / 1000).toFixed(1)} s in)` };
    if (end - s > LEN.max - 100) return { ok: false, reason: `miss too late (${((death.t - s) / 1000).toFixed(1)} s in)` };
    const other = [...all("toast", s, end), ...all("banner", s, end), ...all("levelup", s, end)];
    if (other.length) return { ok: false, reason: "a toast or level-up in the clip" };
    if (!log.frames.some(f => f.t >= death.t && f.t <= death.t + 600 && f.texts.some(t => /px!$/.test(t[4] || "")))) return { ok: false, reason: 'no "Npx!" float on screen' };
    payoff = death;
    note = `${all("capture", s, death.t).length} landings, then a near miss: ${Math.max(1, Math.round(death.margin))} px outside the ring (the game's own "SO CLOSE!" and px float), held ${HOLD / 1000} s, no FEVER`;
  } else if (moment === "levelup" && SHORT) {
    // 12 s standard: the game's "NEW IN SHOP" banner (its whole 3.2 s, after the hook has gone) and
    // its level-up flash, in whichever order the save gives; the later one is held 1.5 s
    // save.expect "tier": the banner alone is the payoff (the level-up is out of reach of a 12 s clip)
    const tierOnly = log.clip.save && log.clip.save.expect === "tier";
    const lv = tierOnly ? null : of("levelup", s), bn = of("banner", s);
    if ((!lv && !tierOnly) || !bn) return { ok: false, reason: "no level-up or no NEW IN SHOP banner" };
    if (bn.t < s + LEN.hook + 100) return { ok: false, reason: "banner under the hook" };
    if (lv && lv.t < s + LEN.hook + 100) return { ok: false, reason: "level-up under the hook" };
    end = Math.max(bn.t + 3300, lv ? lv.t + HOLD : 0, s + LEN.min + 300 - LEN.endCard) + LEN.endCard;
    if (tierOnly) {
      if (all("levelup", s, end).length) return { ok: false, reason: "a level-up in a tier-only clip" };
      if (end - s > LEN.max - 100) return { ok: false, reason: `banner too late (${((bn.t - s) / 1000).toFixed(1)} s in)` };
      const shownT = log.frames.filter(f => f.t >= bn.t + 40 && f.t <= bn.t + 2500);
      if (!shownT.length || shownT.some(f => f.toast !== bn.txt)) return { ok: false, reason: "banner not on screen for 2.5 s" };
      const otherT = all("toast", s, end);
      if (otherT.length) return { ok: false, reason: "another toast in the clip: " + otherT[0].txt };
      const segsT = [[s, end]], outT = t => (t >= s && t <= end ? t - s : null);
      return { ok: true, segs: segsT, len: end - s, payoffOut: outT(bn.t), endCardAt: end - s - LEN.endCard, cuts: 0,
        note: `the game's banner "${bn.txt}" from ${((bn.t - s) / 1000).toFixed(1)} s for its whole 3.2 s, no FEVER`,
        events: ev.map(e => ({ ...e, out: outT(e.t) })).filter(e => e.out !== null) };
    }
    if (end - s > LEN.max - 100) return { ok: false, reason: `payoff too late (banner ${((bn.t - s) / 1000).toFixed(1)} s, level-up ${((lv.t - s) / 1000).toFixed(1)} s in)` };
    const other = all("toast", s, end);
    if (other.length) return { ok: false, reason: "another toast in the clip: " + other[0].txt };
    const shown = log.frames.filter(f => f.t >= bn.t + 40 && f.t <= bn.t + 2500);
    if (!shown.length || shown.some(f => f.toast !== bn.txt)) return { ok: false, reason: "banner not on screen for 2.5 s" };
    payoff = lv.t > bn.t ? lv : bn;
    note = `the game's banner "${bn.txt}" from ${((bn.t - s) / 1000).toFixed(1)} s for 3.2 s, level ${lv.level - 1} → ${lv.level} at ${((lv.t - s) / 1000).toFixed(1)} s, no FEVER`;
  } else if (moment === "levelup") {
    // payoff: the game's own level-up flash, then its "NEW IN SHOP" banner. The banner is the
    // point: it shows after the hook has gone (they share the strip under the score) and stays
    // its whole 3.2 s before the end card.
    const lv = of("levelup", s), bn = of("banner", s);
    if (!lv || !bn) return { ok: false, reason: "no level-up or no NEW IN SHOP banner" };
    if (bn.t < s + LEN.hook + 100) return { ok: false, reason: "banner under the hook" };
    end = Math.max(bn.t + 3300 + LEN.endCard, s + LEN.min + 300);
    if (end - s > LEN.max - 100) return { ok: false, reason: `banner too late (${((bn.t - s) / 1000).toFixed(1)} s in)` };
    const other = all("toast", s, end);
    if (other.length) return { ok: false, reason: "another toast in the clip: " + other[0].txt };
    const shown = log.frames.filter(f => f.t >= bn.t + 40 && f.t <= bn.t + 2500);
    if (!shown.length || shown.some(f => f.toast !== bn.txt)) return { ok: false, reason: "banner not on screen for 2.5 s" };
    payoff = bn;
    note = `level ${lv.level - 1} → ${lv.level} at ${((lv.t - s) / 1000).toFixed(1)} s, then the game's banner "${bn.txt}" from ${((bn.t - s) / 1000).toFixed(1)} s for 3.2 s, no FEVER`;
  } else if (moment === "newlook") {
    return planNewlook(log, ev, of, all, lastFrameT, s, anchor);
  } else if (moment === "record") {
    payoff = of("newbest");
    if (!payoff) return { ok: false, reason: "no NEW BEST" };
    end = Math.max(payoff.t + (SHORT ? HOLD : 2500) + LEN.endCard, s + LEN.min + 300);
    if (end - s > LEN.max - 100) return { ok: false, reason: `NEW BEST too late (${((payoff.t - s) / 1000).toFixed(1)} s in)` };
    note = `run from ring 1, beats the save's best (${log.clip.best}) at ${payoff.score}, no FEVER`;
  } else {
    end = s + LEN.target;
    const inClip = all("capture", s, end - LEN.endCard);
    if (inClip.length < 6) return { ok: false, reason: `only ${inClip.length} landings` };
    payoff = inClip[inClip.length - 1];
    const perf = inClip.filter(e => e.perfect).length;
    note = `rings 1–${inClip[inClip.length - 1].ring ?? inClip.length}: ${perf} perfects of ${inClip.length} landings, combo kept under FEVER`;
  }
  if (end > lastFrameT) return { ok: false, reason: "take ends too early" };
  const segs = [[s, end]], len = end - s;
  const outOf = t => (t >= s && t <= end ? t - s : null);
  return { ok: true, segs, len, payoffOut: outOf(payoff.t), endCardAt: len - LEN.endCard, cuts: 0, note,
    events: ev.map(e => ({ ...e, out: outOf(e.t) })).filter(e => e.out !== null) };
}

/* superlook (job 261220-1635): real landings 1–3 build the tier lettering (PERFECT → GREAT → AWESOME,
   each held until the next landing, about 1.5 s or more), SUPER starts on the third, and the first SUPER
   landing (homing line, gold glow, comet) is the payoff, held 1.5 s before the end card. One uncut range. */
function planSuperlook(log, ev, startOK, of, all, lastFrameT, caps) {
  // job 261220-1830: SUPER may start on any landing 2–5 (index k); the next landing is the SUPER landing, held 1.5 s
  const sup = of("super");
  if (!sup) return { ok: false, reason: "no SUPER in the take" };
  if (log.script && log.scriptClip) return planScripted(log, ev, of, all, lastFrameT, caps, sup);
  const k = caps.findIndex(c => Math.abs(sup.t - c.t) <= 120);
  if (k < 1 || k > 4) return { ok: false, reason: "SUPER did not start on landing 2 to 5" };
  if (caps.length < k + 2) return { ok: false, reason: "no SUPER landing after the SUPER start" };
  // job 261220-1925: the clip opens 0.25 s before the first release (no static orbiting); the hook sits over the action
  const tap1 = ev.find(x => x.type === "tap" && x.t < caps[0].t);
  if (!tap1) return { ok: false, reason: "no release before the first landing" };
  const s = tap1.t - 250;
  if (!caps[0].perfect) return { ok: false, reason: "first landing is not PERFECT" };
  if (caps[0].t - s > 1000) return { ok: false, reason: "first landing later than 1 s after the start" };
  const f0 = log.frames.filter(f => f.t <= s).pop();
  if (!f0 || f0.st !== "playing" || f0.scr !== null) return { ok: false, reason: "frame 0 is not play" };
  if (f0.texts.some(([x, y, w, h]) => x - w / 2 < 0 || x + w / 2 > W / PX || y - h / 2 < 0 || y + h / 2 > H / PX)) return { ok: false, reason: "frame 0: game text cut by the edge" };
  const pay = caps[k + 1];
  if (!pay.sup) return { ok: false, reason: "next landing is not a SUPER landing" };
  const wd = all("word", s, pay.t);
  const names = wd.map(w => w.txt);
  if (wd.filter(w => w.t < sup.t - 100).length < +(process.env.CLIP_MINWORDS ?? 2)) return { ok: false, reason: "too few tier words before SUPER: " + names.join(" → ") };
  const gaps = []; for (let i = 1; i <= k + 1; i++) gaps.push(caps[i].t - caps[i - 1].t);
  if (gaps.some(g => g < 1400)) return { ok: false, reason: "landings too close for each word to read 1.4 s: " + gaps.map(g => Math.round(g)).join("/") };
  const end = pay.t + HOLD + LEN.endCard;
  if (end - s < LEN.min + 200) return { ok: false, reason: `too short (${((end - s) / 1000).toFixed(1)} s)` };
  if (end - s > LEN.max - 100) return { ok: false, reason: `too long (${((end - s) / 1000).toFixed(1)} s)` };
  if (end > lastFrameT) return { ok: false, reason: "take ends too early" };
  if (log.frames.some(f => f.t >= s && f.t <= end && (f.lvl || f.toast || f.st === "dying" || f.st === "over"))) return { ok: false, reason: "a toast, level-up or death in the clip" };
  const outOf = t => (t >= s && t <= end ? t - s : null), len = end - s;
  return { ok: true, segs: [[s, end]], len, payoffOut: outOf(pay.t), endCardAt: len - LEN.endCard, cuts: 0,
    note: `landings at ${caps.slice(0, k + 2).map(c => ((c.t - s) / 1000).toFixed(1)).join(", ")} s; words ${names.join(" → ")}; SUPER starts on landing ${k + 1}, landing ${k + 2} homes, held 1.5 s`,
    events: ev.map(e => ({ ...e, out: outOf(e.t) })).filter(e => e.out !== null) };
}

/* superlook, SCRIPTED take (job 261220-2015): the clip window is the script's own (clip.startFrame to
   clip.endFrame, stepped-clock frames at 60 fps), anchored on the first scripted release. The script
   was chosen to meet the moment's rule once (find-script.mjs), so the dice-era length, word-count and
   landing-gap guards don't apply; frame 0, PERFECT first landing, SUPER landing after the start and
   "nothing covers the play" are still checked. */
function planScripted(log, ev, of, all, lastFrameT, caps, sup) {
  const sc = log.scriptClip, fms = 1000 / 60;
  const tap1 = ev.find(x => x.type === "tap");
  if (!tap1) return { ok: false, reason: "scripted take has no tap" };
  const s = tap1.t - (sc.firstRelease - sc.startFrame) * fms, end = s + (sc.endFrame - sc.startFrame) * fms;
  if (!caps[0] || !caps[0].perfect) return { ok: false, reason: "first landing is not PERFECT" };
  const k = caps.findIndex(c => Math.abs(sup.t - c.t) <= 120);
  const pay = caps[k + 1];
  if (k < 0 || !pay || !pay.sup) return { ok: false, reason: "no SUPER landing after the SUPER start" };
  if (pay.t + HOLD > end - LEN.endCard + 1) return { ok: false, reason: "SUPER landing not held 1.5 s before the end card" };
  if (end - s < LEN.min - 100 || end - s > LEN.max) return { ok: false, reason: `script window ${((end - s) / 1000).toFixed(2)} s is outside ${LEN.min / 1000}-${LEN.max / 1000} s` };
  if (end > lastFrameT + fms) return { ok: false, reason: "take ends too early" };
  const f0 = log.frames.filter(f => f.t <= s).pop();
  if (!f0 || f0.st !== "playing" || f0.scr !== null) return { ok: false, reason: "frame 0 is not play" };
  if (f0.texts.some(([x, y, w, h]) => x - w / 2 < 0 || x + w / 2 > W / PX || y - h / 2 < 0 || y + h / 2 > H / PX)) return { ok: false, reason: "frame 0: game text cut by the edge" };
  if (log.frames.some(f => f.t >= s && f.t <= end && (f.lvl || f.toast || f.st === "dying" || f.st === "over"))) return { ok: false, reason: "a toast, level-up or death in the clip" };
  const names = all("word", s, pay.t).map(w => w.txt);
  const outOf = t => (t >= s && t <= end ? t - s : null), len = end - s;
  return { ok: true, segs: [[s, end]], len, payoffOut: outOf(pay.t), endCardAt: len - LEN.endCard, cuts: 0,
    note: `scripted (seed ${log.script.seed}, ${log.script.taps.length} taps); landings at ${caps.filter(c => c.t <= end).map(c => ((c.t - s) / 1000).toFixed(1)).join(", ")} s; words ${names.join(" → ")}; SUPER starts on landing ${k + 1}, landing ${k + 2} homes`,
    events: ev.map(e => ({ ...e, out: outOf(e.t) })).filter(e => e.out !== null) };
}

/* newlook (job 261214-1341): one landing with the old skin (the hook plays over the run-up),
   then ONE cut, a whole number of beats long, over the pause panel to the home screen; the
   shop taps, the buy and the next run play uncut at the game's own speed. */
function planNewlook(log, ev, of, all, lastFrameT, s, anchor) {
  const ui = sel => ev.find(e => e.type === "ui" && e.sel.includes(sel));
  const pause = ui("#btn-pause"), home = ui("#btn-p-home"), shop = ui("#btn-unlocks"), back = ui("#btn-u-back"), play = ui("#btn-play");
  const cells = ev.filter(e => e.type === "ui" && e.sel.includes("#u-grid"));
  if (!pause || !home || !shop || !back || !play || cells.length !== 2) return { ok: false, reason: "a shop tap is missing" };
  if (anchor.t > pause.t) return { ok: false, reason: "opening landing is after the pause" };
  // the cut: from just before the pause tap to the home screen 700 ms before the Shop tap
  let c1 = shop.t - 700, k = Math.ceil((c1 - (pause.t - 50)) / BEAT), c0 = c1 - k * BEAT;
  if (SHORT) {
    // 12 s standard: the cut starts 0.7 s after the opening landing and ends on the home screen,
    // 0.5 to 0.97 s before the Shop tap (still a whole number of beats)
    c0 = anchor.t + 700; k = Math.floor((shop.t - 500 - c0) / BEAT); c1 = c0 + k * BEAT;
    if (c0 > pause.t - 30) return { ok: false, reason: "pause tap before the cut" };
  }
  if (c1 < home.t + 100) return { ok: false, reason: "home screen not up at the cut" };
  if (c0 < anchor.t + 700) return { ok: false, reason: "cut too close to the opening landing" };
  const bought = all("toast", cells[1].t - 1, cells[1].t + 200)[0], armed = all("toast", cells[0].t - 1, cells[0].t + 200)[0];
  if (!armed || !bought) return { ok: false, reason: "the game did not answer the buy taps" };
  const stray = all("toast", s).filter(e => e !== armed && e !== bought);
  if (stray.length) return { ok: false, reason: "another toast in the take: " + stray[0].txt };
  const caps2 = all("capture", play.t);
  if (caps2.length < (SHORT ? 2 : 3)) return { ok: false, reason: "too few landings with the new skin" };
  const lenTo = t => c0 - s + t - c1;
  // end card after the third landing with the new skin (or later, to reach the shortest length)
  // 12 s standard: two landings with the new skin, the first held 1.5 s
  let end = (SHORT ? Math.max(caps2[0].t + HOLD, caps2[1].t + 900) : caps2[2].t + 900) + LEN.endCard;
  if (lenTo(end) < LEN.min + 300) end += LEN.min + 300 - lenTo(end);
  if (lenTo(end) > LEN.max - 100) return { ok: false, reason: `too long (${(lenTo(end) / 1000).toFixed(1)} s)` };
  if (end > lastFrameT) return { ok: false, reason: "take ends too early" };
  if (log.frames.some(f => f.t >= s && f.t <= end && (f.lvl || f.st === "dying" || f.st === "over"))) return { ok: false, reason: "a level-up or a death in the clip" };
  const inClip = all("capture", play.t, end - LEN.endCard), payoff = inClip[inClip.length - 1];
  const segs = [[s, c0], [c1, end]], len = lenTo(end);
  const outOf = t => (t >= s && t <= c0 ? t - s : t >= c1 && t <= end ? c0 - s + t - c1 : null);
  const note = `old skin lands once; 1 cut of ${k} beats (pause panel → home); Shop → ${cells[0].name} "${cells[0].txt}" → "${armed.txt}" → "${bought.txt}" → Back → PLAY; ${inClip.length} landings (${inClip.filter(e => e.perfect).length} perfect) with the new skin`;
  return { ok: true, segs, len, payoffOut: outOf(payoff.t), endCardAt: len - LEN.endCard, cuts: 1, note,
    shop: { from: outOf(c1), to: outOf(play.t), item: cells[0].name, cell: cells[0].txt, armed: armed.txt, bought: bought.txt },
    events: ev.map(e => ({ ...e, out: outOf(e.t) })).filter(e => e.out !== null) };
}

export const OPEN_MS = 2600;      // the first landing comes this long after frame 0 (hook shows 0–2.5 s)
const DOT_V = 9 + 3;                // CONFIG.DOT_R plus a margin, virtual units

/* Returns startOK(capture) → the clip start (epoch ms) or null. A start is clean when, for the
   hook's 2.5 s: no landing happens, the game is in play with no panel (game over, pause, shop)
   on screen, no ring or the orbiter is inside the hook band; and frame 0 has no game text cut
   by the frame edge. */
export function makeStartCheck(log, band) {
  const fr = log.frames, caps = log.events.filter(e => e.type === "capture");
  const vw = W / PX, vh = H / PX;
  const at = t => { let i = 0; while (i + 1 < fr.length && fr[i + 1].t <= t) i++; return i; };
  return cap => {
    const s = cap.t - OPEN_MS, e = s + LEN.hook;
    if (s < fr[0].t) return null;
    if (caps.some(c => c.t > s - 400 && c.t < cap.t)) return null;
    const i0 = at(s);
    if (fr[i0].texts.some(([x, y, w, h]) => x - w / 2 < 0 || x + w / 2 > vw || y - h / 2 < 0 || y + h / 2 > vh)) return null;
    for (let i = i0; i < fr.length && fr[i].t <= e + 20; i++) if (!frameClear(fr[i], band)) return null;
    return s;
  };
}
export function frameClear(f, band) {
  if (f.st !== "playing" || f.scr !== null) return false;
  const inBand = (y, r) => (y + r) * PX > band[0] && (y - r) * PX < band[1];
  if (inBand(f.y, DOT_V)) return false;
  return !f.rings.some(([, y, r]) => inBand(y, r));
}

/* Build the text-free master from a take and a plan. Returns per-frame timeline. */
export function renderMaster(takeDir, plan, outFile) {
  const log = JSON.parse(fs.readFileSync(path.join(takeDir, "log.json")));
  const frames = JSON.parse(fs.readFileSync(path.join(takeDir, "frames.json")));
  const nOut = Math.round(plan.len / 1000 * FPS);
  const seq = path.join(takeDir, "seq");
  fs.rmSync(seq, { recursive: true, force: true }); fs.mkdirSync(seq);
  const srcOf = k => { let o = k * 1000 / FPS; for (const [x, y] of plan.segs) { if (o < y - x) return x + o; o -= y - x; } const l = plan.segs[plan.segs.length - 1]; return l[1]; };
  const timeline = [];
  let fi = 0, li = 0, seqExt = ".jpg";
  for (let k = 0; k < nOut; k++) {
    const src = srcOf(k);
    // the frame on screen at src: the last one composited at or before it
    if (frames[fi].ts > src) fi = 0;
    while (fi + 1 < frames.length && frames[fi + 1].ts <= src + 8) fi++;
    if (log.frames[li].t > src) li = 0;
    while (li + 1 < log.frames.length && log.frames[li + 1].t <= src) li++;
    const ext = path.extname(frames[fi].file), dst = path.join(seq, String(k).padStart(5, "0") + ext);
    seqExt = ext;
    try { fs.linkSync(path.join(takeDir, "frames", frames[fi].file), dst); } catch { fs.copyFileSync(path.join(takeDir, "frames", frames[fi].file), dst); }
    const g = log.frames[li];
    const r1 = v => Math.round(v * PX);
    timeline.push({ k, src, frame: frames[fi].file, st: g.st, scr: g.scr, dot: [g.x * PX, g.y * PX], score: g.score, combo: g.combo,
      rings: g.rings.map(([x, y, r]) => [r1(x), r1(y), r1(r)]), texts: g.texts.map(([x, y, w, h, txt]) => [r1(x), r1(y), r1(w), r1(h), txt]) });
  }
  // audio: the game's own output, same ranges
  const am = JSON.parse(fs.readFileSync(path.join(takeDir, "audio.json")));
  const raw = fs.readFileSync(path.join(takeDir, "audio.f32"));
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const f0 = am.chunks[0].f0, lastC = am.chunks[am.chunks.length - 1], nCtx = lastC.f0 + lastC.n - f0;
  const ctxPcm = new Float32Array(nCtx * 2);
  for (const c of am.chunks) ctxPcm.set(pcm.subarray(c.at * 2, (c.at + c.n) * 2), (c.f0 - f0) * 2);
  const sr = am.sr, idx = t => Math.round((t - am.epochOfCtxFrame0) / 1000 * sr) - f0;
  const nSamp = Math.round(nOut / FPS * sr), out = new Float32Array(nSamp * 2), XF = Math.round(0.010 * sr);
  let pos = 0;
  plan.segs.forEach(([x, y], j) => {
    const i0 = idx(x), n = Math.min(Math.round((y - x) / 1000 * sr), nSamp - pos);
    for (let i = 0; i < n; i++) {
      const si = i0 + i;
      let l = si >= 0 && si < nCtx ? ctxPcm[si * 2] : 0, r = si >= 0 && si < nCtx ? ctxPcm[si * 2 + 1] : 0;
      if (j > 0 && i < XF) {               // crossfade from the previous range's continuation
        const w = i / XF, pi = idx(plan.segs[j - 1][1]) + i;
        const pl = pi >= 0 && pi < nCtx ? ctxPcm[pi * 2] : 0, pr = pi >= 0 && pi < nCtx ? ctxPcm[pi * 2 + 1] : 0;
        l = pl * (1 - w) + l * w; r = pr * (1 - w) + r * w;
      }
      out[(pos + i) * 2] = l; out[(pos + i) * 2 + 1] = r;
    }
    pos += n;
  });
  const wav = path.join(takeDir, "audio.wav");
  writeWav(wav, out, sr);
  const dur = (nOut / FPS).toFixed(4);
  ff(["-y", "-framerate", String(FPS), "-i", path.join(seq, "%05d" + seqExt), "-i", wav,
    "-vf", `scale=${W}:${H}:flags=lanczos,format=yuv420p`, "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", MASTER_CRF,
    "-profile:v", "high", "-c:a", "aac", "-b:a", "192k", "-t", dur, "-movflags", "+faststart", outFile]);
  return timeline;
}

/* Burn hook, pill and end card onto a master. The end card sits on a still of the clip's
   last gameplay frame, blurred and darkened so no game text reads through it. */
export function burn(master, ov, outFile, plan) {
  const E = (plan.endCardAt / 1000).toFixed(3), hookEnd = LEN.hook / 1000, pillFrom = LEN.pillFrom / 1000;
  const dur = (Math.round(plan.len / 1000 * FPS) / FPS).toFixed(4);
  const endStill = outFile.replace(/\.mp4$/, ".endcard.png");
  ff(["-y", "-ss", E, "-i", master, "-i", ov.end, "-filter_complex",
    `[0]scale=${W}:${H},boxblur=luma_radius=48:luma_power=3:chroma_radius=24:chroma_power=2,eq=brightness=-0.12:saturation=0.85[b];[b][1]overlay,format=rgba`,
    "-frames:v", "1", endStill]);
  ff(["-y", "-i", master, "-loop", "1", "-i", ov.hook, "-loop", "1", "-i", ov.pill, "-loop", "1", "-i", endStill,
    "-filter_complex",
    `[1]format=rgba,fade=out:st=${hookEnd - 0.2}:d=0.2:alpha=1[h];[2]format=rgba,fade=in:st=${pillFrom}:d=0.15:alpha=1[p];` +
    `[3]format=rgba,fade=in:st=${E}:d=0.4:alpha=1[e];` +
    `[0][h]overlay=enable='lt(t,${hookEnd})'[a];[a][p]overlay=enable='between(t,${pillFrom},${E})'[b];[b][e]overlay=enable='gte(t,${E})',format=yuv420p[v]`,
    "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "slow", "-crf", CRF, "-profile:v", "high", "-r", String(FPS),
    ...(CALM ? ["-x264-params", "aq-mode=3", "-g", String(FPS * 2)] : []), "-c:a", "copy", "-t", dur, "-movflags", "+faststart", outFile]);
  fs.rmSync(endStill, { force: true });
}

// CLIP_FF_THREADS: a rented container shows all the host's cores but may only use a few of them
export function ff(args) {
  const th = process.env.CLIP_FF_THREADS ? ["-threads", process.env.CLIP_FF_THREADS] : [];
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args.slice(0, -1), ...th, args[args.length - 1]], { stdio: ["ignore", "inherit", "inherit"] });
}

function writeWav(file, f32, sr) {
  const n = f32.length, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(f32[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}
