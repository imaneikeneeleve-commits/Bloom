// Tests automatisés de Bloom (outil de développement, non publié dans l'app).
// Usage : node tests/run-tests.mjs   (nécessite Node 18+ et Playwright avec Chromium)
// Ils tournent dans Chromium en émulation iPhone : ils ne remplacent pas les tests sur un vrai iPhone
// (voir docs/rapport-de-tests.md).

import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import http from 'http';
import os from 'os';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const SHOTS = process.env.SHOTS_DIR || null;

function record(name, ok, detail = '') { results.push({ name, ok, detail }); console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`); }
async function test(name, fn) { try { const d = await fn(); record(name, true, d || ''); } catch (e) { record(name, false, e.message); } }
function assert(c, msg) { if (!c) throw new Error(msg); }

// ---------- Serveur statique sous un sous-répertoire (comme GitHub Pages) ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
function serve(dir, port, prefix = '/bloom/') {
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (!url.startsWith(prefix)) { res.writeHead(404); res.end(); return; }
    let p = path.join(dir, url.slice(prefix.length));
    if (p.endsWith(path.sep) || url === prefix) p = path.join(p, 'index.html');
    fs.readFile(p, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}

// ---------- Faux relais IA (simule le relais Cloudflare, sans appel réel) ----------
function fakeRelay(port, origin) {
  const srv = http.createServer((req, res) => {
    const h = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type, X-Access-Code', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
    if (req.method === 'OPTIONS') { res.writeHead(204, h); res.end(); return; }
    if (req.headers['x-access-code'] !== 'test-code') { res.writeHead(401, h); res.end(JSON.stringify({ error: 'Code d\'accès incorrect.' })); return; }
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const out = {
        '/v1/ping': { ok: true, model: 'fake' },
        '/v1/correct': { summary: 'Bon début.', corrections: [{ original: 'we have did', better: 'we did', why: 'have + participe passé.' }], rewrite: 'We did a power analysis.' },
        '/v1/chat': { reply: 'Well, it depends on who is asking.' },
        '/v1/debrief': { encouragement: 'Bravo.', points: [{ said: 'Do you trust them?', better: 'How do you usually get to know a new team?', why: 'Question fermée.' }] },
        '/v1/transcribe': { text: 'I am a PhD researcher and I study trust.' },
        '/v1/speaking': { fluency: 'Clair.', points: [] },
      }[req.url];
      res.writeHead(out ? 200 : 404, h);
      res.end(JSON.stringify(out || { error: 'inconnu' }));
    });
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}

// ---------- 1. Tests statiques ----------
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const assets = [...swSrc.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
const PUBLIC_DIRS = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'content', 'assets'];
function listFiles(p) { const st = fs.statSync(p); if (st.isFile()) return [p]; return fs.readdirSync(p).flatMap((f) => listFiles(path.join(p, f))); }
const publicFiles = PUBLIC_DIRS.flatMap((d) => listFiles(path.join(ROOT, d))).map((f) => path.relative(ROOT, f).split(path.sep).join('/'));

await test('Service Worker : chaque fichier listé existe', () => {
  const missing = assets.filter((a) => !fs.existsSync(path.join(ROOT, a)));
  assert(!missing.length, `manquants : ${missing.join(', ')}`);
  return `${assets.length} fichiers`;
});
await test('Service Worker : chaque fichier de l\'app est mis en cache', () => {
  const notCached = publicFiles.filter((f) => f !== 'sw.js' && !assets.includes(f));
  assert(!notCached.length, `non listés : ${notCached.join(', ')}`);
});
await test('Chemins relatifs compatibles avec un sous-répertoire GitHub Pages', () => {
  const bad = [];
  for (const f of publicFiles.filter((x) => /\.(html|js|css|webmanifest)$/.test(x))) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (/(href|src)=["']\/(?!\/)/.test(s) || /fetch\(\s*['"`]\//.test(s) || /register\(\s*['"]\//.test(s)) bad.push(f);
  }
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert(man.start_url === './' && man.scope === './', 'manifest : start_url et scope doivent valoir ./');
  assert(!bad.length, `chemins absolus dans : ${bad.join(', ')}`);
});
await test('Aucune clé secrète dans les fichiers publiés', () => {
  const patterns = [/sk-ant-[A-Za-z0-9_-]{10,}/, /\bsk-[A-Za-z0-9]{20,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /ghp_[A-Za-z0-9]{20,}/, /AIza[0-9A-Za-z_-]{30,}/, /x-api-key['"]?\s*:\s*['"][^'"]{8,}/i];
  const all = [...publicFiles, 'relay/worker.js', 'README.md', ...listFiles(path.join(ROOT, 'docs')).map((f) => path.relative(ROOT, f))];
  const hits = [];
  for (const f of all) {
    if (!/\.(js|mjs|json|html|css|md|webmanifest)$/.test(f)) continue;
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const p of patterns) if (p.test(s)) hits.push(`${f} (${p})`);
  }
  assert(!hits.length, hits.join('; '));
  const w = fs.readFileSync(path.join(ROOT, 'relay/worker.js'), 'utf8');
  assert(/env\.ANTHROPIC_API_KEY/.test(w), 'le relais doit lire la clé depuis env');
  return `${all.length} fichiers analysés`;
});
await test('Aucune donnée personnelle dans les contenus publiés', () => {
  const s = publicFiles.filter((f) => f.startsWith('content/')).map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const flags = [/@[a-z0-9-]+\.[a-z]{2,}/i, /\+33\s?\d/, /\b0[67](\s?\d{2}){4}\b/];
  const hits = flags.filter((r) => r.test(s)).map(String);
  assert(!hits.length, `motifs trouvés : ${hits.join(', ')}`);
});
await test('Contenus pédagogiques cohérents', () => {
  const c = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'content', f), 'utf8'));
  const cards = c('cards.json'); const sp = c('speaking.json'); const wr = c('writing.json'); const te = c('terrain.json'); const st = c('stories.json');
  const ids = [...cards.cards.map((x) => x.id), ...sp.tasks.map((x) => x.id), ...wr.tasks.map((x) => x.id), ...st.chapters.map((x) => x.id)];
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert(!dup.length, `identifiants en double : ${dup}`);
  const decks = new Set(cards.decks.map((d) => d.id));
  assert(cards.cards.every((x) => x.fr && x.en && decks.has(x.deck)), 'carte incomplète ou paquet inconnu');
  const spIds = new Set(sp.tasks.map((t) => t.id));
  assert(te.jourj.every((j) => spIds.has(j.ref)), 'Jour J : exercice inconnu');
  assert(sp.tasks.every((t) => t.title && t.prompt && t.seconds && (t.kind !== 'shadow' || t.lines.length) && (t.kind !== '432' || t.rounds.length === 3)), 'exercice oral incomplet');
  assert(wr.tasks.every((t) => t.title && t.prompt && t.model && t.checklist.length), 'exercice écrit incomplet');
  for (const ch of st.chapters) for (const e of ch.expressions) {
    const base = e.en.replace(/^to (be )?/, '').toLowerCase();
    assert(ch.paragraphs.join(' ').toLowerCase().includes(base.split(' ')[0]), `expression absente du chapitre ${ch.id} : ${e.en}`);
  }
  return `${cards.cards.length} cartes, ${sp.tasks.length} exercices oraux, ${wr.tasks.length} écrits, ${te.personas.length} personnages, ${st.chapters.length} chapitres`;
});

