// Injected before the app loads: replaces every time source with a virtual clock
// so each captured frame is a pure function of time.
(() => {
  let vnow = 0;
  const EPOCH = new Date('2026-09-14T11:02:00+05:30').getTime();
  const RealDate = Date;
  const realTimeout = window.setTimeout.bind(window);

  performance.now = () => vnow;
  class VDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(EPOCH + vnow); else super(...a); }
    static now() { return EPOCH + vnow; }
  }
  window.Date = VDate;

  // Deterministic Math.random
  let seed = 1234567;
  Math.random = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let tid = 1;
  const timers = new Map();
  window.setTimeout = (fn, ms = 0, ...args) => { const id = tid++; timers.set(id, { fn, at: vnow + Math.max(0, +ms || 0), args }); return id; };
  window.setInterval = (fn, ms = 0, ...args) => { const e = Math.max(1, +ms || 0); const id = tid++; timers.set(id, { fn, at: vnow + e, every: e, args }); return id; };
  window.clearTimeout = window.clearInterval = (id) => timers.delete(id);

  let rid = 1;
  let rafs = new Map();
  window.requestAnimationFrame = (fn) => { const id = rid++; rafs.set(id, fn); return id; };
  window.cancelAnimationFrame = (id) => rafs.delete(id);

  // Smooth scrolling is compositor-driven in real time; re-implement it on the virtual clock.
  const realScrollTo = Element.prototype.scrollTo;
  const scrollAnims = new Map();
  Element.prototype.scrollTo = function (a, b) {
    if (a && typeof a === 'object' && a.behavior === 'smooth') {
      const from = this.scrollTop, to = a.top ?? from;
      scrollAnims.set(this, { from, to, t0: vnow, dur: 700 });
      return;
    }
    scrollAnims.delete(this);
    return realScrollTo.call(this, a, b);
  };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const flush = () => new Promise((r) => realTimeout(r, 0));
  const born = new WeakMap();

  window.__vt = {
    now: () => vnow,
    async advance(ms) {
      const target = vnow + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        const [id, t] = next;
        vnow = Math.max(vnow, t.at);
        if (t.every) t.at += t.every; else timers.delete(id);
        try { typeof t.fn === 'function' ? t.fn(...t.args) : (0, eval)(t.fn); } catch (e) { console.error(e); }
        await flush();
      }
      vnow = target;
      for (const a of document.getAnimations()) {
        if (!born.has(a)) born.set(a, vnow - ms);
        try { a.pause(); a.currentTime = vnow - born.get(a); } catch {}
      }
      for (const [el, s] of scrollAnims) {
        const k = Math.min(1, (vnow - s.t0) / s.dur);
        realScrollTo.call(el, { top: s.from + (s.to - s.from) * ease(k) });
        if (k >= 1) scrollAnims.delete(el);
      }
      try { window.__preRender?.(); } catch (e) { console.error(e); }
      const cbs = [...rafs.values()];
      rafs = new Map();
      for (const cb of cbs) { try { cb(vnow); } catch (e) { console.error(e); } }
      await flush();
    },
  };
})();
