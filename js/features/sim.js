// Simulation d'entretien (niveau 3) : l'IA joue un personnage fictif, Imane mène l'entretien.
import { esc, toast } from '../core/ui.js';
import { kv } from '../core/db.js';
import { content } from '../core/content.js';
import { settings } from '../core/settings.js';
import { speak, stopSpeaking, createRecorder, recordingSupported } from '../core/audio.js';
import { ai, aiReady, aiConfigured, PRIVACY_NOTE } from '../ai/client.js';
import { logActivity } from '../engines/progress.js';
import { completeStep } from '../engines/session.js';
import { addCustomCard } from '../engines/srs.js';

export async function render(view, _p, query) {
  const t = content().terrain;
  const s = settings();
  const inSession = query.session === '1';
  const back = inSession ? '#/today' : '#/terrain/simulation';
  if (!aiConfigured()) {
    view.innerHTML = `<a class="back" href="${back}">‹ Retour</a><div class="card mt16"><div class="h2">Simulation indisponible</div>
      <p class="muted mt8">Elle nécessite l'IA (niveau 3). Configurez-la dans Moi, ou passez à l'étape suivante.</p>
      <div class="btns mt16"><a class="btn secondary" href="#/me/ai">Configurer l'IA</a>${inSession ? '<button class="btn" id="skip">Étape suivante</button>' : ''}</div></div>`;
    const sk = view.querySelector('#skip'); if (sk) sk.onclick = async () => { location.hash = await completeStep(); };
    return undefined;
  }
  const saved = await kv.get('sim:current', null);
  const personaId = query.persona || (saved && saved.persona) || t.personas[Math.floor(Math.random() * t.personas.length)].id;
  const persona = t.personas.find((p) => p.id === personaId) || t.personas[0];
  let history = saved && saved.persona === persona.id ? saved.history : [{ role: 'assistant', content: persona.opening }];
  const t0 = Date.now();
  let busy = false; let rec = null;

  const personaPayload = { id: persona.id, name: persona.name, role: persona.role, style: persona.style };
  const persist = () => kv.set('sim:current', { persona: persona.id, history });

  function draw() {
    view.innerHTML = `
      <div class="row between"><a class="back" href="${back}">‹ Retour</a><button class="pill rose" id="end">Terminer et débriefer</button></div>
      <div class="row mt12" style="gap:12px"><div class="ico" style="width:46px;height:46px;border-radius:50%;background:var(--rose2);display:flex;align-items:center;justify-content:center;font-size:22px">🎭</div>
        <div><b>${esc(persona.name)}</b><div class="small muted">${esc(persona.role)}</div></div></div>
      <p class="small muted mt8">${esc(PRIVACY_NOTE)}</p>
      <div id="chat" class="mt12">${history.map((m) => `<div class="bubble ${m.role === 'user' ? 'me' : 'them'}">${esc(m.content)}</div>`).join('')}</div>
      <div id="typing" class="bubble them" hidden>…</div>
      <div class="card mt16" style="padding:12px">
        <textarea id="msg" style="min-height:80px" lang="en" placeholder="Ask your next question…" autocapitalize="sentences"></textarea>
        <div class="btns two mt8">${recordingSupported() ? '<button class="btn secondary small" id="mic">🎙️ Parler</button>' : '<span></span>'}<button class="btn small" id="send">Envoyer</button></div>
      </div>
      <details class="card mt12"><summary class="small"><b>Aide : relances utiles</b></summary>
        <div class="row wrap mt8" style="gap:6px">${['Could you walk me through…', 'What do you mean by…?', 'Can you think of a specific example?', 'How has that changed over time?', 'If I understand correctly, …'].map((p) => `<button class="pill" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div></details>`;
    const chat = view.querySelector('#chat');
    chat.lastElementChild && chat.lastElementChild.scrollIntoView({ block: 'end' });
    view.querySelector('#send').onclick = () => send(view.querySelector('#msg').value.trim());
    view.querySelector('#end').onclick = debrief;
    view.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { const ta = view.querySelector('#msg'); ta.value = b.dataset.p; ta.focus(); }; });
    const mic = view.querySelector('#mic');
    if (mic) mic.onclick = toggleMic;
  }

  async function toggleMic() {
    const mic = view.querySelector('#mic');
    if (!rec) {
      try { rec = await createRecorder(); } catch (_) { toast('Micro indisponible.'); return; }
      stopSpeaking(); rec.start(); mic.textContent = '■ Arrêter'; return;
    }
    const r = await rec.stop(); rec = null;
    mic.textContent = 'Transcription…';
    try {
      const { text } = await ai.transcribe(r.blob);
      view.querySelector('#msg').value = text;
      await logActivity({ type: 'sim', skill: 'entretiens', seconds: r.duration, xp: Math.round(r.duration / 6), ref: persona.id });
    } catch (e) { toast(e.message); }
    mic.textContent = '🎙️ Parler';
  }

  async function send(text) {
    if (!text || busy) return;
    if (!aiReady()) { toast('Pas de connexion.'); return; }
    busy = true;
    history.push({ role: 'user', content: text });
    await persist();
    draw();
    view.querySelector('#typing').hidden = false;
    try {
      const { reply } = await ai.chat(personaPayload, history);
      history.push({ role: 'assistant', content: reply });
      await persist();
      draw();
      speak(reply, { rate: s.voiceRate, lang: s.voiceLang });
    } catch (e) {
      history.pop();
      draw();
      view.querySelector('#msg').value = text;
      toast(e.message);
    }
    busy = false;
  }

  async function debrief() {
    stopSpeaking();
    const minutes = (Date.now() - t0) / 1000;
    if (history.filter((m) => m.role === 'user').length < 2) { toast('Posez au moins deux questions avant de débriefer.'); return; }
    view.innerHTML = '<div class="card mt24 center">Analyse de votre entretien…</div>';
    try {
      const fb = await ai.debrief(personaPayload, history);
      await logActivity({ type: 'sim', skill: 'entretiens', seconds: Math.min(1800, minutes), xp: 20, ref: persona.id });
      await kv.del('sim:current');
      view.innerHTML = `<a class="back" href="${back}">‹ Retour</a><div class="title mt8">Débrief</div>
        ${fb.encouragement ? `<p class="mt8">${esc(fb.encouragement)}</p>` : ''}
        ${(fb.points || []).map((p, k) => `<div class="card mt12"><s class="muted">${esc(p.said)}</s><div class="mt4"><b>${esc(p.better)}</b></div><div class="small muted mt4">${esc(p.why || '')}</div><button class="pill sage mt8" data-add="${k}">+ Ajouter à mes cartes</button></div>`).join('')}
        <button class="btn mt16" id="next">${inSession ? 'Étape suivante' : 'Terminer'}</button>`;
      view.querySelectorAll('[data-add]').forEach((b) => { b.onclick = async () => { const p = fb.points[Number(b.dataset.add)]; await addCustomCard({ fr: `Dis mieux : « ${p.said} »`, en: p.better, ex: p.why || '' }); b.textContent = '✓ Ajoutée'; b.disabled = true; }; });
      view.querySelector('#next').onclick = async () => { location.hash = inSession ? await completeStep() : '#/terrain/simulation'; };
    } catch (e) {
      toast(e.message);
      draw();
    }
  }

  draw();
  if (history.length === 1) speak(persona.opening, { rate: s.voiceRate, lang: s.voiceLang });
  return () => { stopSpeaking(); if (rec) rec.cancel(); };
}
