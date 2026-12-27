#!/usr/bin/env node
// Celebrations (2026-12-20): premium praise lettering, the reward hierarchy and the celebration queue (Cele).
//   · hierarchy: ×2 PERFECT … ×8 LEGENDARY map to tiers t2..t8; LEGENDARY only at COMBO_MAX
//   · every STR language has every celebration word (words[1..7], SUPER, NEW BEST, BRILLIANT, SAVED, SO CLOSE, FEVER)
//   · the queue never drops SUPER or NEW BEST (fixed cases + a seeded fuzz), each shown word clears within ~1 s
//   · the baked sprite cache stays bounded (many words, language switches)
//   · after warm-up, frames full of celebrations build no gradient and no canvas (0 alloc, no first-use bake)
//   · scoring unchanged: the same forced PERFECT streak scores the same with celebrations stubbed out
// Usage: node tools/test-celebrate.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const g = boot(new Map(), { seed: 11, globals: { location: { protocol: "file:", search: "?classic=1" } } });
if (g.error) { console.log("FAIL: game didn't boot: " + g.error.message); process.exit(1); }
const { Game, S, CONFIG } = g;
const Cele = g.run("Cele"), STR = g.run("STR"), KEYS = g.run("CELE_TIER_KEYS"), STY = g.run("CELE_STYLES"), Lang = g.run("Lang");
const forcedPerfect = () => { const d = Game.dot; d.mode = "orbit"; d.x = Game.next.x; d.y = Game.next.y; Game.capture(0); Game.fx.hitstop = 0; };
const tick = (s, f) => { for (let t = 0; t < s; t += 1 / 60) { Game.time += 1 / 60; g.run("Juice").update(1 / 60); if (f) f(); } };

// 1. hierarchy
const want = ["t2", "t3", "t4", "t5", "t6", "t7", "t8"];
ok(JSON.stringify(KEYS.slice(2)) === JSON.stringify(want) && KEYS.length === CONFIG.COMBO_MAX + 1, "combo ×2..×8 map to tiers t2..t8 (PERFECT … LEGENDARY)");
ok(Object.keys(STY).filter(k => STY[k].legend).join() === "t8", "the LEGENDARY treatment belongs to t8 only");
const sizes = want.map(k => STY[k].size);
ok(sizes.every((v, i) => i === 0 || v > sizes[i - 1]) && want.every((k, i) => i === 0 || STY[k].glints >= STY[want[i - 1]].glints), "each tier is bigger and never has fewer glints than the one below");
CONFIG.SUPER_CHANCE = [0, 0];
Game.startRun(); S.best = 1e9;
const seenTier = [];
for (let i = 0; i < 11; i++) { forcedPerfect(); tick(0.3); seenTier.push(Cele.cur.on ? Cele.cur.st : "-"); }
// 2026-12-20 (Eugene): the word follows the real-PERFECT streak; LEGENDARY only on the LEGENDARY_STREAK-th in a row
ok(CONFIG.LEGENDARY_STREAK === 10 && seenTier.join() === "t2,t3,t4,t5,t6,t7,t7,t7,t7,t8,t8", `a PERFECT streak climbs the ladder, LEGENDARY on the 10th in a row (${seenTier.join()})`);
ok(Game.peakTier === CONFIG.COMBO_MAX && String(g.run("Daily.tier(Game.peakTier)")).startsWith("LEGEND"), "breakdown/share tier = the run's peak streak tier (LEGENDARY)");
// a plain landing resets the streak; SUPER landings neither count nor break it
Game.startRun(); for (let i = 0; i < 9; i++) forcedPerfect();
Game.capture(Game.next.r * 0.9); Game.fx.hitstop = 0; forcedPerfect();
ok(Game.tierRun === 1 && Game.peakTier === CONFIG.COMBO_MAX - 1, `9 PERFECTs, a plain landing, a PERFECT: streak back to 1, peak tier ×${Game.peakTier} (no LEGENDARY)`);
CONFIG.SUPER_CHANCE = [1, 1]; Game.startRun(); Game.superEndT = -1e9; forcedPerfect(); forcedPerfect();
const run0 = Game.tierRun; let n = 0; while (Game.superLeft > 0 && n++ < 20) forcedPerfect();
ok(Game.tierRun === run0 && n > 0, `SUPER landings (${n}) leave the real-PERFECT streak at ${run0}`);
CONFIG.SUPER_CHANCE = [0, 0];
ok(Cele.legendFull === false, "staying at the max combo keeps LEGENDARY (lighter); the full payoff is for reaching it");

