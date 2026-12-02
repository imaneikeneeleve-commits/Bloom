// Composition de la session du jour : Express (5 min), Normale (12 min), Longue (25 min).
// Il y a toujours de l'oral, même en Express. L'état est sauvegardé pour reprendre exactement.

import { kv } from '../core/db.js';
import { content } from '../core/content.js';
import { today } from '../core/ui.js';
import { aiReady } from '../ai/client.js';

export const FORMATS = {
  express: { label: 'Express', minutes: 5, desc: '5 cartes et une minute d\'oral' },
  normale: { label: 'Normale', minutes: 12, desc: 'Cartes, oral de terrain, micro-rédaction' },
  longue: { label: 'Longue', minutes: 25, desc: 'Normale + simulation ou chapitre audio' },
};

const STEP_LABELS = { cards: 'Cartes', speak: 'Parler', write: 'Écrire', sim: 'Simulation', story: 'Histoire', close: 'Clôture' };
export const stepLabel = (s) => STEP_LABELS[s.kind];

async function nextFrom(listKey, items) {
  const i = (await kv.get(listKey, 0)) || 0;
  await kv.set(listKey, i + 1);
  return items[i % items.length];
}

export async function getSession() {
  return kv.get(`session:${today()}`, null);
}

export async function startSession(format) {
  const c = content();
  const speakShort = c.speaking.tasks.filter((t) => t.kind !== '432' && t.seconds <= 60);
  const speakAll = c.speaking.tasks;
  const steps = [];
  if (format === 'express') {
    steps.push({ kind: 'cards', n: 5 });
    steps.push({ kind: 'speak', ref: (await nextFrom('rot:speakShort', speakShort)).id });
  } else {
    steps.push({ kind: 'cards', n: 8 });
    steps.push({ kind: 'speak', ref: (await nextFrom('rot:speak', speakAll)).id });
    steps.push({ kind: 'write', ref: (await nextFrom('rot:write', c.writing.tasks)).id, micro: true });
    if (format === 'longue') {
      if (aiReady()) steps.push({ kind: 'sim' });
      else steps.push({ kind: 'story', ref: (await nextFrom('rot:story', c.stories.chapters)).id });
    }
    steps.push({ kind: 'close' });
  }
  const session = { day: today(), format, steps, idx: 0, startedAt: Date.now(), done: false };
  await kv.set(`session:${today()}`, session);
  return session;
}

export function stepRoute(step) {
  switch (step.kind) {
    case 'cards': return `#/cards?n=${step.n}&session=1`;
    case 'speak': return `#/speak/${step.ref}?session=1`;
    case 'write': return `#/write/${step.ref}?session=1`;
    case 'sim': return '#/sim?session=1';
    case 'story': return `#/story/${step.ref}?session=1`;
    case 'close': return '#/close';
    default: return '#/today';
  }
}

// Marque l'étape en cours comme faite et renvoie la route suivante.
export async function completeStep() {
  const s = await getSession();
  if (!s) return '#/today';
  if (s.steps[s.idx]) s.steps[s.idx].done = true;
  s.idx = Math.min(s.idx + 1, s.steps.length);
  if (s.idx >= s.steps.length) s.done = true;
  await kv.set(`session:${s.day}`, s);
  return s.done ? '#/today' : stepRoute(s.steps[s.idx]);
}

export async function resetSession() { await kv.del(`session:${today()}`); }
