// Point d'entrée : démarrage, navigation entre écrans, mises à jour.
import { openDB, kv, requestPersistence } from './core/db.js';
import { loadContent } from './core/content.js';
import { loadSettings } from './core/settings.js';
import { icons, toast, $ } from './core/ui.js';
import { loadCustomCards } from './engines/srs.js';

import * as today from './features/today.js';
import * as terrain from './features/terrain.js';
import * as practice from './features/practice.js';
import * as cards from './features/cards.js';
import * as speak from './features/speak.js';
import * as write from './features/write.js';
import * as story from './features/story.js';
import * as sim from './features/sim.js';
import * as garden from './features/garden.js';
import * as me from './features/me.js';

const TABS = [
  { id: 'today', label: "Aujourd'hui", icon: icons.today, href: '#/today' },
  { id: 'terrain', label: 'Terrain', icon: icons.terrain, href: '#/terrain' },
  { id: 'practice', label: 'Pratiquer', icon: icons.practice, href: '#/practice' },
  { id: 'garden', label: 'Jardin', icon: icons.garden, href: '#/garden' },
  { id: 'me', label: 'Moi', icon: icons.me, href: '#/me' },
];

// [motif, module, fonction, onglet, avecBarre]
const ROUTES = [
  [/^today$/, today, 'render', 'today', true],
  [/^close$/, today, 'renderClose', 'today', false],
  [/^install$/, today, 'renderInstall', 'today', true],
  [/^terrain$/, terrain, 'render', 'terrain', true],
  [/^terrain\/([\w-]+)$/, terrain, 'renderSection', 'terrain', true],
  [/^practice$/, practice, 'render', 'practice', true],
  [/^stories$/, practice, 'renderStories', 'practice', true],
  [/^speaking$/, practice, 'renderSpeaking', 'practice', true],
  [/^writing$/, practice, 'renderWriting', 'practice', true],
  [/^recordings$/, practice, 'renderRecordings', 'practice', true],
  [/^cards$/, cards, 'render', 'practice', false],
  [/^speak\/([\w-]+)$/, speak, 'render', 'practice', false],
  [/^write\/([\w-]+)$/, write, 'render', 'practice', false],
  [/^story\/([\w-]+)$/, story, 'render', 'practice', false],
  [/^sim$/, sim, 'render', 'terrain', false],
  [/^garden$/, garden, 'render', 'garden', true],
  [/^me$/, me, 'render', 'me', true],
  [/^me\/([\w-]+)$/, me, 'renderSub', 'me', true],
];

let cleanup = null;

function renderTabbar(active, visible) {
  const bar = $('#tabbar');
  bar.classList.toggle('hidden', !visible);
  bar.innerHTML = TABS.map((t) => `<a class="tab" href="${t.href}" ${t.id === active ? 'aria-current="page"' : ''}>${t.icon}<span>${t.label}</span></a>`).join('');
}

async function route() {
  const raw = location.hash.replace(/^#\/?/, '') || 'today';
  const [path, qs] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  let match = null;
  for (const r of ROUTES) {
    const m = path.match(r[0]);
    if (m) { match = { r, params: m.slice(1) }; break; }
  }
  if (!match) { location.hash = '#/today'; return; }
  const [, mod, fn, tab, withBar] = match.r;
  if (typeof cleanup === 'function') { try { cleanup(); } catch (_) { /* ignore */ } }
  cleanup = null;
  const view = $('#view');
  view.className = `view${withBar ? '' : ' no-tabbar'}`;
  view.innerHTML = '';
  // relance l'animation d'entrée
  void view.offsetWidth;
  view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
  renderTabbar(tab, withBar);
  window.scrollTo(0, 0);
  try {
    cleanup = await mod[fn](view, match.params, query);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><div class="h2">Oups</div><p class="muted mt8">${String(e.message || e)}</p><a class="btn mt16" href="#/today">Revenir à l'accueil</a></div>`;
  }
  // Mémorise le dernier écran (reprise automatique), sauf écrans transitoires.
  if (!/^(close|install)$/.test(path)) kv.set('lastRoute', { hash: location.hash, at: Date.now() }).catch(() => {});
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const onWaiting = (w) => toast('Nouvelle version de Bloom disponible.', {
      label: 'Mettre à jour', run: () => w.postMessage({ type: 'SKIP_WAITING' }),
    });
    if (reg.waiting && navigator.serviceWorker.controller) onWaiting(reg.waiting);
    const watch = (w) => w && w.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) onWaiting(w);
    });
    watch(reg.installing); // mise à jour déjà en cours au démarrage
    reg.addEventListener('updatefound', () => watch(reg.installing));
    // Vérifie les mises à jour à chaque retour au premier plan.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch((e) => console.warn('Service Worker non enregistré', e));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
}

async function start() {
  try { const t = localStorage.getItem('bloom.theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch (_) { /* ignore */ }
  await openDB();
  await Promise.all([loadSettings(), loadContent()]);
  await loadCustomCards();
  requestPersistence().then((ok) => kv.set('persisted', ok)).catch(() => {});
  window.addEventListener('hashchange', route);
  window.addEventListener('online', () => toast('Connexion retrouvée.'));
  window.addEventListener('offline', () => toast('Hors connexion : tout le cœur de Bloom reste disponible.'));
  // Reprise automatique : au lancement sans écran précis, retour au dernier écran utile.
  if (!location.hash || location.hash === '#' || location.hash === '#/') {
    const last = await kv.get('lastRoute', null);
    const fresh = last && last.hash && Date.now() - last.at < 12 * 3600 * 1000;
    location.replace(fresh ? last.hash : '#/today');
  }
  await route();
  registerSW();
}

start().catch((e) => {
  console.error(e);
  document.getElementById('view').innerHTML = `<div class="card"><div class="h2">Bloom n'a pas pu démarrer</div><p class="muted mt8">${String(e.message || e)}</p><p class="small muted mt8">Fermez puis rouvrez l'app. Si le problème continue, vos sauvegardes restent utilisables.</p></div>`;
});
