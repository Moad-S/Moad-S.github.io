// Small helpers for scroll-linked drawing. The browser keeps native scrolling;
// nothing here moves the page.

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (from, to, x) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

const tracked = [];
let queued = false;
let resized = false;

function measure() {
  queued = false;
  for (const one of tracked) {
    const { element, update } = one;
    const box = element.getBoundingClientRect();
    // On screen: every time. Close to it: once, to be ready. Further away: not at all.
    const near = box.bottom > -innerHeight && box.top < innerHeight * 2;
    const seen = box.bottom > 0 && box.top < innerHeight;
    const state = seen ? 'seen' : near ? 'near' : 'away';
    if (seen || (state !== one.state && near) || (near && resized)) update(box);
    one.state = state;
  }
  resized = false;
}

function queue() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(measure);
}

/** Calls `update(box)` with the element's on-screen box whenever it may have moved. */
export function onScroll(element, update) {
  if (!tracked.length) {
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', () => { resized = true; queue(); });
  }
  tracked.push({ element, update });
  queue();
}

/** Calls `start` when the element comes into view and `stop` when it leaves. */
export function whileVisible(element, start, stop = () => {}, margin = '0px') {
  new IntersectionObserver(
    ([entry]) => (entry.isIntersecting ? start() : stop()),
    { rootMargin: margin },
  ).observe(element);
}

/** Calls `run` once, when `share` of the element is on screen. */
export function once(element, run, share = 0.4) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    run();
  }, { threshold: share });
  observer.observe(element);
}

/** Matches a canvas to its CSS size and returns a context scaled to CSS pixels. */
export function fitCanvas(canvas, maxRatio = 2) {
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(devicePixelRatio || 1, maxRatio);
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
}