// 2. every language has every word
const need = ["super", "say_new_best", "super_end", "saved", "so_close", "fever"];
for (const lang of Object.keys(STR)) {
  const L = STR[lang], W = L.words || [];
  const gaps = need.filter(k => !L[k]);
  const wordsOk = W.length === CONFIG.COMBO_MAX && W.slice(1).every(w => typeof w === "string" && w.trim().length > 0);
  ok(!gaps.length && wordsOk, `STR.${lang}: words ×2..×8 and ${need.join(", ")} present${gaps.length ? " (missing " + gaps + ")" : ""}`);
}

// 3. queue: SUPER and NEW BEST never dropped
const watch = () => { const seen = []; return { seen, f() { const c = Cele.cur; if (c.on && c.age >= 0 && seen[seen.length - 1] !== c.st) seen.push(c.st); } }; };
Cele.reset();
let w = watch();
Cele.push("GREAT!", "t3", CONFIG.JUICE_WORD_DELAY_S); Cele.push("SUPER!", "super"); Cele.push("NEW BEST!", "best");
tick(2.5, w.f);
ok(w.seen.includes("super") && w.seen.includes("best") && w.seen.indexOf("super") < w.seen.indexOf("best"), `combo word + SUPER + NEW BEST on one landing: SUPER then NEW BEST both shown (${w.seen.join(" → ")})`);
Cele.reset(); w = watch();
Cele.push("SUPER!", "super"); tick(0.05, w.f); Cele.push("NEW BEST!", "best"); tick(0.2, w.f);
ok(Cele.prev.on === false && Cele.cur.st === "super", "a NEW BEST arriving 50 ms into SUPER waits: SUPER keeps the screen for its minimum");
tick(0.3, w.f);
ok(Cele.cur.st === "best" && Cele.prev.on && Cele.prev.st === "super", "…then NEW BEST enters while SUPER slides up above it (stacked)");
// real game path: SUPER start and NEW BEST on the same landing
CONFIG.SUPER_CHANCE = [1, 1];
Game.startRun(); Game.superEndT = -1e9; S.best = 5; Game.score = 2; Game.beatBestThisRun = false;
w = watch(); forcedPerfect(); forcedPerfect(); tick(2.5, w.f);     // 2nd landing: combo 3 starts SUPER and passes the best
ok(Game.superLeft > 0 && w.seen.includes("super") && w.seen.includes("best"), `in play, SUPER start + live NEW BEST on one landing: both shown (${w.seen.join(" → ")})`);
CONFIG.SUPER_CHANCE = [0, 0];
// seeded fuzz: random bursts of pushes; every prio-3 push reaches the screen; every shown word clears ≤ CELE_LIFE_S
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
const kinds = ["t2", "t3", "t5", "t7", "t8", "super", "best", "end", "saved", "close"];
let pushedMajor = 0, shownMajor = 0, longest = 0, waitMax = 0;
Cele.reset();
for (let round = 0; round < 400; round++) {
  const burst = 1 + Math.floor(rnd() * 3), ids = [];
  for (let i = 0; i < burst; i++) {
    const st = kinds[Math.floor(rnd() * kinds.length)], txt = st + "#" + round + "." + i;
    Cele.push(txt, st, rnd() < 0.5 ? CONFIG.JUICE_WORD_DELAY_S : 0);
    if (STY[st].prio === 3) { pushedMajor++; ids.push({ txt, t: Cele.t }); }
  }
  const gap = 0.15 + rnd() * 1.2;
  for (let t = 0; t < gap; t += 1 / 60) {
    Cele.update(1 / 60);
    const c = Cele.cur;
    if (c.on) longest = Math.max(longest, c.age);
    for (let i = ids.length - 1; i >= 0; i--) if (c.on && c.txt === ids[i].txt && c.age >= 0) { shownMajor++; waitMax = Math.max(waitMax, Cele.t - ids[i].t); ids.splice(i, 1); }
  }
  // carry anything still waiting into the next round's check
  for (const id of ids) {
    for (let t = 0; t < 3 && !(Cele.cur.on && Cele.cur.txt === id.txt); t += 1 / 60) Cele.update(1 / 60);
    if (Cele.cur.on && Cele.cur.txt === id.txt) { shownMajor++; waitMax = Math.max(waitMax, Cele.t - id.t); }
  }
}
ok(pushedMajor > 50 && shownMajor === pushedMajor, `fuzz: ${shownMajor}/${pushedMajor} SUPER / NEW BEST pushes reached the screen (never dropped)`);
ok(longest <= CONFIG.CELE_LIFE_S + 1e-9, `fuzz: no word stays on screen longer than ${CONFIG.CELE_LIFE_S}s (longest ${longest.toFixed(2)}s)`);
ok(waitMax <= CONFIG.CELE_QUEUE_MAX * CONFIG.CELE_MIN_SHOW_S + CONFIG.CELE_LIFE_S, `fuzz: a SUPER / NEW BEST waits at most ${waitMax.toFixed(2)}s before it shows`);
ok(CONFIG.CELE_LEGEND_S <= 0.7 && CONFIG.CELE_LEGEND_EDGE_S <= 0.7, "LEGENDARY word and edge energy clear by ~700 ms");

