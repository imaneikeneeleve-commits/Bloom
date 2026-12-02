// Progression : journal d'activité, série de jours, jardin.
// Chaque activité rapporte des points à une compétence ; les plantes grandissent avec ces points
// et ne régressent jamais (elles « attendent » simplement pendant les pauses).

import { put, getAll, kv } from '../core/db.js';
import { today } from '../core/ui.js';

export const SKILLS = [
  { id: 'oral', label: 'Oral', plant: 'Rose', color: '#D98C9A' },
  { id: 'entretiens', label: 'Entretiens', plant: 'Pivoine', color: '#E7A9B5' },
  { id: 'redaction', label: 'Rédaction', plant: 'Iris', color: '#9C86C9' },
  { id: 'vocabulaire', label: 'Vocabulaire du terrain', plant: 'Tournesol', color: '#D7A25C' },
  { id: 'comprehension', label: 'Compréhension', plant: 'Myosotis', color: '#6E9BCB' },
];
export const STAGES = ['Graine', 'Pousse', 'Tige', 'Bouton', 'Fleur', 'Épanouie'];
const THRESHOLDS = [0, 30, 120, 300, 600, 1000];

export function stageOf(xp) {
  let s = 0;
  for (let i = 0; i < THRESHOLDS.length; i++) if (xp >= THRESHOLDS[i]) s = i;
  const next = THRESHOLDS[s + 1];
  const pct = next ? (xp - THRESHOLDS[s]) / (next - THRESHOLDS[s]) : 1;
  return { stage: s, name: STAGES[s], pct, next };
}

// type : cards | speak | write | read | sim | journal ; skill : id de SKILLS
export async function logActivity({ type, skill, seconds = 0, words = 0, xp = 0, ref = null, extra = null }) {
  const entry = { day: today(), at: Date.now(), type, skill, seconds: Math.round(seconds), words, xp, ref, extra };
  await put('activity', entry);
  const xpAll = (await kv.get('xp', {})) || {};
  xpAll[skill] = (xpAll[skill] || 0) + xp;
  await kv.set('xp', xpAll);
  const lastBySkill = (await kv.get('lastPractice', {})) || {};
  lastBySkill[skill] = Date.now();
  await kv.set('lastPractice', lastBySkill);
  return entry;
}

export async function getGarden() {
  const xpAll = (await kv.get('xp', {})) || {};
  const last = (await kv.get('lastPractice', {})) || {};
  return SKILLS.map((s) => {
    const xp = xpAll[s.id] || 0;
    const idleDays = last[s.id] ? (Date.now() - last[s.id]) / 86400000 : null;
    return { ...s, xp, ...stageOf(xp), waiting: idleDays !== null && idleDays > 6 };
  });
}

function dayShift(dayStr, n) {
  const d = new Date(`${dayStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return today(d);
}

export async function getStats() {
  const acts = await getAll('activity');
  const days = new Set(acts.map((a) => a.day));
  // Série : jours consécutifs jusqu'à aujourd'hui (ou hier si rien encore aujourd'hui).
  let streak = 0;
  let d = today();
  if (!days.has(d)) d = dayShift(d, -1);
  while (days.has(d)) { streak++; d = dayShift(d, -1); }
  const sum = (f) => acts.filter(f).reduce((n, a) => n + a.seconds, 0);
  const spoken = sum((a) => a.type === 'speak' || a.type === 'sim');
  const words = acts.filter((a) => a.type === 'write' || a.type === 'journal').reduce((n, a) => n + (a.words || 0), 0);
  const recs = acts.filter((a) => a.type === 'speak').length;
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const day = dayShift(today(), -i);
    last7.push({ day, seconds: acts.filter((a) => a.day === day).reduce((n, a) => n + a.seconds, 0) });
  }
  // Débit oral (mots/min) quand une transcription existe (niveau 3).
  const wpm = acts.filter((a) => a.extra && a.extra.wpm).map((a) => ({ day: a.day, wpm: a.extra.wpm }));
  return { streak, activeDays: days.size, spokenMinutes: Math.round(spoken / 60), wordsWritten: words, recordings: recs, last7, wpm };
}