// ---------- 2. Relais (Cloudflare Worker) testé avec un faux réseau ----------
await test('Relais IA : contrôle d\'accès, origine et appel du modèle', async () => {
  const tmp = path.join(os.tmpdir(), `bloom-worker-${Date.now()}.mjs`);
  fs.copyFileSync(path.join(ROOT, 'relay/worker.js'), tmp);
  const { default: worker } = await import(pathToFileURL(tmp).href);
  const env = { ANTHROPIC_API_KEY: 'test-secret-key', ACCESS_CODE: 'abc123', ALLOWED_ORIGIN: 'https://exemple.github.io', MODEL: 'claude-opus-5-5' };
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init });
    const req = JSON.parse(init.body);
    const isSchema = req.output_config && req.output_config.format;
    const text = isSchema ? JSON.stringify({ summary: 'ok', corrections: [], rewrite: 'ok' }) : 'Hello there.';
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text }] }), { status: 200 });
  };
  const mk = (p, { code = 'abc123', origin = env.ALLOWED_ORIGIN, body = {} } = {}) => new Request(`https://relay.test${p}`, { method: 'POST', headers: { Origin: origin, 'X-Access-Code': code, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let r = await worker.fetch(mk('/v1/correct', { code: 'wrong' }), env);
  assert(r.status === 401, `mauvais code : ${r.status}`);
  r = await worker.fetch(mk('/v1/correct', { origin: 'https://pirate.example' }), env);
  assert(r.status === 403, `mauvaise origine : ${r.status}`);
  r = await worker.fetch(mk('/v1/correct', { body: { text: 'We have did it.', task: 'test' } }), env);
  const data = await r.json();
  assert(r.status === 200 && data.rewrite === 'ok', `correction : ${r.status} ${JSON.stringify(data)}`);
  assert(!JSON.stringify(data).includes('test-secret-key'), 'la clé ne doit jamais revenir au client');
  const last = sent.at(-1);
  assert(last.init.headers['x-api-key'] === 'test-secret-key', 'clé transmise uniquement à l\'API');
  const reqBody = JSON.parse(last.init.body);
  assert(reqBody.model === 'claude-opus-5-5' && !('temperature' in reqBody), 'requête modèle');
  r = await worker.fetch(mk('/v1/chat', { body: { persona: { name: 'Anna', role: 'x', style: 'y' }, history: [{ role: 'assistant', content: 'Hi.' }, { role: 'user', content: 'Could you walk me through…' }] } }), env);
  const chat = await r.json();
  assert(r.status === 200 && chat.reply === 'Hello there.', 'simulation');
  assert(JSON.parse(sent.at(-1).init.body).messages[0].role === 'user', 'la conversation commence par un message utilisateur');
  r = await worker.fetch(new Request('https://relay.test/v1/ping', { method: 'OPTIONS', headers: { Origin: env.ALLOWED_ORIGIN } }), env);
  assert(r.status === 204 && r.headers.get('Access-Control-Allow-Origin') === env.ALLOWED_ORIGIN, 'CORS');
  fs.unlinkSync(tmp);
});

// ---------- 3. Tests dans le navigateur (Chromium, émulation iPhone 13) ----------
const PORT = 8771; const RELAY = 8772;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-site-'));
fs.cpSync(ROOT, work, { recursive: true, filter: (s) => !/node_modules|\.git/.test(s) });
const server = await serve(work, PORT);
const relay = await fakeRelay(RELAY, `http://localhost:${PORT}`);
const BASE = `http://localhost:${PORT}/bloom/`;
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ ...devices['iPhone 13'], permissions: ['microphone'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const go = async (h) => { await page.goto(`${BASE}#/${h}`); await page.waitForTimeout(350); };
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

await test('Chargement sous /bloom/ et installation du Service Worker', async () => {
  await page.goto(BASE);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null || window.__swWait, null, { timeout: 8000 }).catch(() => {});
  await page.reload(); await page.waitForTimeout(800);
  const ok = await page.evaluate(() => !!navigator.serviceWorker.controller);
  assert(ok, 'Service Worker non actif');
  await shot('01-aujourdhui');
});

await test('Tous les écrans s\'affichent sans erreur', async () => {
  const routes = ['today', 'terrain', 'terrain/acces', 'terrain/entretiens', 'terrain/meetings', 'terrain/simulation', 'terrain/jourj', 'terrain/debrief', 'practice', 'speaking', 'writing', 'stories', 'recordings', 'cards', 'speak/sp-pitch30', 'speak/sh-relances', 'speak/sp-432', 'write/wr-mail-access', 'write/libre', 'story/st01', 'sim', 'garden', 'me', 'me/backup', 'me/ai', 'me/settings', 'me/reminder', 'me/privacy', 'me/journal', 'install'];
  const bad = [];
  for (const r of routes) { await go(r); const t = await page.locator('#view').innerText(); if (/Oups/.test(t) || t.trim().length < 20) bad.push(r); }
  assert(!bad.length && !errors.length, `écrans en erreur : ${bad.join(', ')} ${errors.join(' | ')}`);
  return `${routes.length} écrans`;
});

await test('Session Express complète : cartes puis oral enregistré, progression enregistrée', async () => {
  await go('today');
  await page.click('[data-f="express"]');
  await page.click('#go');
  await page.waitForTimeout(400);
  assert(page.url().includes('#/cards'), `étape 1 attendue : cartes (${page.url()})`);
  for (let i = 0; i < 5; i++) { await page.click('#show'); await page.click('.rate button[data-r="3"]'); await page.waitForTimeout(120); }
  await shot('03-cartes-fin');
  await page.click('#next'); await page.waitForTimeout(400);
  assert(page.url().includes('#/speak/'), `étape 2 attendue : oral (${page.url()})`);
  await page.click('#rec'); await page.waitForTimeout(2200);
  await shot('04-studio-oral');
  await page.click('#rec'); await page.waitForTimeout(700);
  assert(await page.locator('audio').count() === 1, 'lecteur audio absent après enregistrement');
  await page.click('#finish'); await page.waitForTimeout(500);
  const data = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('bloom'); q.onsuccess = () => r(q.result); });
    const cnt = (s) => new Promise((r) => { const q = db.transaction(s).objectStore(s).count(); q.onsuccess = () => r(q.result); });
    return { cards: await cnt('cards'), activity: await cnt('activity'), recordings: await cnt('recordings') };
  });
  assert(data.cards === 5 && data.recordings === 1 && data.activity >= 6, JSON.stringify(data));
  await go('today');
  assert(/C'est fait pour aujourd'hui/.test(await page.locator('#view').innerText()), 'session non marquée comme terminée');
  return JSON.stringify(data);
});

