// The last rows of tiles, and the button that copies the address.

import { say, write } from './language.js';
import { mosaic, pairs, scatter } from './mosaic.js';

export function startFoot(foot) {
  const glazes = pairs();
  mosaic(foot.querySelector('.foot-tiles'), {
    pitch: (width) => (width < 700 ? 36 : 48),
    fromBottom: true,
    plan(column, row) {
      if (row > [0, 1, 2, 1][column % 4]) return null;
      const [star, cross] = glazes[Math.floor(scatter(column, row, 5) * glazes.length)];
      return { star, cross };
    },
  });

  const button = foot.querySelector('#copy-email');
  const email = foot.querySelector('#email');
  write(button, () => say('emailCopy'));
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email.textContent);
      write(button, () => say('emailCopied'));
    } catch {
      getSelection().selectAllChildren(email);
      write(button, () => say('emailSelected'));
    }
    setTimeout(() => write(button, () => say('emailCopy')), 2500);
  });
}
