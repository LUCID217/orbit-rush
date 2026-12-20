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
     h        a plain landing well inside the ring (no PERFECT, no combo step up)
     (opts.minGapMs: a "p" waits at least this long after the last landing)
     restart  on the game-over screen: Space, once the game's own 450 ms guard is over
     hold     don't tap for opts.holdMs (a player lining up the next shot): the clip's
              hook plays over this, so no landing moves a ring under it
     { ui: selector, after: ms }   click one of the game's own DOM buttons (pause, Home,
              Shop, a shop tab, a shop cell, Back, PLAY), `after` ms after the last action
              or landing (job 261214-1341, moment newlook)
   It also logs what the game shows on its own: a level-up ("levelup"), the "NEW IN SHOP"
   banner ("banner": the toast whose text is the game's own new_in_shop line for the next
   tier) and any other toast ("toast").
   After the list runs out the bot keeps tapping perfects. */
window.__clipBot = function (intents, opts) {
  const bot = { intents: intents.slice(), i: 0, frames: [], events: [], lastPerp: null, waitUntil: 0 };
  const c = document.getElementById("game");
  const now = () => performance.now();
  const prev = { st: Game.state, score: Game.score, combo: Game.combo, saves: Game.savesLeft, best: Game.beatBestThisRun, runs: S.runsPlayed, rp: Game.runPerfects };
  // text widths from our own canvas (the game's canvas state is left alone)
  const mctx = document.createElement("canvas").getContext("2d"), wCache = new Map();
  const textW = (txt, size) => { const k = size + "|" + txt; if (!wCache.has(k)) { mctx.font = `900 ${size}px system-ui,sans-serif`; wCache.set(k, mctx.measureText(txt).width); } return wCache.get(k); };
  const screenShown = () => { for (const id of ["start", "over", "pause", "unlocks"]) if (!document.getElementById(id).classList.contains("hidden")) return id; return null; };
  bot.waitUntil = now() + (opts.firstTapDelayMs || 0);
  bot.lastAct = now();
  // the game's own words for the next tier's banner (read only)
  let bannerTxt = ""; try { bannerTxt = tr("new_in_shop", { name: trailItem(unlockedCount()).name }); } catch (e) { /* the new look has no such banner */ }
  const seenToasts = new WeakSet();
  prev.level = S.level;
  if (Game.state === "playing") bot.events.push({ t: now(), type: "start" });  // the run PLAY just started
  const ev = (type, extra) => bot.events.push(Object.assign({ t: now(), type }, extra));
  const tap = intent => { ev("tap", { intent, ring: Game.rings }); c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "touch", isPrimary: true })); };

  function step() {
    requestAnimationFrame(step);
    const d = Game.dot, t = now();
    // per-frame log (virtual units; the editor converts to pixels)
    const ac = Audio2.ctx;
    // what is on screen, in virtual units (the editor turns them into pixels): rings as
    // [x, y, outer radius incl. glow/orbit path], game text as [centre x, centre y, w, h]
    const cam = Game.camY, rings = [], texts = [];
    if (Game.state === "playing" || Game.state === "dying") {
      if (Game.cur) rings.push([Game.cur.x, Game.cur.y - cam, Math.max(Game.cur.r + Game.cur.pulse * 8 + 6, d.orbRT + 2)]);
      if (Game.next) rings.push([Game.next.x, Game.next.y - cam, Game.next.r + 16]);
      if (Game.prevRing && Game.prevRingFade > 0.3) rings.push([Game.prevRing.x, Game.prevRing.y - cam, Game.prevRing.r + 3]);
    }
    for (const f of Game.floats) if (f.on) texts.push([f.x, f.y - cam, textW(f.txt, f.size) + 10, f.size * 1.2, f.txt]);
    const w = Game.word;
    if (w.age < 1.1 && w.txt) {
      const pop = w.age < 0.12 ? w.age / 0.12 * 1.35 : w.age < 0.22 ? 1.35 - (w.age - 0.12) / 0.1 * 0.35 : 1;
      const tw = textW(w.txt, w.size), fit = Math.min(1, Game.vw * 0.86 / tw), k = pop * fit;
      if (k > 0.05) texts.push([Game.vw / 2, Game.vh * 0.82 - w.age * 18, tw * k + 16, w.size * 1.2 * k, w.txt]);
    }
    const toastEls = document.querySelectorAll("#toasts > *");
    for (const el of toastEls) if (!seenToasts.has(el)) { seenToasts.add(el); ev(el.textContent === bannerTxt ? "banner" : "toast", { txt: el.textContent }); }
    if (S.level !== prev.level) { ev("levelup", { level: S.level }); prev.level = S.level; }
    bot.frames.push({ t, st: Game.state, mode: d.mode, x: d.x, y: d.y - cam, score: Game.score, combo: Game.combo,
      toast: toastEls.length ? toastEls[0].textContent : null, lvl: document.getElementById("lvlfx").classList.contains("on"),
      scr: screenShown(), ac: ac ? ac.currentTime : null, next: Game.next ? { moving: Game.next.moveAmp > 0 } : null,
      rings, texts });
    // events from state changes
    // new look (job 261220-1635): the game's own celebration words and SUPER, read only
    if (typeof Cele !== "undefined" && Cele.cur && Cele.cur.on && Cele.cur.age >= 0) { const k = Cele.cur.txt + "|" + Cele.cur.born; if (k !== prev.cele) { prev.cele = k; ev("word", { txt: Cele.cur.txt, st: Cele.cur.st, combo: Game.combo }); } }
    const sl = Game.superLeft || 0;
    if (sl > 0 && !(prev.sl > 0)) ev("super", { left: sl });
    if (sl === 0 && prev.sl > 0) ev("superend");
    if (S.runsPlayed !== prev.runs) ev("start");
    if (Game.score > prev.score && Game.state === "playing") bot.lastAct = t;
    if (Game.score > prev.score && Game.state === "playing") ev("capture", { sup: (prev.sl || 0) > 0, ring: Game.rings, perfect: Game.runPerfects !== prev.rp, score: Game.score, combo: Game.combo, moving: !!(Game.cur && Game.cur.moveAmp > 0) });
    if (Game.savesLeft < prev.saves) ev("save");
    if (Game.beatBestThisRun && !prev.best) ev("newbest", { score: Game.score });
    if (Game.state === "dying" && prev.st !== "dying") ev("death", { margin: Game.missMargin, score: Game.score });
    if (Game.state === "over" && prev.st !== "over") ev("over", { score: Game.score });
    Object.assign(prev, { sl, st: Game.state, score: Game.score, combo: Game.combo, saves: Game.savesLeft, best: Game.beatBestThisRun, runs: S.runsPlayed, rp: Game.runPerfects });

    if (t < bot.waitUntil) return;
    const intent = bot.i < bot.intents.length ? bot.intents[bot.i] : "p";
    if (intent && intent.ui) {
      // a tap on one of the game's own buttons. The pause button only once the orbiter is back in orbit.
      if (t - bot.lastAct < (intent.after || 0)) return;
      if (intent.ui === "#btn-pause" && !(Game.state === "playing" && d.mode === "orbit")) return;
      const el = document.querySelector(intent.ui);
      if (!el || !el.getClientRects().length) { if (t - bot.lastAct > (intent.after || 0) + 5000 && !bot.uifail) { bot.uifail = true; ev("uifail", { sel: intent.ui }); } return; }
      const r = el.getBoundingClientRect();
      ev("ui", { sel: intent.ui, name: el.title || "", txt: el.textContent.trim().replace(/\s+/g, " ").slice(0, 60), box: [r.x, r.y, r.width, r.height] });
      el.click();
      bot.i++; bot.lastAct = t; bot.waitUntil = t + 250; bot.lastPerp = null;
      return;
    }
    if (Game.state === "over") {
      if (intent === "restart" && t - (UI.overShownAt || 0) > (opts.restartDelayMs || 600)) {
        ev("tap", { intent });
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
        bot.i++; bot.waitUntil = t + 400; bot.lastPerp = null;
      }
      return;
    }
    if (Game.state !== "playing" || d.mode !== "orbit" || Game.fx.hitstop > 0 || intent === "restart") return;
    if (intent === "hold") { ev("hold"); bot.i++; bot.waitUntil = t + (opts.holdMs || 3200); bot.lastPerp = null; return; }
    const res = Game.predictRelease(), ring = Game.next;
    const margin = Game.sim.minDist - ring.r;
    let go = false;
    if (intent === "p") {
      // a perfect, nudged toward the centre: tap on the first perfect frame if it is
      // already well inside, else on the next one (the light moves ~1/3 of the window a frame)
      go = res === "perfect" && (Game.sim.perp <= ring.r * ring.pf * 0.6 || bot.lastPerp !== null) && (!opts.minGapMs || t - bot.lastAct >= opts.minGapMs);   // minGapMs: let each praise word read before the next landing (superlook)
      bot.lastPerp = res === "perfect" ? Game.sim.perp : null;
    } else {
      if (intent === "n") go = res === "miss" && margin >= 2 && margin <= 12;
      if (intent === "x") go = res === "miss" && margin >= 32 && margin <= 60;   // past NEAR_MISS_SHOW_PX: a plain miss, no "SO CLOSE"
      if (intent === "m") go = res === "miss" && margin > 60;
      // h: a plain landing well inside the ring (not a perfect, not "clipped it!"): resets
      // the combo by 2 so a calm clip never reaches FEVER
      if (intent === "h") go = res === "hit" && Game.sim.perp < ring.r - 14;
    }
    if (go) { tap(intent); bot.i++; bot.lastPerp = null; bot.lastAct = t; }
  }
  requestAnimationFrame(step);
  window.__bot = bot;
  return true;
};
