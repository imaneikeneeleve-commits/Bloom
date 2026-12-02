// Lecteur d'histoire : audio par synthèse vocale, expressions cliquables, question orale finale.
import { esc, sheet, icons, toast } from '../core/ui.js';
import { content } from '../core/content.js';
import { settings } from '../core/settings.js';
import { kv } from '../core/db.js';
import { speak, stopSpeaking, ttsAvailable } from '../core/audio.js';
import { addCustomCard } from '../engines/srs.js';
import { logActivity } from '../engines/progress.js';
import { completeStep } from '../engines/session.js';

function markExpressions(text, exprs) {
  let html = esc(text);
  exprs.forEach((e, k) => {
    const base = e.en.replace(/^to (be )?/, '');
    const re = new RegExp(`(${base.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')})`, 'i');
    html = html.replace(re, `<mark data-e="${k}">$1</mark>`);
  });
  return html;
}

export async function render(view, [id], query) {
  const c = content();
  const ch = c.stories.chapters.find((x) => x.id === id);
  if (!ch) throw new Error('Chapitre introuvable.');
  const s = settings();
  const inSession = query.session === '1';
  const back = inSession ? '#/today' : '#/stories';
  const t0 = Date.now();
  let playing = false;

  view.innerHTML = `
    <div class="row between"><a class="back" href="${back}">‹ Retour</a><span class="small muted">${esc(c.stories.series)}</span></div>
    <div class="eyebrow mt12" style="color:var(--rose)">Chapitre ${ch.n}</div>
    <div class="title mt4">${esc(ch.title)}</div>
    ${ttsAvailable() ? `<button class="btn secondary small mt16" id="play">${icons.speaker} Écouter le chapitre</button>` : ''}
    <p class="small muted mt8">Conseil : écoutez d'abord sans lire, puis lisez. Touchez les expressions surlignées.</p>
    <div class="reader mt16">${ch.paragraphs.map((p) => `<p>${markExpressions(p, ch.expressions)}</p>`).join('')}</div>
    <div class="card mt24"><div class="eyebrow">À vous, à l'oral</div><p class="mt8">${esc(ch.question)}</p>
      <a class="btn sage mt12" href="#/speak/q-${ch.id}?back=${encodeURIComponent(`#/story/${ch.id}`)}">Répondre à voix haute</a></div>
    <button class="btn mt16" id="done">${inSession ? 'Étape suivante' : 'J\'ai fini ce chapitre'}</button>
  `;

  view.querySelector('.reader').onclick = (e) => {
    const m = e.target.closest('mark'); if (!m) return;
    const ex = ch.expressions[Number(m.dataset.e)];
    const sh = sheet(`<div class="row between"><div class="serif" style="font-size:24px;font-weight:700">${esc(ex.en)}</div>
        <button class="pill rose" id="say">${icons.speaker}</button></div>
      <p class="mt12"><b>${esc(ex.fr)}</b></p>
      <p class="serif muted mt8"><i>« ${esc(ex.ex)} »</i></p>
      <button class="btn ink mt16" id="add">+ Ajouter à mes cartes</button>`);
    sh.el.querySelector('#say').onclick = () => speak(`${ex.en}. ${ex.ex}`, { rate: s.voiceRate, lang: s.voiceLang });
    sh.el.querySelector('#add').onclick = async () => {
      const ok = await addCustomCard({ fr: ex.fr, en: ex.en, ex: ex.ex });
      toast(ok ? 'Ajoutée à vos cartes.' : 'Déjà dans vos cartes.');
      sh.close();
    };
  };

  const play = view.querySelector('#play');
  if (play) play.onclick = async () => {
    if (playing) { playing = false; stopSpeaking(); play.innerHTML = `${icons.speaker} Écouter le chapitre`; return; }
    playing = true; play.textContent = '■ Arrêter la lecture';
    for (const p of ch.paragraphs) {
      if (!playing) break;
      await speak(p, { rate: s.voiceRate, lang: s.voiceLang });
    }
    playing = false; play.innerHTML = `${icons.speaker} Écouter le chapitre`;
  };

  view.querySelector('#done').onclick = async () => {
    stopSpeaking();
    const read = (await kv.get('chaptersRead', [])) || [];
    if (!read.includes(ch.id)) { read.push(ch.id); await kv.set('chaptersRead', read); }
    await logActivity({ type: 'read', skill: 'comprehension', seconds: Math.min(900, (Date.now() - t0) / 1000), xp: 8, ref: ch.id });
    location.hash = inSession ? await completeStep() : '#/stories';
  };
  return () => { playing = false; stopSpeaking(); };
}
