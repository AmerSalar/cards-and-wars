// Tiny animation helper: promises driven by the render loop.
const live = new Set();
export const ease = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  bounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
};
/** Calls fn(0..1) over `sec` seconds. Resolves when finished. */
export function tween(sec, fn, e = ease.out) {
  return new Promise((done) => {
    if (sec <= 0) { fn(1); return done(); }
    live.add({ t: 0, sec, fn, e, done });
  });
}
export const wait = (sec) => tween(sec, () => {}, ease.linear);
export function runTweens(dt) {
  for (const w of [...live]) {
    w.t = Math.min(1, w.t + dt / w.sec);
    w.fn(w.e(w.t));
    if (w.t >= 1) { live.delete(w); w.done(); }
  }
}
/** Jumps every running animation to its end. */
export function finishTweens() { for (const w of [...live]) { live.delete(w); w.fn(w.e(1)); w.done(); } }
export const lerp = (a, b, t) => a + (b - a) * t;
