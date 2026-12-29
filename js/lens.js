// The drawings on the project cards. Each takes a context, a width and height,
// and the card's colours.

import { breedName, isRtl } from './language.js';
import { mix } from './scroll.js';
import { channels, glaze } from './theme.js';

const TAU = Math.PI * 2;
const load = (url) => fetch(url).then((response) => response.json());
const cache = {};
const data = (name) => (cache[name] ??= load(`assets/data/${name}.json`));

function picture(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

/** Groups the vessels into paths by birth and width, so that a growing eye draws quickly. */
export async function vesselPaths(steps = 48) {
  const { veins, arteries } = await data('retina');
  const groups = new Map();
  for (const [kind, lines] of [['veins', veins], ['arteries', arteries]]) {
    for (const line of lines) {
      for (let i = 4; i < line.length; i += 4) {
        const step = Math.min(steps - 1, Math.floor((line[i + 3] / 256) * steps));
        const width = Math.max(1, Math.round((line[i + 2] / 1e5) * (kind === 'veins' ? 1 : 0.8) * 400));
        const key = `${step}/${width}/${kind}`;
        if (!groups.has(key)) groups.set(key, { step, kind, width: width / 400, path: new Path2D() });
        const { path } = groups.get(key);
        path.moveTo(line[i - 4] / 1e4, line[i - 3] / 1e4);
        path.lineTo(line[i] / 1e4, line[i + 1] / 1e4);
      }
    }
  }
  return [...groups.values()].sort((a, b) => a.step - b.step);
}

/** Draws the eye with its centre at x, y. `grown` runs from 0 to 1. */
export function drawVessels(context, groups, { x, y, radius, grown, veins, arteries, steps = 48, least = 0.7 }) {
  context.save();
  context.translate(x, y);
  context.scale(radius, radius);
  context.lineCap = 'round';
  const reach = grown * (steps + 1);
  for (const { step, width, kind, path } of groups) {
    if (step > reach) break;
    context.strokeStyle = kind === 'veins' ? veins : arteries;
    context.lineWidth = Math.max(width * Math.min(1, (reach - step) / 5 + 0.25), least / radius);
    context.stroke(path);
  }
  context.restore();
}

/** Maps a photo's shadows, middle tones and lights onto three colours. */
function glazePicture(context, [dark, middle, light]) {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  const ramp = Array.from({ length: 256 }, (_, i) => {
    const t = Math.min(1, Math.max(0, (i / 255 - 0.06) * 1.25));
    return dark.map((_, c) => (t < 0.62 ? mix(dark[c], middle[c], t / 0.62) : mix(middle[c], light[c], (t - 0.62) / 0.38)));
  });
  const from = Math.round(width * 0.44);
  for (let y = 0; y < height; y++) {
    for (let x = from; x < width; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b] = ramp[Math.round(data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11)];
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    }
  }
  context.putImageData(image, 0, 0);
}

