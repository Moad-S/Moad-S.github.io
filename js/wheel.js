// Projects. What my models look at, in the four languages I speak, stands around
// you in rings. The project cards pass between the rings as you scroll.

import { isRtl, onLanguage } from './language.js';
import { clamp, mix, onScroll, reducedMotion } from './scroll.js';
import { drawCard } from './lens.js';
import { glaze, inksOf } from './theme.js';

const RINGS = [
  { words: ['eyes', 'yeux', 'ojos', 'عيون'], ink: 'sky', mark: 'clay', depth: 0.92, pace: 0.72 },
  { words: ['digits', 'chiffres', 'cifras', 'أرقام'], ink: 'saffron', mark: 'cobalt', depth: 1.04, pace: -0.6 },
  { words: ['dogs', 'chiens', 'perros', 'كلاب'], ink: 'rose', mark: 'milk', depth: 1.04, pace: 0.66 },
  { words: ['cough', 'toux', 'tos', 'سعال'], ink: 'mint', mark: 'saffron', depth: 0.92, pace: -0.8 },
];
// Where each card travels, as a share of the height from the middle.
const LANES = [-0.1, 0.13, -0.12, 0.11, -0.13, 0.12, -0.04];

export function startWheel(section) {
  const scene = section.querySelector('.wheel-scene');
  const letters = section.querySelector('.wheel-letters');
  const cards = [...section.querySelectorAll('.wheel-cards li')];
  const ruler = document.createElement('canvas').getContext('2d');
  let rings = [];
  let radius = 0;
  let near = 0;
  let height = 0;
  let progress = 0;

  function build() {
    const width = scene.clientWidth;
    height = scene.clientHeight;
    near = Math.max(width * 0.8, height * 0.62);
    radius = near;
    // The rings fill the height where the wheel is furthest away.
    const gap = (height / RINGS.length) * 2;
    const size = gap * 1.16;
    section.style.setProperty('--size', `${size}px`);
    section.style.setProperty('--card', `${clamp(width * 0.74, Math.min(width * 1.45, 660), 1180)}px`);
    ruler.font = '600 100px Handjet';

    rings = RINGS.map(({ words, ink, mark, depth, pace }, i) => {
      const row = document.createElement('div');
      row.className = 'wheel-row';
      row.style.setProperty('--ink', glaze(ink));
      row.style.setProperty('--mark', glaze(mark));
      const far = radius * depth;
      const y = (i - (RINGS.length - 1) / 2 - 0.06) * gap * (near + far) / (near + radius);
      const degrees = (wide) => 2 * Math.atan(wide / 2 / far) * (180 / Math.PI);

      // Latin words turn letter by letter. Arabic letters join, so those words stay whole.
      const pieces = [];
      for (const word of words) {
        const arabic = /[\u0600-\u06ff]/.test(word);
        for (const text of arabic ? [word] : [...word]) pieces.push({ text, wide: (ruler.measureText(text).width / 100) * size });
        pieces.push({ text: '', wide: size * 0.6 });
      }
      // The four words close the circle. Whatever is left over goes around the stars.
      const total = pieces.reduce((sum, { wide }) => sum + degrees(wide), 0);
      const spare = (360 - total) / words.length;
      const squeeze = Math.min(1, 360 / total);
      let angle = 0;
      const pieces3d = [];
      for (const { text, wide } of pieces) {
        const own = degrees(wide) * squeeze + (text ? 0 : Math.max(0, spare));
        const piece = document.createElement(text ? 'b' : 'i');
        piece.textContent = text;
        const lift = text ? 0 : size * 0.1;
        pieces3d.push({
          piece,
          angle: -(angle + own / 2),
          own,
          before: `translate(-50%, -50%) perspective(${near.toFixed(1)}px) translateY(${(y + lift).toFixed(1)}px) rotateY(`,
          after: `deg) translateZ(${(-far).toFixed(1)}px)${squeeze < 1 && text ? ` scaleX(${squeeze.toFixed(3)})` : ''}`,
        });
        row.append(piece);
        angle += own;
      }
      return { row, pace, pieces: pieces3d };
    });
    letters.replaceChildren(...rings.map(({ row }) => row));
    turn();
  }

  // Every letter and card carries its whole transform. Safari flattens nested 3D
  // layers here, and then draws everything head-on and far too large.
  function turn() {
    if (!near) return;
    rings.forEach(({ pace, pieces }, i) => {
      const turned = 30 + i * 24 + progress * 300 * pace;
      for (const one of pieces) {
        const angle = ((((turned + one.angle + 180) % 360) + 360) % 360) - 180;
        const shown = Math.abs(angle) < 86 + one.own / 2;
        if (shown !== one.shown) { one.shown = shown; one.piece.style.visibility = shown ? 'visible' : 'hidden'; }
        if (shown) one.piece.style.transform = `${one.before}${angle.toFixed(3)}${one.after}`;
      }
    });
    const each = 0.86 / cards.length;
    cards.forEach((card, i) => {
      const t = (progress - 0.02 - i * each) / (each * 1.9);
      const shown = t > -0.05 && t < 1.05;
      card.style.visibility = shown ? 'visible' : 'hidden';
      if (!shown) return;
      const angle = mix(-68, 68, clamp(t, -0.05, 1.05)) * (isRtl() ? -1 : 1);
      const y = LANES[i] * height * 2;
      card.style.transform = `translate(-50%, -50%) perspective(${near.toFixed(1)}px) translateY(${y.toFixed(1)}px) rotateY(${angle.toFixed(3)}deg) translateZ(${(-radius * 0.965).toFixed(1)}px)`;
    });
  }

  onScroll(section, (box) => {
    progress = clamp(-box.top / (box.height - innerHeight), -0.15, 1.15);
    turn();
  });

  const fonts = [['600 100px Handjet', 'eyes'], ['600 100px Handjet', 'عيون'], ['600 21px "Atkinson Next"', 'dog']];
  Promise.allSettled(fonts.map((font) => document.fonts.load(...font))).then(() => {
    new ResizeObserver(build).observe(scene);
    cards.forEach(paint);
  });
  function paint(card) {
    const canvas = card.querySelector('canvas');
    drawCard(canvas, inksOf(card)).catch((error) => console.error(canvas.dataset.art, error));
  }
  // The dog's card has breeds written on it.
  onLanguage(() => {
    turn();
    document.fonts.load('600 21px "Readex Pro"', 'كلب').finally(() => paint(cards.find((card) => card.querySelector('[data-art="dog"]'))));
  });

  // Tabbing to a card brings the page to where that card is in front.
  cards.forEach((card, i) => card.querySelector('a').addEventListener('focus', (event) => {
    if (!event.target.matches(':focus-visible')) return;
    const box = section.getBoundingClientRect();
    const each = 0.86 / cards.length;
    const at = 0.02 + i * each + each * 0.95;
    scrollTo({ top: box.top + scrollY + at * (box.height - innerHeight), behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }));
}
