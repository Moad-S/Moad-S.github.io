// An iris in the middle of a rosette, the pattern zellige is laid in. The pupil
// follows the pointer and opens as you arrive, and the pupil is the button.

import { isRtl } from './language.js';
import { star } from './mosaic.js';
import { clamp, ease, fitCanvas, mix, onScroll, reducedMotion, whileVisible } from './scroll.js';
import { glaze } from './theme.js';

const TAU = Math.PI * 2;
const FIBRES = 180;
const FOLD = 16; // the rosette repeats sixteen times around

export function startContact(section) {
  const canvas = section.querySelector('canvas');
  const link = section.querySelector('.pupil-link');
  const stage = section.querySelector('.contact-stage');
  const night = glaze('night');
  const saffron = glaze('saffron');
  const fibres = ['sky', 'mint', 'milk', 'cobalt', 'sky', 'saffron'].map(glaze);
  // Every ring of tiles is 1.36 times the one inside it, so the stars just touch.
  const rings = [['cobalt', 'sky'], ['rose', 'clay'], ['emerald', 'mint'], ['saffron', 'night'], ['cobalt', 'milk'], ['clay', 'saffron'], ['mint', 'emerald'], ['sky', 'cobalt']]
    .map(([tile, heart], i) => ({ tile: glaze(tile), heart: glaze(heart), far: 1.34 * 1.36 ** i, between: i % 2 }));
  let running = false;
  let arrived = 0;
  let hover = 0;
  const pointer = [0, 0];
  const at = [0, 0];

  function draw(time) {
    const { context, width, height } = fitCanvas(canvas);
    const tall = height > width;
    const most = Math.min(width * (tall ? 0.24 : 0.17), height * 0.24);
    hover += ((link.matches(':hover, :focus-visible') ? 1 : 0) - hover) * 0.12;
    at[0] += (pointer[0] * most * 0.3 - at[0]) * 0.08;
    at[1] += (pointer[1] * most * 0.3 - at[1]) * 0.08;
    const x = width * (tall ? 0.5 : isRtl() ? 0.34 : 0.66);
    const y = height * (tall ? 0.36 : 0.44);
    const iris = most * 1.22;
    const wide = most * mix(0.2, 0.82, arrived) * (1 + hover * 0.13 + (reducedMotion.matches ? 0 : Math.sin(time / 900) * 0.012));
    const drift = reducedMotion.matches ? 0 : time / 40000;
    const breath = reducedMotion.matches ? 0 : time / 5000;

    context.fillStyle = night;
    context.fillRect(0, 0, width, height);
    // The rosette is laid from the middle outwards.
    rings.forEach(({ tile, heart, far, between }, i) => {
      const laid = ease(i * 0.07, i * 0.07 + 0.42, arrived);
      if (laid <= 0) return;
      const size = far * iris * 0.196 * laid;
      for (const [colour, share] of [[tile, 1], [heart, 0.42]]) {
        context.fillStyle = colour;
        context.beginPath();
        for (let k = 0; k < FOLD; k++) {
          const a = ((k + between * 0.5) / FOLD) * TAU + drift;
          star(context, x + Math.cos(a) * far * iris, y + Math.sin(a) * far * iris, size * share, a + (1 - laid) * 2 + (share < 1 ? breath * (i % 2 ? 1 : -1) : 0));
        }
        context.fill();
      }
    });

    context.fillStyle = night;
    context.beginPath();
    context.arc(x, y, iris * 1.05, 0, TAU);
    context.fill();
    const px = x + at[0];
    const py = y + at[1];
    context.lineWidth = Math.max(1.4, iris * 0.013);
    fibres.forEach((colour, group) => {
      context.strokeStyle = colour;
      context.beginPath();
      for (let i = group; i < FIBRES; i += fibres.length) {
        const a = (i / FIBRES) * TAU;
        const sway = reducedMotion.matches ? 0 : Math.sin(time / 1400 + i * 0.9) * 0.02;
        const crimp = Math.sin(a * 23) * 0.09 + Math.sin(a * 9 + 1) * 0.07 + sway;
        const reach = iris * (0.94 + Math.sin(a * 17) * 0.05);
        const middle = mix(wide, reach, 0.55);
        context.moveTo(px + Math.cos(a) * wide * 0.9, py + Math.sin(a) * wide * 0.9);
        context.quadraticCurveTo(
          x + at[0] * 0.5 + Math.cos(a + crimp) * middle, y + at[1] * 0.5 + Math.sin(a + crimp) * middle,
          x + Math.cos(a) * reach, y + Math.sin(a) * reach,
        );
      }
      context.stroke();
    });
    context.beginPath();
    context.arc(px, py, wide, 0, TAU);
    context.fillStyle = saffron;
    context.fill();
    link.style.setProperty('--x', px.toFixed(1));
    link.style.setProperty('--y', py.toFixed(1));
    link.style.setProperty('--r', wide.toFixed(1));
  }

  function loop(time) {
    draw(time);
    if (running && !reducedMotion.matches) requestAnimationFrame(loop);
  }

  onScroll(section, (box) => {
    arrived = reducedMotion.matches ? 1 : ease(-0.6, 0.8, -box.top / (box.height - innerHeight));
    if (reducedMotion.matches) draw(0);
  });
  whileVisible(section, () => { if (!running) { running = true; requestAnimationFrame(loop); } }, () => { running = false; });
  stage.addEventListener('pointermove', (event) => {
    if (reducedMotion.matches) return;
    pointer[0] = clamp((event.clientX / innerWidth) * 2 - 1, -1, 1);
    pointer[1] = clamp((event.clientY / innerHeight) * 2 - 1, -1, 1);
  });
}
