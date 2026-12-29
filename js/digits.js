// Runs the logistic regression from github.com/Moad-S/logistic-regression-MNIST.
// assets/models/digits.json holds its 10 × 784 weights followed by 10 intercepts,
// taken from model/logi-reg-100.sav.

import { onLanguage, say, write } from './language.js';
import { star } from './mosaic.js';
import { once, reducedMotion } from './scroll.js';
import { channels, glaze } from './theme.js';

const SIDE = 28;

// A 3, as pen positions on a unit square, drawn when the section comes into view.
const EXAMPLE = [[0.33, 0.27], [0.41, 0.2], [0.53, 0.18], [0.64, 0.23], [0.67, 0.33], [0.61, 0.42], [0.49, 0.47], [0.61, 0.5], [0.69, 0.59], [0.68, 0.71], [0.58, 0.79], [0.45, 0.8], [0.33, 0.74]];

function readDigit(model, pixels) {
  const scores = new Float64Array(10);
  for (let digit = 0; digit < 10; digit++) {
    let sum = model[7840 + digit];
    for (let i = 0; i < 784; i++) sum += model[digit * 784 + i] * pixels[i];
    scores[digit] = sum;
  }
  const top = Math.max(...scores);
  const odds = scores.map((score) => Math.exp(score - top));
  const total = odds.reduce((a, b) => a + b);
  return Array.from(odds, (value) => value / total);
}

/** Centres the drawing the way MNIST does: 20 pixels tall or wide, balanced on its centre of mass. */
function toMnist(pad) {
  const { width, height } = pad;
  const ink = pad.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  let left = width, right = -1, top = height, bottom = -1, mass = 0, mx = 0, my = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const a = ink[(y * width + x) * 4 + 3];
      if (a < 40) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      mass += a; mx += a * x; my += a * y;
    }
  }
  if (!mass) return null;
  const scale = 20 / Math.max(right - left, bottom - top, 60);

  // Shrink in halves, so that thin strokes keep their weight.
  let source = pad;
  let factor = 1;
  while (scale / factor < 0.5) {
    const half = new OffscreenCanvas(source.width / 2, source.height / 2);
    half.getContext('2d').drawImage(source, 0, 0, half.width, half.height);
    source = half;
    factor /= 2;
  }
  const small = new OffscreenCanvas(SIDE, SIDE);
  const context = small.getContext('2d');
  const k = scale / factor;
  context.drawImage(source, 14 - (mx / mass) * scale, 14 - (my / mass) * scale, source.width * k, source.height * k);
  const data = context.getImageData(0, 0, SIDE, SIDE).data;
  return Float32Array.from({ length: 784 }, (_, i) => data[i * 4 + 3]);
}

function paintPixels(canvas, colourAt) {
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(SIDE, SIDE);
  for (let i = 0; i < 784; i++) {
    const [r, g, b] = colourAt(i);
    image.data.set([r, g, b, 255], i * 4);
  }
  context.putImageData(image, 0, 0);
}

const tint = (from, to, amount) => from.map((value, i) => value + (to[i] - value) * Math.min(1, amount));

