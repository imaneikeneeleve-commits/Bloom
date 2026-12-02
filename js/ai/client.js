// Connecteur IA (niveau 3). Désactivé par défaut.
// L'app ne contient AUCUNE clé d'API : elle parle à un relais Cloudflare qu'Imane déploie
// elle-même (voir relay/ et docs/guide-ia-niveau3.md). Le relais garde la clé secrète.
// Rien n'est envoyé sans une action explicite d'Imane.

import { settings } from '../core/settings.js';

export function aiConfigured() {
  const s = settings();
  return s.aiLevel === 3 && !!s.relayUrl && !!s.accessCode;
}
export function aiReady() { return aiConfigured() && navigator.onLine; }

async function call(path, body, { timeout = 60000 } = {}) {
  const s = settings();
  if (!aiConfigured()) throw new Error('L\'IA (niveau 3) n\'est pas activée dans Moi > Intelligence artificielle.');
  if (!navigator.onLine) throw new Error('Pas de connexion : réessayez quand le réseau revient.');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const isForm = body instanceof FormData;
    const res = await fetch(s.relayUrl.replace(/\/$/, '') + path, {
      method: 'POST',
      headers: { 'X-Access-Code': s.accessCode, ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
      body: isForm ? body : JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erreur du relais (${res.status}).`);
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Le relais met trop de temps à répondre.');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export const ai = {
  ping: () => call('/v1/ping', {}),
  // { corrections:[{original, better, why}], rewrite, summary }
  correct: (text, task) => call('/v1/correct', { text, task }),
  // { reply }
  chat: (persona, history) => call('/v1/chat', { persona, history }),
  // { points:[{said, better, why}], encouragement }
  debrief: (persona, history) => call('/v1/debrief', { persona, history }),
  // { text }
  transcribe: (blob) => {
    const fd = new FormData();
    const ext = (blob.type || '').includes('webm') ? 'webm' : 'm4a';
    fd.append('file', blob, `audio.${ext}`);
    return call('/v1/transcribe', fd, { timeout: 90000 });
  },
  // { points:[{said, better, why}], fluency }
  speaking: (transcript, task, seconds) => call('/v1/speaking', { transcript, task, seconds }),
};

// Rappel de confidentialité affiché avant chaque envoi.
export const PRIVACY_NOTE = 'Envoyé seulement maintenant, à votre demande. N\'incluez ni vrais noms, ni organisations, ni contenu TLP.';
