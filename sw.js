// Service Worker de Bloom : rend l'app disponible hors connexion et gère les mises à jour.
// À CHAQUE PUBLICATION : augmenter CACHE_VERSION (et APP_VERSION dans js/core/version.js).
// Si vous ajoutez un fichier, ajoutez-le aussi dans ASSETS (le test automatique le vérifie).

const CACHE_VERSION = 'bloom-v1.0.0';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/core/db.js',
  './js/core/backup.js',
  './js/core/version.js',
  './js/core/ui.js',
  './js/core/audio.js',
  './js/core/content.js',
  './js/core/settings.js',
  './js/engines/srs.js',
  './js/engines/progress.js',
  './js/engines/session.js',
  './js/engines/checker.js',
  './js/ai/client.js',
  './js/features/today.js',
  './js/features/terrain.js',
  './js/features/practice.js',
  './js/features/cards.js',
  './js/features/speak.js',
  './js/features/write.js',
  './js/features/story.js',
  './js/features/sim.js',
  './js/features/garden.js',
  './js/features/me.js',
  './content/index.json',
  './content/cards.json',
  './content/speaking.json',
  './content/writing.json',
  './content/terrain.json',
  './content/stories.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' }))))
      // Aucune fenêtre ouverte : la nouvelle version peut s'activer tout de suite.
      // Sinon elle attend que l'utilisatrice touche « Mettre à jour ».
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => { if (!clients.length) return self.skipWaiting(); return undefined; }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bloom-') && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// L'app demande l'activation de la nouvelle version quand Imane touche « Mettre à jour ».
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // le relais IA n'est jamais mis en cache

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true })),
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      });
    }),
  );
});