// 4. sprite cache bounded
for (let i = 0; i < 200; i++) Cele.sprite("WORD" + i, kinds[i % kinds.length]);
ok(Cele.cache.size <= CONFIG.CELE_CACHE_MAX, `200 distinct words leave ${Cele.cache.size} sprites cached (max ${CONFIG.CELE_CACHE_MAX})`);
for (const lang of Object.keys(STR)) Lang.set(lang);
ok(Cele.cache.size <= CONFIG.CELE_CACHE_MAX && Cele.lang === Object.keys(STR).at(-1), `switching through ${Object.keys(STR).length} languages rebakes the set, cache ${Cele.cache.size} ≤ ${CONFIG.CELE_CACHE_MAX}`);
const W = STR[Cele.lang].words;
ok(W.slice(1).every((t, i) => Cele.cache.has(Cele.key(t, KEYS[i + 2]))) && Cele.cache.has(Cele.key(STR[Cele.lang].super, "super")) && Cele.cache.has(Cele.key(STR[Cele.lang].say_new_best, "best")),
  "the language's whole set is pre-baked (no first-use bake in play)");
Lang.set("en");

// 5. 0 alloc per frame with celebrations running (same counting stub as test-render)
let made = 0, canvases = 0;
const counting = () => {
  const store = {}; const fn = function () { return counting(); };
  return new Proxy(fn, { get(t, k) {
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => { made++; return { addColorStop() {} }; };
    if (k === Symbol.toPrimitive) return () => 0; if (k === "then") return undefined;
    if (k in store) return store[k]; return (store[k] = counting());
  }, set(t, k, v) { store[k] = v; return true; } });
};
g.ctx.document.createElement = tag => { if (tag !== "canvas") return counting(); canvases++; return { width: 0, height: 0, getContext: () => counting() }; };
Game.ctx = counting(); S.lowFX = false;
g.run("Look.bg=null; for (const c of [Look.glowCache, Look.hazeCache, Look.innerCache, Look.orbCache]) c.clear(); Look.goldGrad=null; Cele.k=0; Cele.glint=null; Cele.meas=null; Look.warm();");
CONFIG.SUPER_CHANCE = [1, 1];
const frames = n => { for (let i = 0; i < n; i++) { Game.time += 1 / 60; Game.update(1 / 60); Game.render(); } };
g.run("globalThis.__bakes=0; const __b=Cele.bake; Cele.bake=function(t,s){ globalThis.__bakes++; return __b.call(this,t,s); };");
const playAll = () => {      // SUPER, NEW BEST, every tier, LEGENDARY reached and held, SAVED
  Game.startRun(); Game.superEndT = -1e9 - Game.time; S.best = 5; Game.score = 2; Game.beatBestThisRun = false;
  frames(1);
  for (let i = 0; i < 22; i++) { forcedPerfect(); frames(25); }
  g.run("Juice").saved(Game.cur, 3); frames(30);
};
playAll();
ok(Game.peakTier === CONFIG.COMBO_MAX, "the frame test reached LEGENDARY");
ok(g.run("globalThis.__bakes") === 0, `no lettering was baked during play (first-use bakes: ${g.run("globalThis.__bakes")})`);
const m0 = made, c0 = canvases;
Game.superEndT = -1e9; playAll();      // second pass: anything the rest of the renderer bakes on first use is warm now
ok(made === m0 && canvases === c0, `celebration frames built ${made - m0} gradient(s), ${canvases - c0} canvas(es) (want 0)`);
ok(Cele.cache.size <= CONFIG.CELE_CACHE_MAX, "cache still bounded after play");

// 6. scoring unchanged with celebrations stubbed out
CONFIG.SUPER_CHANCE = [0, 0];
const scoreRun = () => { Game.startRun(); for (let i = 0; i < 12; i++) forcedPerfect(); return [Game.score, Game.combo, Game.peakCombo].join(); };
const a = scoreRun();
g.run("globalThis.__push=Cele.push; Cele.push=()=>{}; globalThis.__leg=Cele.legendary; Cele.legendary=()=>{};");
const b = scoreRun();
g.run("Cele.push=globalThis.__push; Cele.legendary=globalThis.__leg;");
ok(a === b, `scoring is the same with and without celebrations (${a})`);

console.log(fails ? `CELEBRATE TEST: FAILED (${fails})` : "CELEBRATE TEST: OK");
process.exit(fails ? 1 : 0);
