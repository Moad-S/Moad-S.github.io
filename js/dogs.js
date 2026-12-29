// The dog detector from github.com/Moad-S/Dog-Specie-GUI-Detector. The four
// sample photos show saved output from the same weights (assets/data/dogs.json);
// a visitor's photo runs live in a worker.

import { breedName, onLanguage, say, write } from './language.js';
import { once, reducedMotion } from './scroll.js';

const SAMPLES = [
  { id: 'rottweiler', source: 'dogsTest', anchor: 'xMidYMax', thumb: '50% 82%' },
  { id: 'samoyed', source: 'dogsGenerated', anchor: 'xMinYMid', thumb: '50% 65%' },
  { id: 'beagle', source: 'dogsGenerated', anchor: 'xMidYMid', thumb: '50% 65%' },
  { id: 'corgi', source: 'dogsGenerated', anchor: 'xMidYMid', thumb: '50% 75%' },
];

const svg = (tag, attributes) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
};

const percent = (share) => `${Math.round(share * 100)}%`;

export async function startDogs(section) {
  const [saved, { breeds }] = await Promise.all(
    ['assets/data/dogs.json', 'assets/models/dog.json'].map(async (url) => (await fetch(url)).json()),
  );
  const view = section.querySelector('#dog-view');
  const title = section.querySelector('#dog-breed');
  const guesses = section.querySelector('#dog-guesses');
  const source = section.querySelector('#dog-source');
  const status = section.querySelector('#dog-status');
  const file = section.querySelector('#dog-file');

  function show({ url, size: [width, height], fit, caption }) {
    view.setAttribute('viewBox', `0 0 ${width} ${height}`);
    view.setAttribute('preserveAspectRatio', fit);
    view.replaceChildren(svg('image', { href: url, width, height }));
    write(source, () => say(caption));
  }

  function mark({ size: [width, height], considered, dogs }) {
    view.querySelectorAll('g').forEach((group) => group.remove());
    const place = ([x1, y1, x2, y2]) => ({ x: x1 * width, y: y1 * height, width: (x2 - x1) * width, height: (y2 - y1) * height });
    const thin = svg('g', { class: 'considered' });
    const thick = svg('g', { class: 'found' });
    view.append(thin, thick);

    // Every place the model considered appears, least likely first. Then its answer.
    const animate = !reducedMotion.matches;
    [...considered].reverse().forEach((box, i) => {
      const rect = svg('rect', { ...place(box), opacity: 0.25 + 0.6 * Math.min(1, box[4] * 2) });
      thin.append(rect);
      if (animate) rect.animate({ opacity: [0, 1, rect.getAttribute('opacity')] }, { duration: 420, delay: i * 22, fill: 'backwards' });
    });
    const wait = animate ? considered.length * 22 + 250 : 0;
    dogs.forEach((dog, i) => {
      const rect = svg('rect', place(dog.box));
      thick.append(rect);
      if (animate) rect.animate({ opacity: [0, 1] }, { duration: 220, delay: wait + i * 80, fill: 'backwards' });
    });

    guesses.replaceChildren();
    if (!dogs.length) {
      write(title, () => say('dogsNone'));
      return;
    }
    const names = () => dogs.map((dog) => breedName(breeds, dog.guesses[0][0]));
    write(title, () => (dogs.length > 1 ? say('dogsMany', dogs.length, names()) : names()[0]));
    if (dogs.length > 1) return;
    for (const [breed, share] of dogs[0].guesses) {
      const row = document.createElement('li');
      const name = document.createElement('span');
      const track = document.createElement('span');
      const bar = document.createElement('i');
      const value = document.createElement('b');
      write(name, () => breedName(breeds, breed));
      bar.style.cssText = `display:block;width:${Math.max(share * 100, 1)}%`;
      track.append(bar);
      value.textContent = percent(share);
      row.append(name, track, value);
      guesses.append(row);
    }
  }

  const buttons = SAMPLES.map((sample) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cut';
    const thumb = new Image();
    Object.assign(thumb, { src: `assets/photos/${sample.id}.jpg`, alt: '', loading: 'lazy' });
    thumb.style.objectPosition = sample.thumb;
    button.append(thumb);
    button.addEventListener('click', () => choose(sample));
    section.querySelector('#dog-choices').append(button);
    return button;
  });
  const label = () => buttons.forEach((button, i) => button.setAttribute('aria-label', breedName(breeds, saved[SAMPLES[i].id].dogs[0].guesses[0][0])));
  onLanguage(label);
  label();
  const press = (chosen) => buttons.forEach((button, i) => button.setAttribute('aria-pressed', SAMPLES[i] === chosen));

  function choose(sample, withMarks = true) {
    press(sample);
    show({ url: `assets/photos/${sample.id}.jpg`, size: saved[sample.id].size, fit: `${sample.anchor} slice`, caption: sample.source });
    if (withMarks) mark(saved[sample.id]);
  }

  write(status, () => say('dogsReady'));
  choose(SAMPLES[0], false);
  once(view, () => { if (!view.querySelector('g')) mark(saved.rottweiler); }, 0.45);

  let worker = null;
  let ticket = 0;

  function startWorker() {
    worker = new Worker(new URL('./dog-worker.js', import.meta.url), { type: 'module' });
    worker.addEventListener('error', () => fail());
    worker.addEventListener('message', ({ data }) => {
      if (data.loaded !== undefined) {
        write(status, () => say('dogsLoading', Math.round(data.loaded * 100)));
      } else if (data.id === ticket) {
        if (data.error) return fail(data.error);
        mark(data);
        write(status, () => say('dogsDone', (data.milliseconds / 1000).toFixed(1)));
      }
    });
  }

  function fail(reason) {
    if (reason) console.error('Dog detector:', reason);
    worker?.terminate();
    worker = null;
    write(title, () => say('dogsFailed'));
    write(status, () => say('dogsFailedWhy'));
  }

  file.addEventListener('change', async () => {
    const [photo] = file.files;
    file.value = '';
    if (!photo) return;
    let bitmap;
    try {
      bitmap = await createImageBitmap(photo);
    } catch {
      write(status, () => say('dogsUnreadable'));
      return;
    }
    press(null);
    const reader = new FileReader();
    reader.onload = () => {
      show({ url: reader.result, size: [bitmap.width, bitmap.height], fit: 'xMidYMid meet', caption: 'dogsYours' });
      write(title, () => say('dogsLooking'));
      guesses.replaceChildren();
      if (!worker) {
        write(status, () => say('dogsLoading', 0));
        startWorker();
      } else {
        write(status, () => say('dogsRunning'));
      }
      worker.postMessage({ id: ++ticket, bitmap }, [bitmap]);
    };
    reader.readAsDataURL(photo);
  });
}