export async function startDigits(section) {
  const { unit, values } = await (await fetch('assets/models/digits.json')).json();
  const model = Float32Array.from(values, (value) => value * unit);
  const pad = section.querySelector('#pad');
  const evidence = section.querySelector('#evidence');
  const digit = section.querySelector('#reading-digit');
  const note = section.querySelector('#reading-note');
  const pen = pad.getContext('2d', { willReadFrequently: true });
  // Night argues for a digit, clay against it.
  const [FOR, AGAINST, PAPER] = ['night', 'clay', 'saffron'].map((name) => channels(glaze(name)));
  const penColour = glaze('cobalt');
  evidence.width = evidence.height = 1120;
  const wall = evidence.getContext('2d');

  /** The drawing as a wall of 28 × 28 tiles. Stars argue for the answer, diamonds against. */
  function layTiles(pixels, pull, strongest) {
    const cell = evidence.width / SIDE;
    const groups = { ink: new Path2D(), stars: new Path2D(), diamonds: new Path2D() };
    for (let i = 0; i < 784; i++) {
      const x = (i % SIDE + 0.5) * cell;
      const y = (Math.floor(i / SIDE) + 0.5) * cell;
      groups.ink.rect(x - 2, y - 2, 4, 4);
      if (!pixels?.[i]) continue;
      const size = cell * 0.52 * Math.min(1, 0.24 + (Math.abs(pull[i]) / strongest) ** 0.6);
      if (pull[i] > 0) star(groups.stars, x, y, size);
      else {
        groups.diamonds.moveTo(x, y - size);
        groups.diamonds.lineTo(x + size, y);
        groups.diamonds.lineTo(x, y + size);
        groups.diamonds.lineTo(x - size, y);
        groups.diamonds.closePath();
      }
    }
    wall.clearRect(0, 0, evidence.width, evidence.height);
    for (const [name, colour] of [['ink', '#3a3d78'], ['stars', '#5f86ff'], ['diamonds', glaze('clay')]]) {
      wall.fillStyle = colour;
      wall.fill(groups[name]);
    }
  }

  const rows = Array.from({ length: 10 }, (_, n) => {
    const row = document.createElement('li');
    row.innerHTML = `<canvas role="img"></canvas><div class="template-row"><b>${n}</b><span></span></div><div class="template-bar"><i></i></div>`;
    const weights = model.subarray(n * 784, n * 784 + 784);
    const strongest = [...weights].map(Math.abs).sort((a, b) => b - a)[12];
    section.querySelector('#templates').append(row);
    const paint = () => paintPixels(row.firstChild, (i) => tint(PAPER, weights[i] > 0 ? FOR : AGAINST, (Math.abs(weights[i]) / strongest) ** 0.8));
    return { row, paint, bar: row.querySelector('i'), share: row.querySelector('span') };
  });

  function showReading() {
    const pixels = toMnist(pad);
    const shares = pixels ? readDigit(model, pixels) : null;
    const answer = shares ? shares.indexOf(Math.max(...shares)) : -1;
    rows.forEach(({ row, bar, share }, n) => {
      row.classList.toggle('is-answer', n === answer);
      bar.style.transform = `scaleX(${shares?.[n] ?? 0})`;
      share.textContent = shares ? `${Math.round(shares[n] * 100)}%` : '';
    });
    digit.textContent = shares ? answer : '';
    if (!shares) {
      write(note, () => say('digitsStart'));
      layTiles();
      return;
    }
    const second = shares.indexOf(Math.max(...shares.filter((_, n) => n !== answer)));
    const sure = Math.round(shares[answer] * 100);
    write(note, () => (shares[answer] > 0.95 ? say('digitsSure', sure) : say('digitsSecond', sure, second)));

    // Weights are compared with the average digit, so that ink counts for or against this one.
    const pull = Float32Array.from(pixels, (ink, i) => {
      let mean = 0;
      for (let n = 0; n < 10; n++) mean += model[n * 784 + i] / 10;
      return ink * (model[answer * 784 + i] - mean);
    });
    const strongest = [...pull].map(Math.abs).sort((a, b) => b - a)[8] || 1;
    layTiles(pixels, pull, strongest);
  }

  let queued = false;
  const update = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; showReading(); });
  };

  const clear = () => { pen.clearRect(0, 0, pad.width, pad.height); update(); };
  const stroke = (from, to) => {
    pen.lineWidth = pad.width * 0.078;
    pen.lineCap = pen.lineJoin = 'round';
    pen.strokeStyle = penColour;
    pen.beginPath();
    pen.moveTo(...from);
    pen.lineTo(...to);
    pen.stroke();
    update();
  };

  let example = 'waiting'; // then 'drawing', 'done', and 'gone' once the visitor draws
  let last = null;
  const position = (event) => {
    const box = pad.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * pad.width, ((event.clientY - box.top) / box.height) * pad.height];
  };
  pad.addEventListener('pointerdown', (event) => {
    if (example !== 'gone') { example = 'gone'; clear(); }
    pad.setPointerCapture(event.pointerId);
    last = position(event);
    stroke(last, last);
  });
  pad.addEventListener('pointermove', (event) => {
    if (!last) return;
    const steps = event.getCoalescedEvents?.() ?? [];
    for (const step of steps.length ? steps : [event]) {
      const next = position(step);
      stroke(last, next);
      last = next;
    }
  });
  for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, () => { last = null; });
  section.querySelector('#pad-clear').addEventListener('click', () => { example = 'gone'; clear(); });

  const label = () => rows.forEach(({ row }, n) => row.firstChild.setAttribute('aria-label', say('digitsWeights', n)));
  onLanguage(label);
  label();
  rows.forEach(({ paint }) => paint());
  showReading();
  once(pad, () => {
    if (example !== 'waiting') return;
    example = 'drawing';
    const points = EXAMPLE.map((point) => point.map((value) => value * pad.width));
    if (reducedMotion.matches) {
      points.slice(1).forEach((point, i) => stroke(points[i], point));
      return;
    }
    const began = performance.now();
    let drawn = 0;
    (function draw(now) {
      if (example !== 'drawing') return;
      const reach = Math.min(1, Math.max(0, now - began) / 1500) * (points.length - 1);
      while (drawn < reach) {
        const i = Math.floor(drawn);
        const next = Math.min(i + 1, reach);
        const at = (t) => [0, 1].map((axis) => points[i][axis] + ((points[i + 1] ?? points[i])[axis] - points[i][axis]) * (t - i));
        stroke(at(drawn), at(next));
        drawn = next;
      }
      if (reach < points.length - 1) requestAnimationFrame(draw);
      else example = 'done';
    })(began);
  }, 0.6);
}
