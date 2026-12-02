// Sauvegarde complète chiffrée (AES-GCM, clé dérivée de la phrase secrète par PBKDF2).
// Le fichier ne contient rien de lisible sans la phrase secrète, qui n'est stockée nulle part.

import { dumpAll, bulkReplace, DB_VERSION } from './db.js';
import { APP_VERSION } from './version.js';

const ITERATIONS = 250000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

async function blobsToB64(data) {
  for (const r of data.recordings || []) {
    if (r.blob instanceof Blob) {
      r.blob = { mime: r.blob.type, b64: toB64(new Uint8Array(await r.blob.arrayBuffer())) };
    }
  }
  return data;
}
function b64ToBlobs(data) {
  for (const r of data.recordings || []) {
    if (r.blob && r.blob.b64) r.blob = new Blob([fromB64(r.blob.b64)], { type: r.blob.mime || 'audio/mp4' });
  }
  return data;
}

export async function createBackup(passphrase, { includeAudio = true } = {}) {
  if (!passphrase || passphrase.length < 6) throw new Error('La phrase secrète doit faire au moins 6 caractères.');
  const data = await blobsToB64(await dumpAll({ includeAudio }));
  const payload = enc.encode(JSON.stringify({ schema: DB_VERSION, data }));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload));
  const file = {
    app: 'bloom', format: 1, appVersion: APP_VERSION, schema: DB_VERSION,
    createdAt: new Date().toISOString(), includeAudio,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: toB64(salt) },
    cipher: { name: 'AES-GCM', iv: toB64(iv), data: toB64(cipher) },
  };
  const stamp = new Date().toISOString().slice(0, 10);
  return new File([JSON.stringify(file)], `bloom-sauvegarde-${stamp}.bloom`, { type: 'application/json' });
}

export async function readBackup(file, passphrase) {
  let meta;
  try { meta = JSON.parse(await file.text()); } catch (_) { throw new Error('Ce fichier n\'est pas une sauvegarde Bloom.'); }
  if (meta.app !== 'bloom' || !meta.cipher) throw new Error('Ce fichier n\'est pas une sauvegarde Bloom.');
  if (meta.schema > DB_VERSION) throw new Error('Cette sauvegarde vient d\'une version plus récente de Bloom. Mettez l\'app à jour d\'abord.');
  const key = await deriveKey(passphrase, fromB64(meta.kdf.salt));
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(meta.cipher.iv) }, key, fromB64(meta.cipher.data));
  } catch (_) {
    throw new Error('Phrase secrète incorrecte ou fichier abîmé.');
  }
  const { schema, data } = JSON.parse(dec.decode(plain));
  return { meta, schema, data: b64ToBlobs(data) };
}

// Ajuste une sauvegarde d'un ancien schéma au schéma actuel (aucune étape pour l'instant).
const DATA_MIGRATIONS = {
  // 2(data) { ... },
};
export function migrateBackupData(data, fromSchema) {
  for (let v = fromSchema + 1; v <= DB_VERSION; v++) if (DATA_MIGRATIONS[v]) data = DATA_MIGRATIONS[v](data);
  return data;
}

export async function restoreBackup(parsed, { keepCurrentAudioIfMissing = true } = {}) {
  const data = migrateBackupData(parsed.data, parsed.schema);
  if (keepCurrentAudioIfMissing) data.recordings = (data.recordings || []).filter((r) => r.blob);
  await bulkReplace(data);
}

export function summarize(parsed) {
  const d = parsed.data;
  return {
    date: parsed.meta.createdAt,
    cards: (d.cards || []).length,
    activities: (d.activity || []).length,
    recordings: (d.recordings || []).filter((r) => r.blob).length,
    writings: (d.writings || []).length,
    journal: (d.journal || []).length,
    notes: (d.notes || []).length,
  };
}

// Partage via la feuille de partage d'iOS (Fichiers, iCloud Drive, AirDrop) ou téléchargement.
export async function shareOrDownload(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Bloom' });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
