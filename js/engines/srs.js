// Répétition espacée : variante simple de SM-2 avec 4 réponses (Encore, Difficile, Bien, Facile).
// L'état de chaque carte est stocké dans IndexedDB (store "cards"), par identifiant stable :
// corriger le texte d'une carte dans content/cards.json ne remet pas sa progression à zéro.

import { get, put, getAll, kv } from '../core/db.js';
import { content } from '../core/content.js';
import { today } from '../core/ui.js';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

export const RATINGS = [
  { id: 1, label: 'Encore', color: '#C9707F' },
  { id: 2, label: 'Difficile', color: '#B8913F' },
  { id: 3, label: 'Bien', color: '#5E8A68' },
  { id: 4, label: 'Facile', color: '#5B7FA8' },
];

export function newState(id) {
  return { id, reps: 0, lapses: 0, ease: 2.5, interval: 0, due: 0, learned: false, last: 0 };
}

// Renvoie le nouvel état et l'intervalle en millisecondes.
export function schedule(state, rating, now = Date.now()) {
  const s = { ...state, last: now };
  let ms;
  if (s.reps === 0 || s.interval < 1) {
    // Carte nouvelle ou en apprentissage
    if (rating === 1) ms = 1 * MIN;
    else if (rating === 2) ms = 6 * MIN;
    else if (rating === 3) { s.interval = 1; ms = DAY; }
    else { s.interval = 4; ms = 4 * DAY; }
  } else if (rating === 1) {
    s.lapses += 1;
    s.ease = Math.max(1.3, s.ease - 0.2);
    s.interval = 0;
    ms = 10 * MIN;
  } else {
    if (rating === 2) { s.ease = Math.max(1.3, s.ease - 0.15); s.interval = Math.max(1, s.interval * 1.2); }
    if (rating === 3) s.interval = Math.max(s.interval + 1, s.interval * s.ease);
    if (rating === 4) { s.ease += 0.15; s.interval = Math.max(s.interval + 2, s.interval * s.ease * 1.3); }
    s.interval = Math.min(s.interval, 365);
    ms = Math.round(s.interval) * DAY;
  }
  s.reps += 1;
  s.due = now + ms;
  s.learned = s.interval >= 21;
  return { state: s, ms };
}

export function describe(ms) {
  if (ms < 60 * MIN) return `${Math.round(ms / MIN)} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} h`;
  const d = Math.round(ms / DAY);
  return d < 31 ? `${d} j` : `${Math.round(d / 30)} mois`;
}

export function preview(state) {
  return RATINGS.map((r) => describe(schedule(state, r.id).ms));
}

export async function rate(cardId, rating) {
  const prev = (await get('cards', cardId)) || newState(cardId);
  const { state } = schedule(prev, rating);
  await put('cards', state);
  if (!prev.reps) {
    const key = `newCards:${today()}`;
    await kv.set(key, ((await kv.get(key, 0)) || 0) + 1);
  }
  return state;
}

// Construit une file de révision : cartes dues d'abord, puis nouvelles cartes.
export async function buildQueue({ limit = 10, decks = null, newPerDay = 8 } = {}) {
  const c = content();
  const states = await getAll('cards');
  const byId = Object.fromEntries(states.map((s) => [s.id, s]));
  const now = Date.now();
  const allowed = (card) => !decks || decks.includes(card.deck);
  const due = states
    .filter((s) => s.due <= now && c.cardsById[s.id] && allowed(c.cardsById[s.id]))
    .sort((a, b) => a.due - b.due)
    .map((s) => s.id);
  const newToday = (await kv.get(`newCards:${today()}`, 0)) || 0;
  const newBudget = Math.max(0, newPerDay - newToday);
  const fresh = c.cards.cards.filter((card) => !byId[card.id] && allowed(card)).map((card) => card.id);
  // Intercale les paquets pour varier (entretiens, terrain, concepts…)
  const mixed = interleave(fresh, c);
  const queue = [...due, ...mixed.slice(0, newBudget)];
  return queue.slice(0, limit);
}

function interleave(ids, c) {
  const groups = {};
  for (const id of ids) (groups[c.cardsById[id].deck] ||= []).push(id);
  const lists = Object.values(groups);
  const out = [];
  for (let i = 0; lists.some((l) => l.length); i++) {
    const l = lists[i % lists.length];
    if (l.length) out.push(l.shift());
  }
  return out;
}

export async function cardStats() {
  const states = await getAll('cards');
  const now = Date.now();
  return {
    seen: states.length,
    learned: states.filter((s) => s.learned).length,
    due: states.filter((s) => s.due <= now).length,
    total: content().cards.cards.length,
  };
}

// Cartes personnelles (expressions des histoires, erreurs corrigées). Stockées localement.
export async function loadCustomCards() {
  const c = content();
  const list = (await kv.get('customCards', [])) || [];
  if (!c.decksById.perso) {
    const deck = { id: 'perso', title: 'Mes cartes', skill: 'vocabulaire' };
    c.cards.decks.push(deck);
    c.decksById.perso = deck;
  }
  for (const card of list) {
    if (!c.cardsById[card.id]) { c.cards.cards.push(card); c.cardsById[card.id] = card; }
  }
  return list;
}

export async function addCustomCard({ fr, en, ex = '' }) {
  const c = content();
  const list = (await kv.get('customCards', [])) || [];
  if (list.some((x) => x.en.toLowerCase() === en.toLowerCase())) return false;
  const card = { id: `perso-${Date.now().toString(36)}`, deck: 'perso', fr, en, ex };
  list.push(card);
  await kv.set('customCards', list);
  c.cards.cards.push(card);
  c.cardsById[card.id] = card;
  return true;
}