await test('Reprise automatique après fermeture (dernier écran)', async () => {
  await go('terrain/entretiens');
  const p2 = await ctx.newPage(); await p2.goto(BASE); await p2.waitForTimeout(900);
  const url = p2.url(); await p2.close();
  assert(url.includes('#/terrain/entretiens'), `rouvert sur ${url}`);
});

await test('Écriture : brouillon conservé après rechargement, vérificateur local', async () => {
  await go('write/wr-mail-access');
  await page.fill('#txt', 'Dear Ms Novak, we have did a study since three years and I am agree.');
  await page.waitForTimeout(700);
  await page.reload(); await page.waitForTimeout(700);
  const v = await page.inputValue('#txt');
  assert(v.includes('we have did'), 'brouillon perdu');
  await page.click('#checkBtn');
  const fb = await page.locator('#feedback').innerText();
  assert(/have done/.test(fb) && /for three years/.test(fb) && /I agree/.test(fb), `vérificateur : ${fb}`);
  await shot('05-ecriture');
  await page.click('#done'); await page.waitForTimeout(400);
});

await test('Sauvegarde chiffrée : export, mauvaise phrase refusée, restauration complète', async () => {
  const r = await page.evaluate(async () => {
    const b = await import('./js/core/backup.js');
    const db = await import('./js/core/db.js');
    const before = { cards: await db.count('cards'), writings: await db.count('writings'), recordings: await db.count('recordings') };
    const file = await b.createBackup('ma phrase secrète', { includeAudio: true });
    const raw = await file.text();
    let wrong = false;
    try { await b.readBackup(file, 'mauvaise'); } catch (_) { wrong = true; }
    for (const n of ['cards', 'writings', 'recordings', 'activity', 'kv']) await db.clear(n);
    const parsed = await b.readBackup(file, 'ma phrase secrète');
    await b.restoreBackup(parsed);
    const after = { cards: await db.count('cards'), writings: await db.count('writings'), recordings: await db.count('recordings') };
    const rec = (await db.getAll('recordings'))[0];
    return { before, after, wrong, readable: /we have did/.test(raw), blobOk: rec && rec.blob instanceof Blob && rec.blob.size > 0 };
  });
  assert(r.wrong, 'une mauvaise phrase secrète doit être refusée');
  assert(!r.readable, 'le fichier ne doit pas être lisible en clair');
  assert(JSON.stringify(r.before) === JSON.stringify(r.after), `avant ${JSON.stringify(r.before)} / après ${JSON.stringify(r.after)}`);
  assert(r.blobOk, 'audio non restauré');
  return JSON.stringify(r.after);
});

