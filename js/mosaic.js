// Zellige: eight-pointed stars and the crosses between them. The same tiling
// makes the wall in the opening, the strip beside the page and the footer.

import { fitCanvas, reducedMotion } from './scroll.js';
import { glaze } from './theme.js';

const STAR = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
  const r = i % 2 ? 0.7654 : 1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

/** Adds an eight-pointed star to the current path. */
export function star(context, x, y, radius, turn = 0) {
  const c = Math.cos(turn) * radius;
  const s = Math.sin(turn) * radius;
  STAR.forEach(([px, py], i) => {
    const at = [x + px * c - py * s, y + px * s + py * c];
    i ? context.lineTo(...at) : context.moveTo(...at);
  });
  context.closePath();
}

/** The star's corners inside a unit square, for walls seen at an angle. */
export const starInSquare = STAR.map(([x, y]) => [0.5 + x / 2, 0.5 + y / 2]);

export const scatter = (a, b = 0, c = 0) => {
  const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Pairs of glazes that sit well together: the star, and the cross around it. */
export const pairs = () => [
  ['saffron', 'cobalt'], ['milk', 'emerald'], ['clay', 'night'], ['cobalt', 'sky'],
  ['emerald', 'saffron'], ['night', 'rose'], ['milk', 'clay'], ['pine', 'mint'],
].map((pair) => pair.map(glaze));

/**
 * A wall of tiles in a canvas. `plan(column, row, size)` says what belongs in a cell:
 * null for nothing, { fill } for a plain tile, { star, cross } for a star.
 * Stars turn and take another glaze when the pointer passes.
 */
export function mosaic(canvas, { pitch, plan, fromBottom = false, enter = null }) {
  const glazes = pairs();
  let cells = [];
  let size = { width: 0, height: 0, columns: 0, rows: 0, pitch: 0 };
  let busy = false;
  let began = enter && !reducedMotion.matches ? performance.now() : null;

  function build() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const unit = typeof pitch === 'function' ? pitch(width) : pitch;
    const columns = Math.max(1, Math.round(width / unit));
    const step = width / columns;
    const rows = Math.ceil(height / step);
    const known = new Map(cells.map((cell) => [`${cell.column}/${cell.row}`, cell]));
    size = { width, height, columns, rows, pitch: step };
    cells = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const what = plan(column, row, size);
        if (!what) continue;
        const old = known.get(`${column}/${row}`);
        cells.push({ column, row, turn: old?.turn ?? 0, goal: old?.goal ?? 0, pair: old?.pair ?? -1, ...what });
      }
    }
    wake();
  }

  function draw(time) {
    const { context, width, height } = fitCanvas(canvas);
    const { pitch: p } = size;
    context.clearRect(0, 0, width, height);
    let moving = false;
    for (const cell of cells) {
      const y = fromBottom ? height - (cell.row + 1) * p : cell.row * p;
      const x = cell.column * p;
      let grown = 1;
      if (began !== null) {
        const t = Math.min(1, Math.max(0, (time - began - enter(cell, size)) / 420));
        grown = 1 - (1 - t) ** 3;
        if (t < 1) moving = true;
        if (grown <= 0) continue;
      }
      const half = (p / 2 + 0.4) * grown;
      const [mine, around] = cell.pair >= 0 ? glazes[cell.pair] : [cell.star, cell.cross];
      context.fillStyle = cell.fill ?? around;
      context.fillRect(x + p / 2 - half, y + p / 2 - half, half * 2, half * 2);
      if (cell.fill) continue;
      const left = cell.goal - cell.turn;
      if (Math.abs(left) > 0.002) { cell.turn += left * 0.09; moving = true; } else cell.turn = cell.goal;
      context.beginPath();
      star(context, x + p / 2, y + p / 2, (p / 2) * grown * (1 - 0.16 * Math.sin(Math.min(1, Math.abs(left)) * Math.PI)), cell.turn);
      context.fillStyle = mine;
      context.fill();
    }
    if (began !== null && !moving) began = null;
    busy = moving;
    if (moving) requestAnimationFrame(draw);
  }
  function wake() {
    if (busy) return;
    busy = true;
    requestAnimationFrame(draw);
  }

  let last = null;
  addEventListener('pointermove', ({ clientX, clientY }) => {
    if (reducedMotion.matches) return;
    const box = canvas.getBoundingClientRect();
    if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) { last = null; return; }
    const column = Math.floor((clientX - box.left) / size.pitch);
    const y = clientY - box.top;
    const row = Math.floor((fromBottom ? size.height - y : y) / size.pitch);
    if (last === `${column}/${row}`) return;
    last = `${column}/${row}`;
    const cell = cells.find((one) => one.column === column && one.row === row);
    if (!cell || cell.fill) return;
    cell.goal += Math.PI / 2;
    cell.pair = (cell.pair < 0 ? Math.floor(scatter(column, row) * glazes.length) : cell.pair + 1) % glazes.length;
    wake();
  }, { passive: true });

  new ResizeObserver(build).observe(canvas);
  return { build };
}
