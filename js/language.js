// English, French and Arabic. English is what index.html says; the other two
// come from js/words/. Arabic also turns the page around, right to left.

import ar from './words/ar.js';
import en from './words/en.js';
import fr from './words/fr.js';
import { reducedMotion } from './scroll.js';

const WORDS = { en, fr, ar };
const KEPT = 'language';
const root = document.documentElement;
const listeners = [];
const written = new Map();
let now = 'en';

export const language = () => now;
export const isRtl = () => root.dir === 'rtl';

/** Words for scripts, in the current language. */
export function say(key, ...values) {
  const words = WORDS[now].live[key];
  return typeof words === 'function' ? words(...values) : words;
}

/** Writes words into an element, and writes them again when the language changes. */
export function write(element, make) {
  written.set(element, make);
  element.textContent = make();
}

/** Calls `run` after every change of language. */
export const onLanguage = (run) => listeners.push(run);

/** The name of a dog breed, given its number and the model's own list. */
export const breedName = (breeds, number) => WORDS[now].breeds?.[number] ?? breeds[number].split('-').join(' ');

// Links, buttons and labels inside a sentence stay the same elements in every
// language, so whatever is attached to them keeps working.
const IN_BRACES = /(\{[^}]*\})/;
const parts = [...document.querySelectorAll('[data-t]')].map((element) => ({
  element,
  key: element.dataset.t,
  children: [...element.children],
  english: [...element.childNodes].map((node) => (node.nodeType === Node.ELEMENT_NODE ? `{${node.textContent}}` : node.data)).join(''),
}));
const labels = [...document.querySelectorAll('[data-t-label]')].map((element) => (
  { element, key: element.dataset.tLabel, english: element.getAttribute('aria-label') }
));
const about = document.querySelector('meta[name="description"]');
const englishAbout = about.content;

const COVID = /(COVID-19|كوفيد-19)/;

/** Keeps a comma or a full stop on the same line as the button before it. */
function holdMarks(element) {
  for (const button of element.querySelectorAll('button')) {
    const after = button.nextSibling;
    if (after?.nodeType !== Node.TEXT_NODE || !/^[,.،]/.test(after.data)) continue;
    const held = document.createElement('span');
    held.className = 'held';
    button.before(held);
    held.append(button, after.data[0]);
    after.data = after.data.slice(1);
  }
  // Nor does COVID-19 break at its hyphen.
  for (const text of [...element.childNodes]) {
    if (text.nodeType !== Node.TEXT_NODE || !COVID.test(text.data)) continue;
    text.replaceWith(...text.data.split(COVID).filter(Boolean).map((part) => {
      if (!COVID.test(part)) return part;
      const held = document.createElement('span');
      held.className = 'held';
      held.textContent = part;
      return held;
    }));
  }
}
parts.forEach(({ element }) => holdMarks(element));

function fill({ element, key, children, english }, words) {
  let next = 0;
  element.replaceChildren(...(words?.[key] ?? english).split(IN_BRACES).filter(Boolean).map((part) => {
    if (part[0] !== '{') return part;
    const child = children[next++];
    child.textContent = part.slice(1, -1);
    return child;
  }));
  holdMarks(element);
}

function speak(name) {
  now = name;
  const { page, labels: names, description } = WORDS[name];
  root.lang = name;
  root.dir = name === 'ar' ? 'rtl' : 'ltr';
  document.title = say('title');
  about.content = description ?? englishAbout;
  parts.forEach((part) => fill(part, page));
  labels.forEach(({ element, key, english }) => element.setAttribute('aria-label', names?.[key] ?? english));
  for (const [element, make] of written) {
    if (element.isConnected) element.textContent = make();
    else written.delete(element);
  }
  listeners.forEach((run) => run());
  dispatchEvent(new Event('resize')); // everything that depends on the layout measures again
}

/** Keeps the reader at the same place while the page around them changes length. */
function stayingPut(change) {
  const middle = innerHeight / 2;
  const places = [...document.querySelectorAll('section, article, footer')];
  const here = places.findLast((place) => place.getBoundingClientRect().top <= middle) ?? places[0];
  const box = here.getBoundingClientRect();
  const share = (middle - box.top) / box.height;
  const atTop = scrollY < 10;
  change();
  if (atTop) return;
  const { top, height } = here.getBoundingClientRect();
  scrollTo({ top: scrollY + top + share * height - middle, behavior: 'instant' });
}

const remembered = () => {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked in WORDS) return asked;
  try { return localStorage.getItem(KEPT); } catch { return null; }
};

export function startLanguage(holder) {
  const buttons = [...holder.querySelectorAll('[data-speak]')];
  const mark = () => buttons.forEach((button) => button.setAttribute('aria-pressed', button.dataset.speak === now));
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const name = button.dataset.speak;
      if (name === now) return;
      stayingPut(() => speak(name));
      mark();
      try { localStorage.setItem(KEPT, name); } catch { /* Private windows may refuse. The page still changes. */ }
      if (reducedMotion.matches) return;
      // The headings are laid again, tile by tile.
      for (const heading of document.querySelectorAll('h1, h2')) {
        const { top, bottom } = heading.getBoundingClientRect();
        if (bottom < 0 || top > innerHeight) continue;
        heading.animate([{ fontWeight: 100, opacity: 0 }, { fontWeight: 900, opacity: 1, offset: 0.6 }, { fontWeight: 640 }], { duration: 650, easing: 'ease-out' });
      }
    });
  }
  const first = remembered();
  if (first !== 'en' && first in WORDS) speak(first);
  mark();
  root.classList.remove('is-turning');
}
