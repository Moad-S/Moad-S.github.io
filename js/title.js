// The opening wall. It is laid tile by tile and steps down from the name to the
// words beside it. The letters are made of tiles too, and shrink from the pointer.

import { isRtl, onLanguage } from './language.js';
import { mosaic, pairs, scatter } from './mosaic.js';
import { clamp, reducedMotion } from './scroll.js';
import { glaze } from './theme.js';

const EDGE = [0, 1, 2, 1]; // the stepped top, as extra tiles per column
const WEIGHT = 640;

export function startTitle(wall) {
  const title = wall.querySelector('h1');
  const words = wall.querySelector('.wall-words');
  const field = document.querySelector('#field');
  const glazes = pairs();
  const milk = glaze('milk');

  /** How many tiles stand in this column, counted from the side where reading starts. */
  function tall(column, { pitch }) {
    const floor = wall.getBoundingClientRect().bottom;
    const name = title.getBoundingClientRect();
    const side = words.getBoundingClientRect();
    const high = Math.ceil((floor - name.top) / pitch) + 3;
    const stacked = side.top >= name.bottom - 4;
    const low = stacked ? high : Math.min(high, Math.ceil((floor - side.top) / pitch) + 3);
    const whole = wall.getBoundingClientRect();
    const turn = Math.ceil((isRtl() ? whole.right - name.left : name.right - whole.left) / pitch) + 1;
    const step = stacked ? high : clamp(high - Math.max(0, column - turn), low, high);
    return { level: step + EDGE[column % 4], low, high };
  }

  const tiles = mosaic(wall.querySelector('canvas'), {
    pitch: (width) => clamp(width / 42, 17, 36),
    fromBottom: true,
    enter: ({ column, row }) => row * 38 + column * 9 + scatter(column, row) * 160,
    plan(column, row, size) {
      const { level, low, high } = tall(isRtl() ? size.columns - 1 - column : column, size);
      field.style.setProperty('--low', `${(low - 1) * size.pitch}px`);
      field.dataset.free = wall.parentElement.clientHeight - (high + 0.5) * size.pitch;
      if (row >= level) return null;
      const depth = level - row;
      if (depth > 2 && !(depth === 3 && scatter(column, row) < 0.4)) return { fill: milk };
      const [star, cross] = glazes[Math.floor(scatter(column, row, 2) * glazes.length)];
      return { star, cross };
    },
  });

  let letters = [];
  let weights = [];
  function split() {
    letters = [];
    for (const line of title.querySelectorAll('span')) {
      // Arabic letters join, so an Arabic line is split into words instead.
      const parts = /[\u0600-\u06ff]/.test(line.textContent) ? line.textContent.split(/( )/) : [...line.textContent];
      line.replaceChildren(...parts.map((part) => {
        const b = document.createElement('b');
        b.textContent = part;
        letters.push(b);
        return b;
      }));
    }
    weights = letters.map(() => WEIGHT);
  }
  split();
  onLanguage(() => {
    split();
    tiles.build();
    document.fonts.load('640 40px Handjet', title.textContent).then(tiles.build);
  });
  if (reducedMotion.matches) return;

  letters.forEach((letter, i) => letter.animate(
    [{ fontWeight: 100, opacity: 0 }, { fontWeight: 100, opacity: 1, offset: 0.05 }, { fontWeight: 900, offset: 0.7 }, { fontWeight: WEIGHT }],
    { duration: 1100, delay: 500 + i * 55, easing: 'ease-out', fill: 'backwards' },
  ));

  let pointer = null;
  let busy = false;
  function settle() {
    let moving = false;
    letters.forEach((letter, i) => {
      const box = letter.getBoundingClientRect();
      const far = Math.hypot(pointer.x - box.left - box.width / 2, (pointer.y - box.top - box.height / 2) * 0.8);
      const near = clamp(1 - far / (box.height * 0.95));
      const goal = WEIGHT - (WEIGHT - 180) * near * near * (3 - 2 * near);
      if (Math.abs(goal - weights[i]) < 1.5) return;
      weights[i] += (goal - weights[i]) * 0.14;
      letter.style.fontWeight = Math.round(weights[i]);
      moving = true;
    });
    busy = moving;
    if (moving) requestAnimationFrame(settle);
  }
  addEventListener('pointermove', ({ clientX, clientY }) => {
    if (scrollY > innerHeight) return;
    pointer = { x: clientX, y: clientY };
    if (!busy) { busy = true; requestAnimationFrame(settle); }
  }, { passive: true });
}
