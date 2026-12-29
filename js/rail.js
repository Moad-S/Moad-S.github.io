// The menu. It stays plain so that it reads as a menu. Only the strip along its
// edge is tiled, and that fills up as you read. In the opening, pointing at an
// item also chooses what the lines draw.

import { isRtl, onLanguage } from './language.js';
import { mosaic, pairs, scatter } from './mosaic.js';
import { glaze } from './theme.js';

export function startRail(rail) {
  const links = [...rail.querySelectorAll('a')];
  const sections = links.map((link) => document.querySelector(link.getAttribute('href')));
  const wheel = document.querySelector('.wheel');
  const opening = document.querySelector('.opening');
  const glazes = pairs();
  const bare = { star: '#34387c', cross: glaze('night') };
  let share = 0;

  const canvas = rail.querySelector('canvas');

  const strip = mosaic(canvas, {
    pitch: () => Math.min(canvas.clientWidth, canvas.clientHeight),
    plan(column, row, { columns, rows }) {
      // Down the side of the page, or along the top of the menu on phones.
      const along = rows > columns ? row / rows : (isRtl() ? columns - 1 - column : column) / columns;
      if (along >= share) return bare;
      const [star, cross] = glazes[Math.floor(scatter(row, column, 9) * glazes.length)];
      return { star, cross };
    },
  });

  let shown = null;
  let steps = -1;
  let drawn = null;
  function mark() {
    const middle = innerHeight / 2;
    let now = 0;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= middle) now = i; });
    // Between the introduction and the first project no item is the right one.
    if (now === 0 && wheel.getBoundingClientRect().top <= middle) now = -1;
    const inOpening = scrollY < innerHeight * 0.6;
    if (now !== shown) {
      links.forEach((link, i) => (i === now ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
      shown = now;
    }
    links.forEach((link) => link.classList.toggle('is-drawn', inOpening && link.dataset.subject === drawn));
    share = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const at = Math.round(share * 90);
    if (at !== steps) { steps = at; strip.build(); }
  }
  addEventListener('scroll', mark, { passive: true });
  opening.addEventListener('subject', ({ detail }) => { drawn = detail; mark(); });
  onLanguage(() => { steps = -1; mark(); });
  mark();

  for (const link of links) {
    if (!link.dataset.subject) continue;
    const show = () => {
      if (scrollY < innerHeight * 0.6) opening.dispatchEvent(new CustomEvent('choose', { detail: link.dataset.subject }));
    };
    link.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') show(); });
    link.addEventListener('focus', show);
  }
}