await test('Hors connexion : l\'app et ses contenus restent disponibles', async () => {
  await ctx.setOffline(true);
  await page.goto(BASE + '#/cards?deck=terrain&n=3'); await page.waitForTimeout(900);
  const t1 = await page.locator('#view').innerText();
  await go('story/st02');
  const t2 = await page.locator('#view').innerText();
  await go('terrain/jourj');
  const t3 = await page.locator('#view').innerText();
  await ctx.setOffline(false);
  assert(/Afficher la réponse|Rien à réviser/.test(t1) && /Amber/.test(t2) && /Jour J/.test(t3), 'écran manquant hors connexion');
});

await test('Mise à jour publiée : proposition de mise à jour et données conservées', async () => {
  const before = await page.evaluate(async () => (await import('./js/core/db.js')).count('cards'));
  const swPath = path.join(work, 'sw.js');
  fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/bloom-v[\d.]+/, 'bloom-v9.9.9-test'));
  await page.goto(BASE + '#/today'); await page.waitForTimeout(500);
  await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update(); });
  await page.waitForSelector('#toast:not([hidden]) button', { timeout: 8000 });
  await Promise.all([page.waitForEvent('load', { timeout: 8000 }).catch(() => {}), page.click('#toast button')]);
  await page.waitForTimeout(1200);
  const keys = await page.evaluate(() => caches.keys());
  const after = await page.evaluate(async () => (await import('./js/core/db.js')).count('cards'));
  assert(keys.includes('bloom-v9.9.9-test') && !keys.some((k) => k !== 'bloom-v9.9.9-test' && k.startsWith('bloom-')), `caches : ${keys}`);
  assert(before === after && after > 0, `données : ${before} → ${after}`);
  return `caches ${keys.join(', ')}`;
});

