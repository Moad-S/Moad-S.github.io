import { once, reducedMotion } from './scroll.js';

const BEFORE = 71;
const AFTER = 88;

// The ring from eye tests, open to the right. Its gap is a fifth of its width.
const RING = '<svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="23.1 2.03" stroke-dashoffset="-1.015"/></svg>';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startRings(holder, count) {
  holder.innerHTML = RING.repeat(100);
  const rings = [...holder.children];
  // Spread the wrong answers evenly but without a pattern.
  const order = rings.map((_, i) => (i * 37 + 11) % 100);
  const wrong = order.slice(0, 100 - BEFORE).map((i) => rings[i]);
  wrong.forEach((ring, i) => {
    ring.classList.add('is-wrong');
    ring.style.transform = `rotate(${[90, 180, 270][i % 3]}deg)`;
  });
  const correct = (ring) => { ring.classList.remove('is-wrong'); ring.style.transform = 'none'; };
  const fixed = wrong.slice(0, AFTER - BEFORE);

  if (reducedMotion.matches) {
    fixed.forEach(correct);
    count.textContent = AFTER;
    return;
  }
  once(holder, async () => {
    await pause(900);
    for (const [i, ring] of fixed.entries()) {
      correct(ring);
      count.textContent = BEFORE + i + 1;
      await pause(130);
    }
  }, 0.6);
}

function startStock(figure) {
  const rows = [...figure.querySelectorAll('[data-boxes]')].map((row) => {
    row.innerHTML = '<i></i>'.repeat(15);
    return [...row.children].slice(0, row.dataset.boxes);
  });
  const fill = (share) => rows.forEach((boxes) => boxes.forEach((box, i) => box.classList.toggle('is-counted', i < share * boxes.length)));
  if (reducedMotion.matches) { fill(1); return; }
  once(figure, () => {
    const began = performance.now();
    (function step(now) {
      const share = Math.min(1, Math.max(0, now - began) / 3000);
      fill(share);
      if (share < 1) requestAnimationFrame(step);
    })(began);
  }, 0.6);
}

export function startWork(section) {
  startRings(section.querySelector('#rings'), section.querySelector('#rings-count'));
  startStock(section.querySelector('.stock'));
}
