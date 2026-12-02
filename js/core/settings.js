// Réglages personnels, gardés en mémoire et dans IndexedDB.
import { kv } from './db.js';

const DEFAULTS = {
  theme: 'auto',          // auto | light | dark
  aiLevel: 2,             // 1 | 2 | 3
  relayUrl: '',           // adresse du relais Cloudflare (niveau 3)
  accessCode: '',         // code d'accès personnel au relais (pas une clé d'API)
  voiceLang: 'en-GB',
  voiceRate: 0.95,
  newPerDay: 8,
  format: 'normale',
  reminderTime: '21:30',
  keepAudio: true,
  onboarded: false,
};

let current = { ...DEFAULTS };

export async function loadSettings() {
  current = { ...DEFAULTS, ...((await kv.get('settings', {})) || {}) };
  applyTheme();
  return current;
}
export const settings = () => current;
export async function saveSettings(patch) {
  current = { ...current, ...patch };
  await kv.set('settings', current);
  try { localStorage.setItem('bloom.theme', current.theme); } catch (_) { /* ignore */ }
  applyTheme();
  return current;
}
export function applyTheme() {
  const t = current.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}
