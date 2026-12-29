import Lenis from '../vendor/lenis.mjs';
import { startLanguage } from './language.js';
import { reducedMotion } from './scroll.js';
import { startTitle } from './title.js';
import { startField } from './field.js';
import { startRail } from './rail.js';
import { startRoom } from './room.js';
import { startWheel } from './wheel.js';
import { startRetina } from './retina.js';
import { startDigits } from './digits.js';
import { startDogs } from './dogs.js';
import { startCough } from './cough.js';
import { startIntake } from './intake.js';
import { startWork } from './work.js';
import { startContact } from './contact.js';
import { startFoot } from './foot.js';

// Each part stands alone, so one failing never takes the page with it.
const parts = {
  '.tongues': startLanguage,
  '.rail': startRail,
  '#wall': startTitle,
  '#field': startField,
  '.room': startRoom,
  '.wheel': startWheel,
  '.retina': startRetina,
  '.digits': startDigits,
  '.dogs': startDogs,
  '.cough': startCough,
  '.intake': startIntake,
  '.jobs': startWork,
  '.contact': startContact,
  '.foot': startFoot,
};

for (const [selector, start] of Object.entries(parts)) {
  Promise.resolve(document.querySelector(selector))
    .then(start)
    .catch((error) => console.error(selector, error));
}

// Mouse wheels jump. This turns the jumps into a glide; touch stays native.
if (!reducedMotion.matches && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const lenis = new Lenis({ anchors: true, lerp: 0.12 });
  const frame = (time) => { lenis.raf(time); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}
