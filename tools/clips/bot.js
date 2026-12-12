/* Orbit Rush clip tool: the scripted player (brief 014).
   Runs inside the page. It READS game state (the traffic light via
   Game.predictRelease(), the dot, the score) to choose when to tap, and taps
   only through the game's own input: a pointerdown on the canvas, or Space on
   the game-over screen. It never writes to Game, S, CONFIG or the save.

   Intents, one per tap, in order:
     p        a PERFECT (taps when the traffic light says perfect)
     n        a near miss: a miss the light predicts passes 2..12 px outside the ring
     x        a plain miss, 32..60 px outside the ring (no "SO CLOSE" effects)
     m        a wide miss (used to spend the free save before the filmed part)
     restart  on the game-over screen: Space, once the game's own 450 ms guard is over
   After the list runs out the bot keeps tapping perfects. */
window.__clipBot = function (intents, opts) {
  const bot = { intents: intents.slice(), i: 0, frames: [], events: [], lastPerp: null, waitUntil: 0 };
  const c = document.getElementById("game");
  const now = () => performance.now();
  const prev = { st: Game.state, score: Game.score, combo: Game.combo, saves: Game.savesLeft, best: Game.beatBestThisRun, runs: S.runsPlayed, rp: Game.runPerfects };
  const screenShown = () => { for (const id of ["start", "over", "pause", "unlocks"]) if (!document.getElementById(id).classList.contains("hidden")) return id; return null; };
  bot.waitUntil = now() + (opts.firstTapDelayMs || 0);
  if (Game.state === "playing") bot.events.push({ t: now(), type: "start" });  // the run PLAY just started
  const ev = (type, extra) => bot.events.push(Object.assign({ t: now(), type }, extra));
  const tap = intent => { ev("tap", { intent, ring: Game.rings }); c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "touch", isPrimary: true })); };

  function step() {
    requestAnimationFrame(step);
    const d = Game.dot, t = now();
    // per-frame log (virtual units; the editor converts to pixels)
    const ac = Audio2.ctx;
    bot.frames.push({ t, st: Game.state, mode: d.mode, x: d.x, y: d.y - Game.camY, score: Game.score, combo: Game.combo,
      scr: screenShown(), ac: ac ? ac.currentTime : null, next: Game.next ? { moving: Game.next.moveAmp > 0 } : null });
    // events from state changes
    if (S.runsPlayed !== prev.runs) ev("start");
    if (Game.score > prev.score && Game.state === "playing") ev("capture", { perfect: Game.runPerfects !== prev.rp, score: Game.score, combo: Game.combo, moving: !!(Game.cur && Game.cur.moveAmp > 0) });
    if (Game.savesLeft < prev.saves) ev("save");
    if (Game.beatBestThisRun && !prev.best) ev("newbest", { score: Game.score });
    if (Game.state === "dying" && prev.st !== "dying") ev("death", { margin: Game.missMargin, score: Game.score });
    if (Game.state === "over" && prev.st !== "over") ev("over", { score: Game.score });
    Object.assign(prev, { st: Game.state, score: Game.score, combo: Game.combo, saves: Game.savesLeft, best: Game.beatBestThisRun, runs: S.runsPlayed, rp: Game.runPerfects });

    if (t < bot.waitUntil) return;
    const intent = bot.i < bot.intents.length ? bot.intents[bot.i] : "p";
    if (Game.state === "over") {
      if (intent === "restart" && t - (UI.overShownAt || 0) > (opts.restartDelayMs || 600)) {
        ev("tap", { intent });
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
        bot.i++; bot.waitUntil = t + 400; bot.lastPerp = null;
      }
      return;
    }
    if (Game.state !== "playing" || d.mode !== "orbit" || Game.fx.hitstop > 0 || intent === "restart") return;
    const res = Game.predictRelease(), ring = Game.next;
    const margin = Game.sim.minDist - ring.r;
    let go = false;
    if (intent === "p") {
      // a perfect, nudged toward the centre: tap on the first perfect frame if it is
      // already well inside, else on the next one (the light moves ~1/3 of the window a frame)
      go = res === "perfect" && (Game.sim.perp <= ring.r * ring.pf * 0.6 || bot.lastPerp !== null);
      bot.lastPerp = res === "perfect" ? Game.sim.perp : null;
    } else {
      if (intent === "n") go = res === "miss" && margin >= 2 && margin <= 12;
      if (intent === "x") go = res === "miss" && margin >= 32 && margin <= 60;   // past NEAR_MISS_SHOW_PX: a plain miss, no "SO CLOSE"
      if (intent === "m") go = res === "miss" && margin > 60;
    }
    if (go) { tap(intent); bot.i++; bot.lastPerp = null; }
  }
  requestAnimationFrame(step);
  window.__bot = bot;
  return true;
};
