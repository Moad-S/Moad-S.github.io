// The vessels of an eye grow from the optic nerve as you scroll. Then the
// picture turns to the colours of a real eye scan, spreading from the same point.

import { isRtl } from './language.js';
import { clamp, ease, fitCanvas, onScroll, reducedMotion } from './scroll.js';
import { drawVessels, vesselPaths } from './lens.js';
import { glaze } from './theme.js';

export async function startRetina(section) {
  const canvas = section.querySelector('canvas');
  const [first, second] = section.querySelectorAll('.retina-words');
  const groups = await vesselPaths();
  const drawing = { ground: glaze('cobalt'), veins: glaze('milk'), arteries: glaze('saffron'), rings: glaze('sky'), nerve: glaze('saffron') };
  const scan = { ground: glaze('clay'), veins: '#5b0d2a', arteries: '#a51c26', rings: glaze('rose'), nerve: glaze('saffron') };
  let progress = 0;

  function draw() {
    const { context, width, height } = fitCanvas(canvas);
    // In Arabic the words sit on the right, so this becomes the other eye.
    if (isRtl()) { context.translate(width, 0); context.scale(-1, 1); }
    const tall = height > width;
    const radius = tall ? height * 0.62 : width * 0.56;
    const x = tall ? width * 0.3 : width * 0.5;
    const y = tall ? height * 0.38 : height * 0.55;
    const eye = { x, y, radius: radius * (1 + progress * 0.14), grown: 0.06 + ease(0, 0.55, progress) * 0.94 };
    const nerve = [eye.x + eye.radius * 0.4, eye.y - eye.radius * 0.05];
    const disc = eye.radius * 0.085;

    const paint = ({ ground, veins, arteries, rings, nerve: middle }) => {
      context.fillStyle = ground;
      context.fillRect(0, 0, width, height);
      // Rings of equal distance from the nerve, like the lines on a map.
      context.strokeStyle = rings;
      context.globalAlpha = 0.45;
      context.lineWidth = 1;
      for (let r = disc * 2.2; r < Math.hypot(width, height); r += disc * 1.2) {
        context.beginPath();
        context.arc(...nerve, r, 0, Math.PI * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
      drawVessels(context, groups, { ...eye, veins, arteries });
      context.beginPath();
      context.arc(...nerve, disc, 0, Math.PI * 2);
      context.fillStyle = middle;
      context.fill();
    };
    paint(drawing);
    const wipe = ease(0.56, 0.86, progress);
    if (wipe > 0) {
      context.save();
      context.beginPath();
      context.arc(...nerve, wipe * Math.hypot(width, height) * 1.02, 0, Math.PI * 2);
      context.clip();
      paint(scan);
      context.restore();
    }
    // One panel closes as the other opens.
    const swap = ease(0.64, 0.82, progress);
    first.style.clipPath = swap === 0 ? '' : `inset(${(swap * 100).toFixed(1)}% 0 0 0)`;
    second.classList.toggle('is-shown', swap === 1);
    second.style.clipPath = swap === 1 ? '' : `inset(0 0 ${((1 - swap) * 100).toFixed(1)}% 0)`;
  }

  onScroll(section, (box) => {
    progress = reducedMotion.matches && box.top > -innerHeight ? 0.55 : clamp((-box.top + innerHeight * 0.35) / (box.height - innerHeight * 0.65));
    draw();
  });
}
