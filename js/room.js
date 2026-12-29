// A tiled courtyard around the About column. The column is the back wall and
// scrolls at reading speed. Everything nearer moves faster, as it would if you fell.

import { mosaic, pairs, scatter, starInSquare } from './mosaic.js';
import { fitCanvas, mix, onScroll, reducedMotion, whileVisible } from './scroll.js';
import { glaze } from './theme.js';

const NEAR = 2.3; // how much larger things are at the front edge than at the back wall
const DEPTHS = [0, 0.09, 0.25, 0.53, 1]; // where the columns of tiles meet, back to front
const TALL = 96;

export function startRoom(section) {
  const canvas = section.querySelector('.room-walls');
  const shaft = section.querySelector('.room-shaft');
  const glazes = pairs();
  const grout = glaze('night');
  let clock = 0;

  /** One tile, given its four corners as [left, right] × [top, bottom] at two depths. */
  function tile(context, corner, key) {
    // Now and then a tile is glazed again.
    const turn = Math.floor(clock / 2.4 + scatter(key, 7) * 40);
    const [star, cross] = glazes[Math.floor(scatter(key, turn % 5, 1) * glazes.length)];
    context.beginPath();
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) context.lineTo(...corner(u, v));
    context.closePath();
    context.fillStyle = cross;
    context.fill();
    context.stroke();
    context.beginPath();
    for (const [u, v] of starInSquare) context.lineTo(...corner(u, v));
    context.closePath();
    context.fillStyle = star;
    context.fill();
  }

  function draw() {
    if (!canvas.clientWidth) return; // phones have no room for the walls
    const { context, width, height } = fitCanvas(canvas);
    const view = canvas.getBoundingClientRect();
    if (view.bottom < 0 || view.top > innerHeight) return;
    context.fillStyle = grout;
    context.fillRect(0, 0, width, height);
    const wall = shaft.getBoundingClientRect();
    const left = wall.left - view.left;
    const right = wall.right - view.left;
    const top = wall.top - view.top;
    const bottom = wall.bottom - view.top;
    const eye = height / 2;
    const down = (depth, y) => eye + (y - eye) * mix(1, NEAR, depth);
    context.strokeStyle = grout;
    context.lineWidth = 1.5;

    const rows = Math.max(1, Math.round((bottom - top) / TALL));
    const tall = (bottom - top) / rows;
    const first = Math.max(0, Math.floor((eye - height / 2 - top) / tall) - 1);
    const last = Math.min(rows, Math.ceil((eye + height / 2 - top) / tall) + 1);
    for (const [side, wallX, edgeX] of [[1, left, 0], [2, right, width]]) {
      for (let row = first; row < last; row++) {
        for (let i = 0; i + 1 < DEPTHS.length; i++) {
          tile(context, (u, v) => {
            const depth = mix(DEPTHS[i], DEPTHS[i + 1], u);
            return [mix(wallX, edgeX, depth), down(depth, top + (row + v) * tall)];
          }, row * 9 + i + side * 4001);
        }
      }
    }
    // Ceiling and floor.
    for (const [side, y] of [[3, top], [4, bottom]]) {
      if (y < 0 || y > height) continue;
      const count = Math.max(6, Math.round((right - left) / 110));
      for (let column = 0; column < count; column++) {
        for (let i = 0; i + 1 < DEPTHS.length; i++) {
          tile(context, (u, v) => {
            const depth = mix(DEPTHS[i], DEPTHS[i + 1], v);
            return [mix(mix(left, right, (column + u) / count), mix(0, width, (column + u) / count), depth), down(depth, y)];
          }, column * 9 + i + side * 4001);
        }
      }
    }
  }

  onScroll(section, draw);

  // The years between are bare tiles. Pass over them and they get their glaze.
  const bare = { star: '#262a66', cross: grout };
  mosaic(section.querySelector('.loom canvas'), {
    pitch: 34,
    plan(column, row) {
      if (scatter(column, row, 8) > 0.07) return bare;
      const [star, cross] = glazes[Math.floor(scatter(column, row, 4) * glazes.length)];
      return { star, cross };
    },
  });
  let timer = null;
  whileVisible(section, () => {
    if (reducedMotion.matches || timer) return;
    timer = setInterval(() => { clock += 0.4; draw(); }, 400);
  }, () => { clearInterval(timer); timer = null; });
}