await test('IA niveau 3 avec un faux relais : test, correction, simulation, aucune requête sans action', async () => {
  const relayCalls = [];
  page.on('request', (r) => { if (r.url().includes(`:${RELAY}`) && r.method() === 'POST') relayCalls.push(r.url()); });
  await go('me/ai');
  await page.click('[data-l="3"]');
  await page.fill('#url', `http://localhost:${RELAY}`);
  await page.fill('#code', 'test-code');
  await page.click('#test'); await page.waitForTimeout(500);
  assert(/Relais joignable/.test(await page.locator('#testRes').innerText()), 'ping');
  const n0 = relayCalls.length;
  await go('write/wr-reviewer'); await page.waitForTimeout(300);
  assert(relayCalls.length === n0, 'requête envoyée sans action');
  await page.fill('#txt', 'We thank the reviewer. We have did a new analysis.');
  await page.click('#aiBtn'); await page.waitForTimeout(600);
  assert(/we did/.test(await page.locator('#feedback').innerText()), 'correction');
  await shot('06-correction-ia');
  await go('sim?persona=national'); await page.waitForTimeout(300);
  await page.fill('#msg', 'Could you walk me through how you share information with new teams?');
  await page.click('#send'); await page.waitForTimeout(600);
  assert(/depends on who is asking/.test(await page.locator('#chat').innerText()), 'réponse du personnage');
  await shot('07-simulation');
  await page.evaluate(async () => { const s = await import('./js/core/settings.js'); await s.saveSettings({ aiLevel: 2, relayUrl: '', accessCode: '' }); });
  return `${relayCalls.length} requêtes, toutes déclenchées par une action`;
});

await test('Mode sombre et zones de sécurité', async () => {
  await page.evaluate(async () => { const s = await import('./js/core/settings.js'); await s.saveSettings({ theme: 'dark' }); });
  await go('garden');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await shot('08-jardin-sombre');
  await go('terrain'); await shot('02-terrain-sombre');
  await page.evaluate(async () => { const s = await import('./js/core/settings.js'); await s.saveSettings({ theme: 'auto' }); });
  const css = fs.readFileSync(path.join(ROOT, 'css/app.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(bg === 'rgb(18, 21, 38)', `fond sombre attendu, obtenu ${bg}`);
  assert(/safe-area-inset-bottom/.test(css) && /viewport-fit=cover/.test(html), 'zones de sécurité');
});

await test('Aucune erreur JavaScript pendant toute la série', async () => { assert(!errors.length, errors.join(' | ')); });

await browser.close(); server.close(); relay.close();
fs.rmSync(work, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} tests réussis.`);
fs.writeFileSync(path.join(ROOT, 'tests', 'last-results.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 2));
process.exit(failed.length ? 1 : 0);
