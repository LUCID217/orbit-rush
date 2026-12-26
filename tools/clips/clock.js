/* Orbit Rush clip tool: the stepped clock (job 005, "buttery smooth").
   Runs in the page before any game script. Nothing in www/ is changed: this only
   replaces the browser's clocks for the recording.

   The page's time is virtual. requestAnimationFrame, performance.now, Date.now,
   setTimeout and setInterval all follow one clock that moves exactly 1/60 s per
   step. Until the recorder calls __clock.freeze() the clock steps itself in real
   time (so the page boots normally); after that it only moves when the recorder
   calls __clock.step(), and the recorder grabs one picture per step. Every output
   frame is then a new game frame, however slow the capture is.

   Sound: the game's AudioContext is swapped for an OfflineAudioContext that is
   rendered 1/60 s per step, so the game's own music and effects land on the same
   virtual timeline, sample-accurate (within one 128-sample block).

   CSS animations and transitions (toasts, the level-up flash) are paused and moved
   by the same step. */
(() => {
  if (window.__clock) return;
  const STEP = 1000 / 60;
  const real = {
    raf: window.requestAnimationFrame.bind(window),
    now: performance.now.bind(performance),
    setTimeout: window.setTimeout.bind(window),
    dateNow: Date.now.bind(Date),
  };
  const EPOCH = real.dateNow();
  let n = 0, vt = 0;                       // step count, virtual ms since page start
  let frozen = false;
  let rafQ = [], rafId = 0;
  const timers = new Map(); let timerId = 0;

  performance.now = () => vt;
  Date.now = () => Math.round(EPOCH + vt);
  window.requestAnimationFrame = cb => { rafQ.push({ id: ++rafId, cb }); return rafId; };
  window.cancelAnimationFrame = id => { rafQ = rafQ.filter(r => r.id !== id); };
  const addTimer = (cb, ms, every, args) => {
    if (typeof cb !== "function") return 0;
    const id = ++timerId;
    timers.set(id, { cb, at: vt + Math.max(0, +ms || 0), every: every ? Math.max(1, +ms || 0) : 0, args, seq: id });
    return id;
  };
  window.setTimeout = (cb, ms, ...args) => addTimer(cb, ms, false, args);
  window.setInterval = (cb, ms, ...args) => addTimer(cb, ms, true, args);
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };

  const guard = fn => { try { fn(); } catch (e) { real.setTimeout(() => { throw e; }, 0); } };
  function runTimers() {
    for (let loops = 0; loops < 10000; loops++) {
      let due = null;
      for (const [id, t] of timers) if (t.at <= vt && (!due || t.at < due[1].at || (t.at === due[1].at && t.seq < due[1].seq))) due = [id, t];
      if (!due) return;
      const [id, t] = due;
      if (t.every) t.at += t.every; else timers.delete(id);
      guard(() => t.cb(...t.args));
    }
  }
  function runRaf() {
    const q = rafQ; rafQ = [];
    for (const r of q) guard(() => r.cb(vt));
  }

  /* ── sound: the game's context, rendered offline one step at a time ── */
  const audio = { ctx: null, t0: 0, sr: 48000, chain: Promise.resolve(), seconds: 170 };
  const OAC = window.OfflineAudioContext;
  if (OAC) {
    const oSuspend = OAC.prototype.suspend, oResume = OAC.prototype.resume;
    const Fake = function () {
      const ctx = new OAC(2, audio.sr * audio.seconds, audio.sr);
      audio.ctx = ctx; audio.t0 = vt;
      // the game sees a running context; only the clock may suspend and resume it
      Object.defineProperty(ctx, "state", { get: () => "running" });
      ctx.resume = () => Promise.resolve();
      ctx.suspend = () => Promise.resolve();
      ctx.close = () => Promise.resolve();
      audio.advance = sec => {
        const q = 128 / audio.sr, target = Math.ceil(sec / q - 1e-6) * q;
        if (target <= ctx.currentTime + 1e-9 || target >= audio.seconds - 1) return Promise.resolve();
        const p = oSuspend.call(ctx, target);
        oResume.call(ctx);
        return p;
      };
      // hold at the first block, then render only when the clock steps
      audio.chain = oSuspend.call(ctx, 128 / audio.sr).catch(() => {});
      ctx.startRendering().catch(() => {});
      return ctx;
    };
    Fake.prototype = OAC.prototype;
    window.AudioContext = window.webkitAudioContext = Fake;
  }
  const audioTo = () => {
    if (!audio.ctx) return Promise.resolve();
    const sec = (vt - audio.t0) / 1000;
    audio.chain = audio.chain.then(() => audio.advance(sec)).catch(() => {});
    return audio.chain;
  };

  /* ── CSS animations and transitions follow the same clock ── */
  const anims = new WeakMap(), done = new WeakSet();
  function stepAnims(dt) {
    if (!document.getAnimations) return;
    for (const a of document.getAnimations()) {
      if (done.has(a)) continue;
      try {
        let cur = anims.get(a);
        // first seen this step: it was started by this step's callbacks, so it shows its time 0 now
        if (cur === undefined) { a.pause(); a.currentTime = 0; anims.set(a, 0); continue; }
        cur += dt;
        const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
        if (Number.isFinite(end) && cur >= end) { done.add(a); a.finish(); }
        else { a.currentTime = cur; anims.set(a, cur); }
      } catch (e) { done.add(a); }
    }
  }

  function tick() { if (window.__sub) { vt += STEP / window.__sub; return; } n++; vt = n * STEP; }   // __sub: slow-motion pictures (next/shootslow.mjs); unset = as before
  async function step() {
    tick();
    await audioTo();
    runTimers();
    runRaf();
    stepAnims(window.__sub ? STEP / window.__sub : STEP);
    await new Promise(r => real.raf(() => r()));     // let the frame paint before the grab
    return vt;
  }

  // live mode (before freeze): the same clock, stepped by the browser in real time
  const realStart = real.now();
  (function live() {
    if (frozen) return;
    let k = 0;
    while (vt + STEP <= real.now() - realStart && k++ < 6) { tick(); audioTo(); runTimers(); runRaf(); }
    real.raf(live);
  })();

  window.__clock = {
    step,
    freeze() { frozen = true; if (document.getAnimations) for (const a of document.getAnimations()) { try { a.pause(); anims.set(a, +a.currentTime || 0); } catch (e) {} } return vt; },
    now: () => vt, steps: () => n, STEP, epoch: EPOCH,
    audio: () => ({ on: !!audio.ctx, t0: audio.t0, sr: audio.sr, at: audio.ctx ? audio.ctx.currentTime : null }),
  };
})();
