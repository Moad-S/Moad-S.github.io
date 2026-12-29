// A short Care-AI conversation. Words in [field|brackets] are the ones the
// assistant writes into the doctor's record.

import { language, onLanguage } from './language.js';
import { once, reducedMotion } from './scroll.js';

const TALKS = {
  en: {
    chat: [
      'What brings you in today?',
      'I’ve had [concern|headaches] for [concern|two weeks], mostly [concern|behind my left eye].',
      'Are you taking anything for them?',
      '[medicines|Paracetamol, most evenings].',
      'Do you have any allergies?',
      'Yes, [allergies|penicillin].',
      'Does anyone in your family get migraines?',
      '[family|My mother] did.',
    ],
    record: {
      concern: ['Main concern', 'Headaches for two weeks, behind the left eye'],
      medicines: ['Medicines', 'Paracetamol, most evenings'],
      allergies: ['Allergies', 'Penicillin'],
      family: ['Family history', 'Migraines (mother)'],
      operations: ['Past operations', 'Not asked'],
    },
  },
  es: {
    chat: [
      '¿Qué le trae hoy a la consulta?',
      'Tengo [concern|dolor de cabeza] desde hace [concern|dos semanas], sobre todo [concern|detrás del ojo izquierdo].',
      '¿Toma algo para el dolor?',
      '[medicines|Paracetamol, casi todas las noches].',
      '¿Tiene alguna alergia?',
      'Sí, a la [allergies|penicilina].',
      '¿Alguien de su familia tiene migrañas?',
      '[family|Mi madre] las tenía.',
    ],
    record: {
      concern: ['Motivo de consulta', 'Dolor de cabeza desde hace dos semanas, detrás del ojo izquierdo'],
      medicines: ['Medicamentos', 'Paracetamol, casi todas las noches'],
      allergies: ['Alergias', 'Penicilina'],
      family: ['Antecedentes familiares', 'Migrañas (madre)'],
      operations: ['Operaciones anteriores', 'No se ha preguntado'],
    },
  },
  fr: {
    chat: [
      'Qu’est-ce qui vous amène aujourd’hui ?',
      'J’ai [concern|mal à la tête] depuis [concern|deux semaines], surtout [concern|derrière l’œil gauche].',
      'Prenez-vous quelque chose contre la douleur ?',
      'Du [medicines|paracétamol, presque tous les soirs].',
      'Avez-vous des allergies ?',
      'Oui, à la [allergies|pénicilline].',
      'Quelqu’un de votre famille a-t-il des migraines ?',
      '[family|Ma mère] en avait.',
    ],
    record: {
      concern: ['Motif de consultation', 'Mal à la tête depuis deux semaines, derrière l’œil gauche'],
      medicines: ['Médicaments', 'Paracétamol, presque tous les soirs'],
      allergies: ['Allergies', 'Pénicilline'],
      family: ['Antécédents familiaux', 'Migraines (mère)'],
      operations: ['Opérations passées', 'Question non posée'],
    },
  },
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function startIntake(section) {
  const chat = section.querySelector('#intake-chat');
  const record = section.querySelector('#intake-record');
  const buttons = [...section.querySelectorAll('[data-language]')];
  let run = 0; // a new run cancels the one before it

  function render(language, finished) {
    const talk = TALKS[language];
    chat.lang = record.lang = language;
    chat.replaceChildren(...talk.chat.map((line, i) => {
      const item = document.createElement('li');
      item.className = `cut ${i % 2 ? 'patient' : 'assistant'}`;
      item.classList.toggle('is-waiting', !finished);
      for (const part of line.split(/(\[[^\]]+\])/)) {
        const [, field, words] = part.match(/^\[(\w+)\|(.+)\]$/) ?? [];
        if (!field) { item.append(part); continue; }
        const mark = document.createElement('mark');
        mark.dataset.field = field;
        mark.textContent = words;
        mark.classList.toggle('is-taken', finished);
        item.append(mark);
      }
      return item;
    }));
    record.replaceChildren(...Object.entries(talk.record).map(([field, [name, value]]) => {
      const row = document.createElement('div');
      row.dataset.field = field;
      row.classList.toggle('is-empty', !finished);
      row.classList.toggle('is-unasked', field === 'operations');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = name;
      detail.textContent = value;
      row.append(term, detail);
      return row;
    }));
  }

  /** Moves a copy of the marked words from the chat into the record. */
  function fly(mark, target) {
    // On a phone the record is under the chat, out of sight, so there is nowhere to fly to.
    if (record.getBoundingClientRect().top >= chat.getBoundingClientRect().bottom) return pause(420);
    const from = mark.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const copy = document.createElement('span');
    copy.className = 'flying';
    copy.textContent = mark.textContent;
    copy.style.cssText = `left:${from.left}px;top:${from.top}px;font-size:${getComputedStyle(mark).fontSize}`;
    document.body.append(copy);
    const dx = to.left - from.left;
    const dy = to.top - from.top;
    return copy.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 26}px)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
      ],
      { duration: 720, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
    ).finished.finally(() => copy.remove());
  }

  async function play(language) {
    const mine = ++run;
    render(language, false);
    for (const item of [...chat.children]) {
      item.classList.remove('is-waiting');
      await pause(item.classList.contains('patient') ? 520 : 780);
      if (mine !== run) return;
      const marks = [...item.querySelectorAll('mark')];
      if (!marks.length) continue;
      const row = record.querySelector(`[data-field="${marks[0].dataset.field}"]`);
      marks.forEach((mark) => mark.classList.add('is-taken'));
      await Promise.all(marks.map((mark) => fly(mark, row.querySelector('dd'))));
      if (mine !== run) return;
      row.classList.remove('is-empty');
      await pause(260);
      if (mine !== run) return;
    }
    record.lastElementChild.classList.remove('is-empty');
  }

  let chosen = false;
  function show(name) {
    run++;
    buttons.forEach((button) => button.setAttribute('aria-pressed', button.dataset.language === name));
    render(name, true);
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      chosen = true;
      show(button.dataset.language);
    });
  }
  // The app speaks English, Spanish and French, so an Arabic reader gets the English example.
  const nearest = () => (language() === 'fr' ? 'fr' : 'en');
  onLanguage(() => { if (!chosen) show(nearest()); });

  show(nearest());
  run = 0;
  if (reducedMotion.matches) return;
  once(chat, () => { if (run === 0) play(nearest()); }, 0.3);
}
