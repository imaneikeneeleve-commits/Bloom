// Cartes à répétition espacée.
import { esc, icons } from '../core/ui.js';
import { get } from '../core/db.js';
import { content } from '../core/content.js';
import { settings } from '../core/settings.js';
import { speak, stopSpeaking } from '../core/audio.js';
import { buildQueue, rate, preview, newState, RATINGS } from '../engines/srs.js';
import { logActivity } from '../engines/progress.js';
import { completeStep } from '../engines/session.js';

export async function render(view, _params, query) {
  const c = content();
  const s = settings();
  const n = Number(query.n) || 10;
  const decks = query.deck ? [query.deck] : null;
  const queue = await buildQueue({ limit: n, decks, newPerDay: s.newPerDay });
  const inSession = query.session === '1';
  let i = 0; let revealed = false; let shownAt = Date.now();
  const back = inSession ? '#/today' : '#/practice';

  if (!queue.length) {
    view.innerHTML = `<a class="back" href="${back}">‹ Retour</a>
      <div class="card mt16 center"><div class="h2">Rien à réviser pour l'instant</div>
      <p class="muted mt8">Toutes vos cartes sont à jour. Les nouvelles cartes du jour sont déjà vues.</p>
      <button class="btn mt16" id="next">${inSession ? 'Étape suivante' : 'Retour'}</button></div>`;
    view.querySelector('#next').onclick = async () => { location.hash = inSession ? await completeStep() : back; };
    return;
  }

  async function draw() {
    const id = queue[i];
    const card = c.cardsById[id];
    const deck = c.decksById[card.deck];
    const state = (await get('cards', id)) || newState(id);
    const intervals = preview(state);
    revealed = false; shownAt = Date.now();
    view.innerHTML = `
      <div class="row between"><a class="back" href="${back}">✕</a><b>${i + 1} / ${queue.length}</b><span class="pill">${esc(deck ? deck.title : '')}</span></div>
      <div class="progress mt12"><i style="width:${(i / queue.length) * 100}%"></i></div>
      <div class="card flash mt24" id="flash">
        <div class="row between">${state.reps ? '<span class="pill sage">Révision</span>' : '<span class="pill rose">Nouvelle</span>'}<button class="pill" id="say" aria-label="Écouter">${icons.speaker}</button></div>
        <div style="flex:1;display:flex;flex-direction:column;justify-content:center">
          <div class="small muted">${card.deck === 'fix' ? '' : 'Comment dit-on…'}</div>
          <div class="front">${esc(card.fr)}</div>
          <div id="ans" hidden><div class="sep"></div><div class="back">${esc(card.en)}</div>${card.ex ? `<div class="ex">${esc(card.ex)}</div>` : ''}</div>
        </div>
      </div>
      <div id="actions" class="mt16"><button class="btn ink" id="show">Afficher la réponse</button>
        <p class="small muted center mt8">Dites la réponse à voix haute avant de la regarder.</p></div>
    `;
    const showAnswer = () => {
      if (revealed) return;
      revealed = true;
      view.querySelector('#ans').hidden = false;
      speak(card.en, { rate: s.voiceRate, lang: s.voiceLang });
      view.querySelector('#actions').innerHTML = `<div class="rate">${RATINGS.map((r, k) => `<button style="--c:${r.color}" data-r="${r.id}">${r.label}<small>${intervals[k]}</small></button>`).join('')}</div>`;
      view.querySelector('.rate').onclick = async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const r = Number(b.dataset.r);
        await rate(id, r);
        const skill = (deck && deck.skill) || 'vocabulaire';
        await logActivity({ type: 'cards', skill, seconds: Math.min(60, (Date.now() - shownAt) / 1000), xp: r === 1 ? 1 : 2, ref: id });
        if (r === 1 && !queue.slice(i + 1).includes(id) && queue.length < n + 5) queue.push(id); // revoir en fin de série
        i++;
        if (i >= queue.length) finish(); else draw();
      };
    };
    view.querySelector('#show').onclick = showAnswer;
    view.querySelector('#flash').onclick = (e) => { if (!e.target.closest('#say')) showAnswer(); };
    view.querySelector('#say').onclick = () => speak(revealed ? card.en : card.ex || card.en, { rate: s.voiceRate, lang: s.voiceLang });
  }

  async function finish() {
    stopSpeaking();
    view.innerHTML = `<div class="card center mt24 bloom-pop"><div style="font-size:40px">🌱</div>
      <div class="h2 mt8">${queue.length} cartes révisées</div>
      <p class="muted mt8">Elles reviendront juste avant que vous ne les oubliiez.</p>
      <button class="btn mt16" id="next">${inSession ? 'Étape suivante' : 'Terminer'}</button></div>`;
    view.querySelector('#next').onclick = async () => { location.hash = inSession ? await completeStep() : '#/practice'; };
  }

  await draw();
  return () => stopSpeaking();
}
