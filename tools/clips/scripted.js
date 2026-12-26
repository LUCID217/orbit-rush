/* Orbit Rush clip tool: SCRIPTED takes (2026-12-20, replaces dice-based bot takes).
   Runs inside the page, after clock.js. A take is { seed, taps: [frame, ...] }: the run's
   gameplay seed (Game.runSeed, set before PLAY) and the stepped-clock frames on which the
   player taps. Frame k = the k-th __clock.step() after window.__clipScript() is installed
   (the recorder installs it right after PLAY has started the run). A tap on frame k is
   dispatched just BEFORE step k runs, outside requestAnimationFrame, so the order against
   the game's own frame callback never matters.

   Modes:
     play  fire cfg.taps exactly; nothing else touches the game
     find  choose taps with the bot's own aim (perfect light, nudged to the centre), with a
           calm minimum gap after each landing; find-script.mjs freezes them into a script
   Both modes keep the same event log (frame of each): tap, landing (perfect, combo, tier
   word rank, score, super), word (the big centre word the game shows: PERFECT!, GREAT!,
   SUPER!, BRILLIANT! ...), super (SUPER started, landings it will last), superEnd, save
   (free save spent = a miss), death, over, levelup, toast. It reads game state only;
   the one write is the tap, through the game's own input (pointerdown on the canvas).
   If window.__bot exists (bot.js installed log-only by record.mjs), taps are also pushed
   into its event list so edit.mjs sees them. */
window.__clipScript = function (cfg) {
  if (window.__script) return window.__script;
  const sc = { k: 0, events: [], taps: [], cfg, lastLand: -1e9, lastPerp: null };
  const want = (cfg.taps || []).slice().sort((a, b) => a - b);
  const c = document.getElementById("game");
  const ev = (type, x) => sc.events.push(Object.assign({ f: sc.k, type }, x || {}));
  const snap = () => ({ st: Game.state, rings: Game.rings, rp: Game.runPerfects, saves: Game.savesLeft, sl: Game.superLeft,
    word: Cele.cur.on && Cele.cur.age >= 0 ? Cele.cur.txt + "|" + Cele.cur.born : "", level: S.level });
  let prev = snap();
  const seenToasts = new WeakSet();
  for (const el of document.querySelectorAll("#toasts > *")) seenToasts.add(el);

  function tap() {
    ev("tap", { ring: Game.rings });
    sc.taps.push(sc.k);
    if (window.__bot) window.__bot.events.push({ t: performance.now(), type: "tap", intent: "script", ring: Game.rings });
    c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "touch", isPrimary: true }));
  }

  // find mode: the bot's aim (bot.js intent "p"), plus a calm gap after each landing
  function decide() {
    const f = cfg.find || {};
    const d = Game.dot;
    if (Game.state !== "playing" || d.mode !== "orbit" || Game.fx.hitstop > 0) return false;
    if (sc.k < (f.minFirst || 0) || sc.k - sc.lastLand < (f.gap || 0)) { sc.lastPerp = null; return false; }
    if (Game.superLeft > 0) return sc.k - sc.lastLand >= (f.superGap || f.gap || 0);   // SUPER: every shot homes in
    const res = Game.predictRelease(), ring = Game.next;
    const go = res === "perfect" && (Game.sim.perp <= ring.r * ring.pf * 0.6 || sc.lastPerp !== null);
    sc.lastPerp = res === "perfect" ? Game.sim.perp : null;
    // opt-in (live-build search, job 261225-1220): past f.hitAfter frames of waiting (f.firstHitAfter before
    // landing 1) take a plain hit too, on the second frame in a row that captures. Never a miss.
    if (f.hitAfter != null) {
      const waited = sc.lastLand < 0 ? sc.k : sc.k - sc.lastLand, from = sc.lastLand < 0 ? f.firstHitAfter : f.hitAfter;
      const captures = res === "hit" || res === "perfect", second = captures && sc.lastCap === sc.k - 1;
      sc.lastCap = captures ? sc.k : null;
      if (!go && res === "hit" && second && waited >= from) return true;
    }
    return go;
  }

  function observe() {
    const n = snap();
    if (n.rings > prev.rings) {
      sc.lastLand = sc.k;
      const perfect = n.rp > prev.rp, inSuper = prev.sl > 0;
      ev("landing", { n: n.rings, perfect, combo: Game.combo, tier: Game.tierRank(), score: Game.score, super: inSuper ? Game.superHits : 0 });
    }
    if (n.sl > 0 && prev.sl === 0) ev("super", { left: n.sl, at: n.rings });
    if (n.sl === 0 && prev.sl > 0) ev("superEnd", { at: n.rings });
    if (n.word && n.word !== prev.word) ev("word", { txt: Cele.cur.txt, style: Cele.cur.st });   // the big centre word, the frame it first shows
    if (n.saves < prev.saves) ev("save");
    if (n.st === "dying" && prev.st !== "dying") ev("death", { margin: Game.missMargin });
    if (n.st === "over" && prev.st !== "over") ev("over", { score: Game.score });
    if (n.level !== prev.level) ev("levelup", { level: n.level });
    for (const el of document.querySelectorAll("#toasts > *")) if (!seenToasts.has(el)) { seenToasts.add(el); ev("toast", { txt: el.textContent }); }
    prev = n;
  }

  const step = window.__clock.step;
  window.__clock.step = async function () {
    if (cfg.mode === "play") { while (want.length && want[0] <= sc.k) { want.shift(); tap(); } }
    else if (decide()) tap();
    const vt = await step();
    sc.k++;
    observe();
    return vt;
  };
  window.__script = sc;
  return sc;
};