const cards = {
  async vessels(context, w, h, { ink, mark }) {
    drawVessels(context, await vesselPaths(), { x: w * 0.42, y: h * 0.52, radius: w * 0.56, grown: 1, veins: ink, arteries: mark });
  },

  async ridges(context, w, h, { ink, ground, inkRgb, markRgb }) {
    const { bands } = await data('cough');
    for (let row = bands.length - 1; row >= 0; row--) {
      const depth = 1 - row / (bands.length - 1);
      const y = mix(h * 0.34, h * 0.96, depth);
      const line = new Path2D();
      bands[row].forEach((value, i) => {
        const x = (i / (bands[row].length - 1)) * w;
        const top = y - (value / 99) ** 1.7 * h * 0.34;
        i ? line.lineTo(x, top) : line.moveTo(x, top);
      });
      const body = new Path2D(line);
      body.lineTo(w, y + 30);
      body.lineTo(0, y + 30);
      context.fillStyle = ground;
      context.fill(body);
      context.lineWidth = mix(1.2, 2.6, depth);
      context.strokeStyle = `rgb(${inkRgb.map((from, c) => Math.round(mix(from, markRgb[c], depth ** 2)))})`;
      context.stroke(line);
    }
  },

  async digits(context, w, h, { inkRgb, groundRgb, markRgb }) {
    const { unit, values } = await load('assets/models/digits.json');
    const cell = w / 5;
    context.imageSmoothingEnabled = false;
    for (let n = 0; n < 10; n++) {
      // A fresh canvas for each digit: Safari draws a reused one as its last picture, ten times.
      const small = document.createElement('canvas');
      small.width = small.height = 28;
      const pen = small.getContext('2d');
      const weights = values.slice(n * 784, n * 784 + 784).map((value) => value * unit);
      const most = weights.map(Math.abs).sort((a, b) => b - a)[12];
      const image = pen.createImageData(28, 28);
      weights.forEach((value, i) => {
        const share = Math.min(1, Math.abs(value) / most) ** 0.8;
        const to = value > 0 ? inkRgb : markRgb;
        image.data.set([...groundRgb.map((from, c) => mix(from, to[c], share)), 255], i * 4);
      });
      pen.putImageData(image, 0, 0);
      const top = h / 2 - cell + Math.floor(n / 5) * cell;
      context.drawImage(small, (n % 5) * cell, top, cell, cell);
    }
  },

  async dog(context, w, h, { ink, mark, ground }) {
    const [photo, saved] = await Promise.all([picture('assets/photos/rottweiler.jpg'), data('dogs')]);
    const { breeds } = await load('assets/models/dog.json');
    const { size: [pw, ph], dogs, considered } = saved.rottweiler;
    const wide = w * 0.56;
    const left = w - wide;
    const scale = wide / pw;
    const top = h - ph * scale + Math.max(0, ph * scale - h) * 0.06;
    context.save();
    context.beginPath();
    context.rect(left, 0, wide, h);
    context.clip();
    context.drawImage(photo, left, top, wide, ph * scale);
    glazePicture(context, [ink, ground, mark].map(channels));
    context.strokeStyle = glaze('saffron');
    const box = ([x1, y1, x2, y2]) => context.strokeRect(left + x1 * pw * scale, top + y1 * ph * scale, (x2 - x1) * pw * scale, (y2 - y1) * ph * scale);
    context.lineWidth = 0.8;
    considered.forEach(box);
    context.lineWidth = 5;
    dogs.forEach((dog) => box(dog.box));
    context.restore();
    context.fillStyle = ink;
    const rtl = isRtl();
    const start = rtl ? left - 22 : 22;
    context.direction = rtl ? 'rtl' : 'ltr';
    dogs[0].guesses.forEach(([breed, share], i) => {
      const y = h * 0.3 + i * h * 0.24;
      context.font = '600 21px "Atkinson Next", "Readex Pro", sans-serif';
      const name = breedName(breeds, breed);
      context.fillText(name[0].toUpperCase() + name.slice(1), start, y);
      const long = Math.max(4, share * (left - 44));
      context.fillRect(rtl ? start - long : start, y + 14, long, 16);
    });
  },

  chat(context, w, h) {
    const ink = glaze('cobalt');
    const milk = glaze('milk');
    const lines = [[0, 0.62], [1, 0.72], [0, 0.44], [1, 0.36], [0, 0.55]];
    lines.forEach(([side, share], i) => {
      const width = w * share * 0.86;
      const height = h * 0.135;
      const x = side ? w * 0.94 - width : w * 0.06;
      const y = h * 0.085 + i * h * 0.172;
      context.fillStyle = side ? ink : milk;
      context.fillRect(x, y, width, height);
      context.fillStyle = side ? milk : ink;
      let at = x + 12;
      for (let word = 0; at < x + width - 30; word++) {
        const long = 12 + ((word * 37 + i * 23) % 34);
        context.fillStyle = side && word % 3 === 1 ? glaze('saffron') : side ? milk : ink;
        context.fillRect(at, y + height / 2 - 3, Math.min(long, x + width - 12 - at), 6);
        at += long + 8;
      }
    });
  },

  rings(context, w, h, { ink, mark }) {
    const columns = 14;
    const rows = 8;
    const step = w / columns;
    context.lineWidth = step * 0.15;
    for (let i = 0; i < columns * rows; i++) {
      const wrong = (i * 37 + 11) % 100 < 12;
      const turn = wrong ? [1.57, 3.14, 4.71][i % 3] : 0;
      context.strokeStyle = wrong ? mark : ink;
      context.beginPath();
      context.arc((i % columns + 0.5) * step, h / 2 + (Math.floor(i / columns) - rows / 2 + 0.5) * step, step * 0.3, turn + 0.26, turn + TAU - 0.26);
      context.stroke();
    }
  },

  // Shelves seen from the front, one gap flagged.
  boxes(context, w, h, { ink, ground, mark }) {
    const crates = [glaze('emerald'), ink, glaze('cobalt')];
    context.strokeStyle = context.fillStyle = ink;
    const rows = 3;
    const size = h / (rows + 0.62);
    for (let row = 0; row < rows; row++) {
      const floor = size * (row + 1) + row * size * 0.12 + size * 0.14;
      context.fillRect(0, floor, w, size * 0.07);
      let x = size * (0.12 - row * 0.3);
      for (let i = 0; x < w; i++) {
        const wide = size * (0.62 + ((i * 31 + row * 17) % 40) / 80);
        const tall = size * (0.6 + ((i * 13 + row * 29) % 30) / 100);
        if (row === 1 && i === 3) {
          context.setLineDash([7, 6]);
          context.lineWidth = 3;
          context.strokeStyle = mark;
          context.strokeRect(x, floor - tall, wide, tall);
          context.setLineDash([]);
          context.strokeStyle = ink;
        } else {
          context.fillStyle = crates[(i * 7 + row * 5) % 3];
          context.fillRect(x, floor - tall, wide, tall);
          context.fillStyle = ink;
          context.strokeStyle = ground;
          context.lineWidth = 1.4;
          context.beginPath();
          context.moveTo(x, floor - tall * 0.66);
          context.lineTo(x + wide, floor - tall * 0.66);
          context.moveTo(x + wide * 0.42, floor - tall);
          context.lineTo(x + wide * 0.42, floor - tall * 0.66);
          context.moveTo(x + wide * 0.58, floor - tall);
          context.lineTo(x + wide * 0.58, floor - tall * 0.66);
          context.stroke();
          context.strokeStyle = ink;
        }
        x += wide + size * 0.07;
      }
    }
  },
};

export async function drawCard(canvas, inks) {
  const width = 640;
  const height = 400;
  const sharp = innerWidth < 700 ? 1.5 : 2;
  canvas.width = width * sharp;
  canvas.height = height * sharp;
  const context = canvas.getContext('2d');
  context.scale(sharp, sharp);
  context.fillStyle = inks.ground;
  context.fillRect(0, 0, width, height);
  context.lineJoin = 'round';
  await cards[canvas.dataset.art](context, width, height, inks);
}
