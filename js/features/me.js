// Onglet Moi : journal, sauvegarde, IA, réglages, rappel, confidentialité.
import { esc, toast, confirmSheet, sheet, today } from '../core/ui.js';
import { getAll, clear, count, kv, storageEstimate, requestPersistence } from '../core/db.js';
import { settings, saveSettings } from '../core/settings.js';
import { createBackup, readBackup, restoreBackup, summarize, shareOrDownload } from '../core/backup.js';
import { APP_VERSION } from '../core/version.js';
import { DB_VERSION } from '../core/db.js';
import { englishVoices, speak } from '../core/audio.js';
import { ai, aiConfigured } from '../ai/client.js';

const row = (href, ico, title, sub, cls = '') => `<a class="item" href="${href}" style="text-decoration:none;color:inherit"><div class="ico ${cls}">${ico}</div><div class="txt"><b>${esc(title)}</b><span>${esc(sub)}</span></div><span class="chev">›</span></a>`;
const back = '<a class="back" href="#/me">‹ Moi</a>';

function ago(ts) {
  if (!ts) return 'jamais';
  const d = Math.floor((Date.now() - ts) / 86400000);
  return d === 0 ? 'aujourd\'hui' : d === 1 ? 'hier' : `il y a ${d} jours`;
}

export async function render(view) {
  const s = settings();
  const lastExport = await kv.get('lastExport', 0);
  const late = !lastExport || Date.now() - lastExport > 7 * 86400000;
  view.innerHTML = `
    <div class="title">Moi</div>
    <div class="card mt16 ${late ? 'accent' : ''}">
      <div class="row between"><span class="eyebrow">Sauvegarde</span><span class="pill ${late ? 'rose' : 'sage'}">${late ? 'à faire' : 'à jour'}</span></div>
      <p class="mt8">Dernier export : <b>${ago(lastExport)}</b></p>
      <p class="small muted mt4">Le stockage du navigateur n'est pas une sauvegarde garantie. Exportez chaque semaine.</p>
      <a class="btn gold mt12" href="#/me/backup">Sauvegarder ou restaurer</a>
    </div>
    <div class="list mt12">
      ${row('#/me/journal', '📔', 'Journal', 'Vos phrases de fin de session')}
      ${row('#/me/ai', '✨', 'Intelligence artificielle', `Niveau ${s.aiLevel}${s.aiLevel === 3 ? (aiConfigured() ? ' · relais configuré' : ' · à configurer') : ''}`, 'gold')}
      ${row('#/me/settings', '🎨', 'Apparence, voix et rythme', `Thème ${({ auto: 'automatique', light: 'clair', dark: 'sombre' })[s.theme]}`, 'sage')}
      ${row('#/me/reminder', '⏰', 'Rappel du soir', `Ajouter un rappel quotidien au Calendrier (${s.reminderTime})`)}
      ${row('#/me/privacy', '🔒', 'Confidentialité et données', 'Ce qui est stocké, supprimer des données', 'sage')}
      ${row('#/install', '📲', 'Installer sur l\'iPhone', 'Guide en 3 étapes')}
    </div>
    <p class="small muted center mt16">Bloom ${APP_VERSION} · données v${DB_VERSION} · aucune donnée envoyée à GitHub</p>`;
}

export async function renderSub(view, [id]) {
  const fn = SUBS[id];
  if (!fn) { location.hash = '#/me'; return undefined; }
  return fn(view);
}

