// Onglet Pratiquer : studio oral, atelier d'écriture, cartes, histoires, enregistrements.
import { esc, fmtTime, confirmSheet, toast } from '../core/ui.js';
import { getAll, del, kv } from '../core/db.js';
import { content } from '../core/content.js';
import { cardStats } from '../engines/srs.js';

const item = (href, ico, title, sub, cls = '') => `<a class="item" href="${href}" style="text-decoration:none;color:inherit"><div class="ico ${cls}">${ico}</div><div class="txt"><b>${esc(title)}</b><span>${esc(sub)}</span></div><span class="chev">›</span></a>`;

export async function render(view) {
  const cs = await cardStats();
  const c = content();
  view.innerHTML = `
    <div class="title">Pratiquer</div>
    <p class="muted mt4">Tout est disponible hors connexion, sauf les corrections par IA.</p>
    <div class="list mt16">
      ${item('#/speaking', '🎙️', 'Studio oral', 'Pitch, réponses chronométrées, 4/3/2, shadowing')}
      ${item('#/writing', '✍️', 'Atelier d\'écriture', 'Mails, notes de terrain, paragraphes de thèse', 'gold')}
      ${item('#/cards', '🃏', `Cartes · ${cs.due} à revoir`, `${cs.seen} vues sur ${cs.total}`, 'sage')}
      ${item('#/stories', '📖', 'Histoires audio', `${c.stories.series} · ${c.stories.chapters.length} chapitres`)}
    </div>
    <div class="eyebrow mt24">Cartes par thème</div>
    <div class="row wrap mt8" style="gap:8px">${c.cards.decks.map((d) => `<a class="pill" href="#/cards?deck=${d.id}&n=12">${esc(d.title)}</a>`).join('')}</div>
    <div class="list mt24">
      ${item('#/recordings', '🎧', 'Mes enregistrements et textes', 'Réécouter, relire, supprimer', 'sage')}
    </div>`;
}

export async function renderSpeaking(view) {
  const tasks = content().speaking.tasks;
  const kinds = { pitch: 'Pitch', free: 'Réponse', '432': '4/3/2', shadow: 'Shadowing' };
  view.innerHTML = `<a class="back" href="#/practice">‹ Pratiquer</a><div class="title mt8">Studio oral</div>
    <p class="muted mt4">Parlez d'abord, écoutez le modèle ensuite, puis recommencez : c'est la deuxième prise qui fait progresser.</p>
    <div class="list mt16">${tasks.map((t) => item(`#/speak/${t.id}`, t.kind === 'shadow' ? '🔁' : '🎙️', t.title, `${kinds[t.kind]} · ${t.kind === '432' ? '9 min' : fmtTime(t.seconds)}${t.skill === 'entretiens' ? ' · entretiens' : ''}`, t.skill === 'entretiens' ? 'gold' : '')).join('')}</div>`;
}

export async function renderWriting(view) {
  const tasks = content().writing.tasks;
  const kinds = { mail: 'Mail', note: 'Note', thesis: 'Thèse', reply: 'Relecteur' };
  const drafts = await Promise.all(tasks.map((t) => kv.get(`draft:${t.id}`, '')));
  view.innerHTML = `<a class="back" href="#/practice">‹ Pratiquer</a><div class="title mt8">Atelier d'écriture</div>
    <p class="muted mt4">Les brouillons sont enregistrés à chaque frappe, sur votre iPhone uniquement.</p>
    <div class="list mt16">${item('#/write/libre', '📝', 'Écriture libre', 'Ce que vous voulez, sans consigne', 'sage')}
    ${tasks.map((t, k) => item(`#/write/${t.id}`, '✍️', t.title, `${kinds[t.kind]}${drafts[k] ? ' · brouillon en cours' : ''}`, 'gold')).join('')}</div>`;
}

export async function renderStories(view) {
  const c = content();
  const read = (await kv.get('chaptersRead', [])) || [];
  view.innerHTML = `<a class="back" href="#/practice">‹ Pratiquer</a><div class="title mt8">${esc(c.stories.series)}</div>
    <p class="muted mt4">${esc(c.stories.note)} Chaque chapitre se termine par une question à laquelle on répond à voix haute.</p>
    <div class="list mt16">${c.stories.chapters.map((ch) => item(`#/story/${ch.id}`, read.includes(ch.id) ? '✓' : ch.n, ch.title, `Chapitre ${ch.n}${read.includes(ch.id) ? ' · lu' : ''}`, read.includes(ch.id) ? 'sage' : '')).join('')}</div>`;
}

export async function renderRecordings(view) {
  const recs = (await getAll('recordings')).sort((a, b) => b.at - a.at);
  const texts = (await getAll('writings')).sort((a, b) => b.at - a.at);
  const urls = [];
  view.innerHTML = `<a class="back" href="#/practice">‹ Pratiquer</a><div class="title mt8">Mes traces</div>
    <p class="muted mt4">Réécoutez-vous dans un mois : c'est là qu'on entend ses progrès.</p>
    <div class="eyebrow mt24">Enregistrements (${recs.length})</div>
    ${recs.length ? recs.slice(0, 50).map((r) => {
      let player = '<span class="small muted">audio non conservé</span>';
      if (r.blob) { const u = URL.createObjectURL(r.blob); urls.push(u); player = `<audio controls preload="none" src="${u}"></audio>`; }
      return `<div class="card mt8"><div class="row between"><b>${esc(r.title)}</b><button class="pill" data-delrec="${r.id}">Supprimer</button></div>
        <div class="small muted">${new Date(r.at).toLocaleDateString('fr-FR')} · ${fmtTime(r.duration || 0)}</div>${player}
        ${r.transcript ? `<details class="mt8"><summary class="small">Transcription</summary><p class="serif small mt4">${esc(r.transcript)}</p></details>` : ''}</div>`;
    }).join('') : '<div class="empty">Aucun enregistrement pour l\'instant.</div>'}
    <div class="eyebrow mt24">Textes (${texts.length})</div>
    ${texts.length ? texts.slice(0, 50).map((w) => `<details class="card mt8"><summary><b>${esc(w.title)}</b> <span class="small muted">· ${new Date(w.at).toLocaleDateString('fr-FR')} · ${w.words} mots</span></summary>
      <p class="serif mt8" style="white-space:pre-wrap">${esc(w.text)}</p><button class="pill mt8" data-deltext="${w.id}">Supprimer</button></details>`).join('') : '<div class="empty">Aucun texte enregistré.</div>'}`;
  view.onclick = async (e) => {
    const r = e.target.closest('[data-delrec]');
    const t = e.target.closest('[data-deltext]');
    if (r && await confirmSheet('Supprimer cet enregistrement ?', 'Il sera effacé de cet iPhone.', 'Supprimer', true)) { await del('recordings', r.dataset.delrec); toast('Supprimé.'); renderRecordings(view); }
    if (t && await confirmSheet('Supprimer ce texte ?', 'Il sera effacé de cet iPhone.', 'Supprimer', true)) { await del('writings', t.dataset.deltext); toast('Supprimé.'); renderRecordings(view); }
  };
  return () => { urls.forEach((u) => URL.revokeObjectURL(u)); view.onclick = null; };
}
