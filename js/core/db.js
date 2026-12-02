// Stockage local IndexedDB : toutes les données d'Imane restent sur l'appareil.
// Pour faire évoluer le schéma : ajouter une étape dans MIGRATIONS et augmenter DB_VERSION.
// Chaque étape s'exécute une seule fois, dans l'ordre, dans la transaction de mise à niveau :
// si une étape échoue, IndexedDB annule tout et l'ancienne base reste intacte.

export const DB_NAME = 'bloom';
export const DB_VERSION = 1;

export const STORES = ['kv', 'cards', 'activity', 'recordings', 'writings', 'journal', 'notes'];

const MIGRATIONS = {
  1(db) {
    db.createObjectStore('kv');
    const cards = db.createObjectStore('cards', { keyPath: 'id' });
    cards.createIndex('due', 'due');
    const act = db.createObjectStore('activity', { keyPath: 'id', autoIncrement: true });
    act.createIndex('day', 'day');
    db.createObjectStore('recordings', { keyPath: 'id' });
    db.createObjectStore('writings', { keyPath: 'id' });
    db.createObjectStore('journal', { keyPath: 'id' });
    db.createObjectStore('notes', { keyPath: 'id' });
  },
  // 2(db, tx) { ... exemple de future étape ... },
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      const tx = req.transaction;
      for (let v = e.oldVersion + 1; v <= DB_VERSION; v++) {
        if (MIGRATIONS[v]) MIGRATIONS[v](db, tx);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); location.reload(); };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Base bloquée : fermez les autres onglets de Bloom.'));
  });
  return dbPromise;
}

function wrap(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name, mode = 'readonly') {
  const db = await openDB();
  return db.transaction(name, mode).objectStore(name);
}

export async function get(name, key) { return wrap((await store(name)).get(key)); }
export async function getAll(name) { return wrap((await store(name)).getAll()); }
export async function put(name, value, key) {
  const s = await store(name, 'readwrite');
  return wrap(key === undefined ? s.put(value) : s.put(value, key));
}
export async function del(name, key) { return wrap((await store(name, 'readwrite')).delete(key)); }
export async function clear(name) { return wrap((await store(name, 'readwrite')).clear()); }
export async function count(name) { return wrap((await store(name)).count()); }

export async function getAllKeys(name) { return wrap((await store(name)).getAllKeys()); }

// Petites aides clé/valeur
export const kv = {
  get: (k, fallback = null) => get('kv', k).then((v) => (v === undefined ? fallback : v)),
  set: (k, v) => put('kv', v, k),
  del: (k) => del('kv', k),
};

// Écrit plusieurs enregistrements dans une seule transaction (restauration de sauvegarde).
export async function bulkReplace(data) {
  const db = await openDB();
  const names = Object.keys(data).filter((n) => STORES.includes(n));
  const tx = db.transaction(names, 'readwrite');
  for (const n of names) {
    const s = tx.objectStore(n);
    s.clear();
    for (const row of data[n]) {
      if (n === 'kv') s.put(row.value, row.key);
      else s.put(row);
    }
  }
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Restauration annulée'));
  });
}

export async function dumpAll({ includeAudio = true } = {}) {
  const out = {};
  for (const n of STORES) {
    if (n === 'kv') {
      const keys = await getAllKeys('kv');
      out.kv = [];
      for (const k of keys) out.kv.push({ key: k, value: await get('kv', k) });
    } else if (n === 'recordings' && !includeAudio) {
      out.recordings = (await getAll('recordings')).map((r) => ({ ...r, blob: null }));
    } else {
      out[n] = await getAll(n);
    }
  }
  return out;
}

// Demande au navigateur de ne pas effacer les données en cas de manque d'espace.
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch (_) { /* non pris en charge */ }
  return false;
}

export async function storageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate();
  } catch (_) { /* ignore */ }
  return null;
}