const SUBS = {
  async journal(view) {
    const items = (await getAll('journal')).sort((a, b) => b.at - a.at);
    view.innerHTML = `${back}<div class="title mt8">Journal</div>
      ${items.length ? items.map((j) => `<div class="card mt12"><div class="small muted">${new Date(j.at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</div><p class="serif mt4" style="font-size:17px">${esc(j.text)}</p></div>`).join('') : '<div class="empty mt16">Votre journal se remplit à la fin de chaque session.</div>'}`;
  },

  async backup(view) {
    const lastExport = await kv.get('lastExport', 0);
    view.innerHTML = `${back}<div class="title mt8">Sauvegarde</div>
      <p class="muted mt4">Le fichier est chiffré avec une phrase secrète que vous seule connaissez. Sans elle, personne ne peut le lire, et Bloom ne peut pas la retrouver.</p>
      <div class="card mt16"><div class="eyebrow">Exporter</div>
        <p class="small muted mt4">Dernier export : ${ago(lastExport)}</p>
        <label class="field"><span>Phrase secrète (6 caractères minimum)</span><input type="password" id="pp" autocomplete="new-password"></label>
        <label class="field"><span>Confirmer la phrase secrète</span><input type="password" id="pp2" autocomplete="new-password"></label>
        <label class="check mt8"><input type="checkbox" id="audio" checked> Inclure les enregistrements audio (fichier plus lourd)</label>
        <button class="btn gold mt12" id="exp">Exporter ma progression</button>
        <p class="small muted mt8">Sur iPhone, choisissez « Enregistrer dans Fichiers » (iCloud Drive) ou AirDrop.</p></div>
      <div class="card mt12"><div class="eyebrow">Restaurer ou changer de téléphone</div>
        <p class="small muted mt4">Installez Bloom sur le nouvel iPhone, puis choisissez ici votre fichier .bloom.</p>
        <input type="file" id="file" accept=".bloom,application/json" class="mt12">
        <label class="field"><span>Phrase secrète de ce fichier</span><input type="password" id="rp" autocomplete="current-password"></label>
        <button class="btn secondary mt12" id="imp">Lire la sauvegarde</button>
        <div id="impRes"></div></div>`;
    view.querySelector('#exp').onclick = async () => {
      const pp = view.querySelector('#pp').value; const pp2 = view.querySelector('#pp2').value;
      if (pp !== pp2) { toast('Les deux phrases secrètes ne correspondent pas.'); return; }
      const btn = view.querySelector('#exp'); btn.disabled = true; btn.textContent = 'Chiffrement…';
      try {
        const file = await createBackup(pp, { includeAudio: view.querySelector('#audio').checked });
        const r = await shareOrDownload(file);
        if (r !== 'cancelled') { await kv.set('lastExport', Date.now()); toast(`Sauvegarde prête (${(file.size / 1048576).toFixed(1)} Mo).`); }
      } catch (e) { toast(e.message); }
      btn.disabled = false; btn.textContent = 'Exporter ma progression';
    };
    view.querySelector('#imp').onclick = async () => {
      const f = view.querySelector('#file').files[0];
      const out = view.querySelector('#impRes');
      if (!f) { toast('Choisissez d\'abord un fichier.'); return; }
      try {
        const parsed = await readBackup(f, view.querySelector('#rp').value);
        const sum = summarize(parsed);
        out.innerHTML = `<div class="mt12" style="padding:12px;border-radius:14px;background:var(--bg)"><b>Sauvegarde du ${new Date(sum.date).toLocaleString('fr-FR')}</b>
          <p class="small mt4">${sum.cards} cartes suivies · ${sum.activities} activités · ${sum.recordings} enregistrements · ${sum.writings} textes · ${sum.journal} entrées de journal · ${sum.notes} notes</p>
          <button class="btn mt12" id="doRestore">Remplacer mes données par cette sauvegarde</button></div>`;
        out.querySelector('#doRestore').onclick = async () => {
          if (!await confirmSheet('Restaurer cette sauvegarde ?', 'Les données actuelles de cet iPhone seront remplacées.', 'Restaurer', true)) return;
          await restoreBackup(parsed);
          toast('Restauration terminée.');
          setTimeout(() => { location.hash = '#/today'; location.reload(); }, 600);
        };
      } catch (e) { out.innerHTML = `<p class="small mt12" style="color:var(--rose)">${esc(e.message)}</p>`; }
    };
  },

  async ai(view) {
    const s = settings();
    view.innerHTML = `${back}<div class="title mt8">Intelligence artificielle</div>
      <div class="seg mt16" id="lvl">${[1, 2, 3].map((l) => `<button data-l="${l}" aria-pressed="${l === s.aiLevel}">Niveau ${l}</button>`).join('')}</div>
      <div class="card mt12" id="desc"></div>
      <div class="card mt12" id="cfg" ${s.aiLevel === 3 ? '' : 'hidden'}>
        <div class="eyebrow">Relais sécurisé</div>
        <p class="small muted mt4">L'adresse de votre relais Cloudflare et votre code d'accès personnel (pas une clé d'API : la clé reste dans le relais). Voir le guide « IA niveau 3 ».</p>
        <label class="field"><span>Adresse du relais</span><input type="url" id="url" placeholder="https://bloom-relay.votre-compte.workers.dev" value="${esc(s.relayUrl)}" autocapitalize="off" spellcheck="false"></label>
        <label class="field"><span>Code d'accès</span><input type="password" id="code" value="${esc(s.accessCode)}" autocomplete="off"></label>
        <div class="btns two mt12"><button class="btn small" id="save">Enregistrer</button><button class="btn secondary small" id="test">Tester</button></div>
        <p class="small mt8" id="testRes"></p>
      </div>`;
    const texts = {
      1: '<b>Niveau 1 · autonome</b><p class="small muted mt4">Cartes, histoires, exercices, modèles et grilles d\'auto-correction. Tout fonctionne hors connexion, rien ne quitte l\'iPhone.</p>',
      2: '<b>Niveau 2 · enrichi (recommandé sans IA)</b><p class="small muted mt4">Niveau 1 + voix anglaise de l\'iPhone, enregistrement et réécoute, vérificateur local des erreurs fréquentes. Rien ne quitte l\'iPhone.</p>',
      3: '<b>Niveau 3 · hybride avec IA</b><p class="small muted mt4">Niveau 2 + correction détaillée, transcription, analyse de l\'oral, simulations d\'entretien. Nécessite Internet et votre relais. Les textes et audios ne partent que lorsque vous touchez un bouton d\'analyse. Coût estimé : quelques euros par mois.</p>',
    };
    let level = s.aiLevel;
    const desc = view.querySelector('#desc');
    desc.innerHTML = texts[level];
    view.querySelector('#lvl').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      level = Number(b.dataset.l);
      view.querySelectorAll('#lvl button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      desc.innerHTML = texts[level];
      view.querySelector('#cfg').hidden = level !== 3;
      await saveSettings({ aiLevel: level });
    };
    view.querySelector('#save').onclick = async () => {
      const url = view.querySelector('#url').value.trim();
      if (url && !/^https:\/\//.test(url)) { toast('L\'adresse doit commencer par https://'); return; }
      await saveSettings({ relayUrl: url, accessCode: view.querySelector('#code').value.trim() });
      toast('Réglages enregistrés sur cet iPhone.');
    };
    view.querySelector('#test').onclick = async () => {
      await saveSettings({ relayUrl: view.querySelector('#url').value.trim(), accessCode: view.querySelector('#code').value.trim() });
      const out = view.querySelector('#testRes'); out.textContent = 'Test en cours…';
      try { const r = await ai.ping(); out.textContent = `✓ Relais joignable${r.model ? ` (modèle ${r.model})` : ''}.`; out.style.color = 'var(--sage)'; } catch (e) { out.textContent = `✕ ${e.message}`; out.style.color = 'var(--rose)'; }
    };
  },

  async settings(view) {
    const s = settings();
    const voices = englishVoices();
    view.innerHTML = `${back}<div class="title mt8">Apparence et voix</div>
      <div class="card mt16"><div class="eyebrow">Thème</div>
        <div class="seg mt8" id="theme">${[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, l]) => `<button data-t="${k}" aria-pressed="${k === s.theme}">${l}</button>`).join('')}</div></div>
      <div class="card mt12"><div class="eyebrow">Voix anglaise</div>
        <div class="seg mt8" id="accent">${[['en-GB', 'Britannique'], ['en-US', 'Américaine']].map(([k, l]) => `<button data-a="${k}" aria-pressed="${k === s.voiceLang}">${l}</button>`).join('')}</div>
        <label class="field"><span>Vitesse : <b id="rv">${s.voiceRate}</b></span><input type="range" id="rate" min="0.6" max="1.2" step="0.05" value="${s.voiceRate}" style="width:100%"></label>
        <button class="btn secondary small mt8" id="testV">Écouter un exemple</button>
        <p class="small muted mt8">${voices.length ? `${voices.length} voix anglaises trouvées.` : 'Aucune voix anglaise trouvée.'} Pour une meilleure qualité : Réglages iPhone > Accessibilité > Contenu énoncé > Voix > Anglais, téléchargez une voix « améliorée ».</p></div>
      <div class="card mt12"><div class="eyebrow">Rythme</div>
        <label class="field"><span>Nouvelles cartes par jour : <b id="npv">${s.newPerDay}</b></span><input type="range" id="np" min="3" max="20" step="1" value="${s.newPerDay}" style="width:100%"></label>
        <div class="row between mt12"><span>Conserver les enregistrements audio</span><label class="switch"><input type="checkbox" id="keep" ${s.keepAudio ? 'checked' : ''}><i></i></label></div></div>`;
    view.querySelector('#theme').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; view.querySelectorAll('#theme button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); await saveSettings({ theme: b.dataset.t }); };
    view.querySelector('#accent').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; view.querySelectorAll('#accent button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); await saveSettings({ voiceLang: b.dataset.a }); };
    view.querySelector('#rate').oninput = (e) => { view.querySelector('#rv').textContent = e.target.value; };
    view.querySelector('#rate').onchange = (e) => saveSettings({ voiceRate: Number(e.target.value) });
    view.querySelector('#np').oninput = (e) => { view.querySelector('#npv').textContent = e.target.value; };
    view.querySelector('#np').onchange = (e) => saveSettings({ newPerDay: Number(e.target.value) });
    view.querySelector('#keep').onchange = (e) => saveSettings({ keepAudio: e.target.checked });
    view.querySelector('#testV').onclick = () => speak('Could you walk me through what happened next?', { rate: settings().voiceRate, lang: settings().voiceLang });
  },

  async reminder(view) {
    const s = settings();
    view.innerHTML = `${back}<div class="title mt8">Rappel du soir</div>
      <p class="muted mt4">Une app web sur iPhone ne peut pas programmer seule une notification. Bloom crée donc un rendez-vous quotidien dans votre Calendrier, avec une alerte.</p>
      <div class="card mt16"><label class="field"><span>Heure du rappel</span><input type="time" id="t" value="${esc(s.reminderTime)}"></label>
      <button class="btn mt12" id="mk">Ajouter au Calendrier</button>
      <p class="small muted mt8">Ouvrez le fichier proposé, puis touchez « Ajouter tout ».</p></div>`;
    view.querySelector('#mk').onclick = async () => {
      const time = view.querySelector('#t').value || '21:30';
      await saveSettings({ reminderTime: time });
      const [h, m] = time.split(':');
      const d = today().replace(/-/g, '');
      const appUrl = location.href.split('#')[0];
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bloom//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
        `UID:bloom-reminder-${Date.now()}@bloom`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
        `DTSTART:${d}T${h}${m}00`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:Bloom 🌸 12 minutes d\'anglais',
        `DESCRIPTION:Ouvrez Bloom : ${appUrl}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Bloom', 'TRIGGER:PT0M', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      await shareOrDownload(new File([ics], 'rappel-bloom.ics', { type: 'text/calendar' }));
    };
  },

  async privacy(view) {
    const [rec, wr, jo, no, act, cards] = await Promise.all(['recordings', 'writings', 'journal', 'notes', 'activity', 'cards'].map((n) => count(n)));
    const est = await storageEstimate();
    const persisted = await requestPersistence();
    view.innerHTML = `${back}<div class="title mt8">Confidentialité</div>
      <div class="card mt16"><b>Où sont vos données ?</b>
        <p class="small mt4">Uniquement sur cet iPhone, dans le stockage de l'app (IndexedDB), et dans les sauvegardes chiffrées que vous exportez. GitHub n'héberge que le code et les contenus pédagogiques publics. Rien n'est envoyé ailleurs, sauf les textes ou audios que vous choisissez de faire analyser par l'IA (niveau 3).</p>
        <p class="small muted mt8">Stockage persistant : ${persisted ? 'accordé' : 'non garanti par le navigateur'}${est ? ` · ${(est.usage / 1048576).toFixed(1)} Mo utilisés` : ''}</p></div>
      <div class="list mt12">
        ${[['recordings', `Enregistrements audio (${rec})`], ['writings', `Textes écrits (${wr})`], ['journal', `Journal (${jo})`], ['notes', `Notes de terrain (${no})`]].map(([k, l]) => `<button class="item" data-clear="${k}"><div class="ico">🗑️</div><div class="txt"><b>Supprimer : ${l}</b></div></button>`).join('')}
      </div>
      <button class="btn danger mt16" id="all">Tout effacer de cet iPhone</button>
      <p class="small muted mt8">Progression : ${cards} cartes suivies, ${act} activités.</p>`;
    view.querySelectorAll('[data-clear]').forEach((b) => {
      b.onclick = async () => {
        if (await confirmSheet('Supprimer ces données ?', 'Elles seront effacées de cet iPhone. Les sauvegardes déjà exportées ne sont pas modifiées.', 'Supprimer', true)) {
          await clear(b.dataset.clear); toast('Supprimé.'); SUBS.privacy(view);
        }
      };
    });
    view.querySelector('#all').onclick = async () => {
      if (!await confirmSheet('Tout effacer ?', 'Progression, cartes, enregistrements, textes, journal, notes et réglages seront effacés de cet iPhone. Pensez à exporter une sauvegarde avant.', 'Tout effacer', true)) return;
      const s2 = sheet('<div class="h2">Dernière confirmation</div><p class="muted mt8">Tapez EFFACER pour confirmer.</p><input type="text" id="cf" class="mt12" autocapitalize="characters"><button class="btn danger mt12" id="go">Effacer définitivement</button>');
      s2.el.querySelector('#go').onclick = async () => {
        if (s2.el.querySelector('#cf').value.trim().toUpperCase() !== 'EFFACER') { toast('Tapez EFFACER pour confirmer.'); return; }
        for (const n of ['recordings', 'writings', 'journal', 'notes', 'activity', 'cards', 'kv']) await clear(n);
        s2.close(); toast('Toutes les données ont été effacées.');
        setTimeout(() => { location.hash = '#/today'; location.reload(); }, 600);
      };
    };
  },
};


