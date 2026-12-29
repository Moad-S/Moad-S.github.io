// One cough, drawn two ways. Scrolling unfolds the sound wave into its pitches:
// each row is a band of pitch, low notes in front, and height is loudness.

import { say, write } from './language.js';
import { clamp, ease, fitCanvas, mix, onScroll, reducedMotion, whileVisible } from './scroll.js';
import { inksOf } from './theme.js';

export async function startCough(section) {
  const canvas = section.querySelector('canvas');
  const sound = section.querySelector('audio');
  const button = section.querySelector('#cough-play');
  const { wave, bands, seconds } = await (await fetch('assets/data/cough.json')).json();
  const steps = bands[0].length;
  const loudest = bands.map((band) => Math.max(...band) / 99);

  const words = section.querySelector('.cough-words');
  // On a phone, upright or sideways, the words would leave the drawing no room, so they go above it.
  const track = section.querySelector('.cough-track');
  const phone = matchMedia('(max-width: 760px), (max-height: 540px)');
  const text = [...words.children].slice(0, 2);
  const head = document.createElement('div');
  head.className = 'cough-head';
  function arrange() {
    if (phone.matches) { head.append(...text); track.before(head); }
    else { words.prepend(...text); head.remove(); }
  }
  arrange();
  phone.addEventListener('change', arrange);
  let unfold = 0;
  let playhead = -1;
  const inks = inksOf(section);

  function draw() {
    const { context, width, height } = fitCanvas(canvas);
    context.clearRect(0, 0, width, height);
    const narrow = width < 860;
    const left = narrow ? 0 : width * 0.06;
    const right = width;
    // The drawing gets whatever height the words leave free.
    const free = words.offsetHeight + 12;
    const waveY = mix(free, height, 0.52);

    // The pitches, from the highest row at the back to the lowest in front.
    const shown = ease(0.08, 0.36, unfold);
    if (shown > 0) {
      const open = ease(0.1, 0.8, unfold);
      const lift = (height - free) * (narrow ? 0.30 : 0.36) * open;
      const back = mix(waveY, free + lift * 0.62, open);
      const front = mix(waveY, height * 0.97, open);
      const now = playhead * steps;
      context.lineJoin = 'round';
      for (let row = bands.length - 1; row >= 0; row--) {
        const depth = 1 - row / (bands.length - 1);
        const y = mix(back, front, depth ** 1.25);
        const inset = (1 - depth) * width * (narrow ? 0.02 : 0.12) * open;
        const x0 = left + inset;
        const x1 = right - inset * 0.35;
        const line = new Path2D();
        for (let i = 0; i < steps; i++) {
          let value = (bands[row][i] / 99) ** 1.7;
          if (playhead >= 0) value *= 1 + 0.9 * Math.exp(-(((i - now) / 5) ** 2));
          const x = mix(x0, x1, i / (steps - 1));
          i ? line.lineTo(x, y - value * lift) : line.moveTo(x, y - value * lift);
        }
        const fill = new Path2D(line);
        fill.lineTo(x1, y + 40);
        fill.lineTo(x0, y + 40);
        context.globalAlpha = shown;
        context.fillStyle = inks.ground;
        context.fill(fill);
        context.lineWidth = mix(1, 2.4, depth) + loudest[row] * 0.6;
        context.strokeStyle = `rgb(${inks.inkRgb.map((from, c) => Math.round(mix(from, inks.markRgb[c], depth ** 2)))})`;
        context.stroke(line);
      }
      context.globalAlpha = 1;
    }

    // The wave.
    const waveShown = 1 - ease(0.12, 0.42, unfold);
    if (waveShown > 0.01) {
      const tall = (height - free) * 0.42;
      context.globalAlpha = waveShown;
      context.lineWidth = 2.5;
      context.strokeStyle = inks.mark;
      context.beginPath();
      wave.forEach((value, i) => {
        const x = mix(left, right, i / (wave.length - 1));
        const y = waveY - Math.sign(value) * Math.abs(value) ** 0.75 * tall;
        i ? context.lineTo(x, y) : context.moveTo(x, y);
      });
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  onScroll(track, (box) => {
    const room = box.height - innerHeight;
    unfold = reducedMotion.matches ? 1 : clamp(-box.top / room * 1.15 + 0.02);
    draw();
  });

  function follow() {
    if (sound.paused) return;
    playhead = sound.currentTime / seconds;
    draw();
    requestAnimationFrame(follow);
  }
  const rest = () => { playhead = -1; write(button, () => say('coughPlay')); draw(); };
  write(button, () => say('coughPlay'));
  sound.addEventListener('ended', rest);
  sound.addEventListener('pause', rest);
  button.addEventListener('click', async () => {
    if (!sound.paused) { sound.pause(); return; }
    try {
      sound.currentTime = 0;
      await sound.play();
      write(button, () => say('coughStop'));
      follow();
    } catch {
      write(button, () => say('coughBlocked'));
    }
  });
  whileVisible(section, () => {}, () => sound.pause());
}
