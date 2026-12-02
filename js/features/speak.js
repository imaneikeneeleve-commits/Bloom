// Studio oral : réponse chronométrée, pitch, 4/3/2 et shadowing. Enregistrements gardés sur l'iPhone.
import { esc, fmtTime, uid, today, toast, icons } from '../core/ui.js';
import { put } from '../core/db.js';
import { content } from '../core/content.js';
import { settings } from '../core/settings.js';
import { speak, stopSpeaking, createRecorder, recordingSupported } from '../core/audio.js';
import { logActivity } from '../engines/progress.js';
import { completeStep } from '../engines/session.js';
import { addCustomCard } from '../engines/srs.js';
import { ai, aiReady, aiConfigured, PRIVACY_NOTE } from '../ai/client.js';

const R = 86; const CIRC = 2 * Math.PI * R;

function ring(elapsed, target) {
  const left = target - elapsed;
  const frac = Math.min(1, elapsed / target);
  const over = left < 0;
  return `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--surf2)" stroke-width="12"/>
    <circle cx="100" cy="100" r="${R}" fill="none" stroke="${over ? 'var(--rose)' : 'var(--gold)'}" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC * (1 - frac)}" transform="rotate(-90 100 100)"/>
    <text x="100" y="104" text-anchor="middle" font-size="40" font-weight="600" fill="var(--ink)">${over ? '+' : ''}${fmtTime(Math.abs(left))}</text>
    <text x="100" y="132" text-anchor="middle" font-size="13" fill="var(--muted)">${over ? 'temps dépassé' : `sur ${fmtTime(target)}`}</text></svg>`;
}

export async function render(view, [id], query) {
  const task = content().speakingById[id];
  if (!task) throw new Error('Exercice introuvable.');
  const inSession = query.session === '1';
  const back = query.back || (inSession ? '#/today' : '#/speaking');
  const s = settings();
  const cleanups = [];
  const done = async (totalSeconds, extra) => {
    const xp = Math.max(5, Math.round(totalSeconds / 6));
    await logActivity({ type: 'speak', skill: task.skill, seconds: totalSeconds, xp, ref: task.id, extra });
    location.hash = inSession ? await completeStep() : back;
  };

  if (task.kind === 'shadow') return renderShadow(view, task, back, done, s);

  const rounds = task.kind === '432' ? task.rounds : [task.seconds];
  let round = 0; let totalSpoken = 0; let lastTake = null;
  const takes = [];

  function header() {
    return `<div class="row between"><a class="back" href="${back}">‹ Retour</a>${task.model ? `<button class="pill" id="model">${icons.speaker} Modèle</button>` : ''}</div>
      <div class="eyebrow mt12" style="color:var(--gold)">Studio oral · ${task.kind === '432' ? 'technique 4/3/2' : task.kind === 'pitch' ? 'pitch' : 'réponse chronométrée'}</div>
      <div class="h2 mt4">${esc(task.title)}</div>
      <p class="serif mt8" style="font-size:17px">${esc(task.prompt)}</p>
      ${task.tips ? `<div class="row wrap mt8" style="gap:6px">${task.tips.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>` : ''}
      ${rounds.length > 1 ? `<div class="row wrap mt12" style="gap:6px">${rounds.map((r, k) => `<span class="pill ${k < round ? 'sage' : k === round ? 'gold' : ''}">${k < round ? '✓ ' : ''}Tour ${k + 1} · ${Math.round(r / 60)} min</span>`).join('')}</div>` : ''}`;
  }

  function bindModel() {
    const m = view.querySelector('#model');
    if (m) m.onclick = () => speak(task.model, { rate: s.voiceRate, lang: s.voiceLang });
  }

  function idle() {
    const target = rounds[round];
    view.innerHTML = `${header()}
      <div class="timer">${ring(0, target)}</div>
      <div class="level" id="lvl">${'<i></i>'.repeat(28)}</div>
      <button class="rec mt12" id="rec" aria-label="Enregistrer"><i></i></button>
      <p class="small muted center mt12">${recordingSupported() ? 'Touchez pour parler. L\'enregistrement reste sur votre iPhone.' : 'Enregistrement indisponible ici : le minuteur fonctionne quand même.'}</p>`;
    bindModel();
    view.querySelector('#rec').onclick = startRec;
  }

  async function startRec() {
    const target = rounds[round];
    const btn = view.querySelector('#rec');
    const bars = [...view.querySelectorAll('#lvl i')];
    let rec = null;
    if (recordingSupported()) {
      try {
        rec = await createRecorder({ onLevel: (v) => { bars.forEach((b, k) => { b.style.height = `${6 + v * 40 * (0.4 + 0.6 * Math.abs(Math.sin(k * 1.7 + Date.now() / 160)))}px`; }); } });
      } catch (e) {
        toast('Micro refusé ou indisponible : autorisez-le dans Réglages > Safari > Micro. Le minuteur continue.');
      }
    }
    stopSpeaking();
    const t0 = Date.now();
    if (rec) rec.start();
    btn.classList.add('on');
    const timerEl = view.querySelector('.timer');
    const iv = setInterval(() => { timerEl.innerHTML = ring((Date.now() - t0) / 1000, target); }, 250);
    cleanups.push(() => { clearInterval(iv); if (rec) rec.cancel(); });
    btn.onclick = async () => {
      clearInterval(iv);
      btn.onclick = null;
      const secs = (Date.now() - t0) / 1000;
      let take = { seconds: secs, blob: null };
      if (rec) { const r = await rec.stop(); take = { seconds: r.duration, blob: r.blob }; rec = null; }
      totalSpoken += take.seconds;
      takes.push(take);
      lastTake = take;
      await saveTake(take);
      review();
    };
  }

  async function saveTake(take) {
    take.id = uid();
    await put('recordings', {
      id: take.id, at: Date.now(), day: today(), taskId: task.id, title: `${task.title}${rounds.length > 1 ? ` · tour ${round + 1}` : ''}`,
      blob: s.keepAudio ? take.blob : null, mime: take.blob ? take.blob.type : null, duration: take.seconds,
    });
  }

  function review() {
    const isLastRound = round >= rounds.length - 1;
    const url = lastTake.blob ? URL.createObjectURL(lastTake.blob) : null;
    if (url) cleanups.push(() => URL.revokeObjectURL(url));
    view.innerHTML = `${header()}
      <div class="card mt16">
        <div class="row between"><b>Tour ${round + 1} : ${fmtTime(lastTake.seconds)}</b><span class="pill ${lastTake.seconds <= rounds[round] + 5 ? 'sage' : 'rose'}">${lastTake.seconds <= rounds[round] + 5 ? 'dans le temps' : 'un peu long'}</span></div>
        ${url ? `<audio controls src="${url}"></audio>` : ''}
        <div class="mt12">
          <label class="check"><input type="checkbox"> J'ai parlé sans longues pauses</label>
          <label class="check"><input type="checkbox"> J'ai utilisé au moins une expression apprise</label>
          <label class="check"><input type="checkbox"> On me comprendrait du premier coup</label>
        </div>
      </div>
      <div id="aiBox"></div>
      <div class="btns mt16">
        ${!isLastRound ? `<button class="btn" id="nextRound">Tour ${round + 2} · ${Math.round(rounds[round + 1] / 60)} min</button>` : ''}
        ${aiConfigured() && lastTake.blob ? `<button class="btn gold" id="analyse">Analyser avec l'IA</button>` : ''}
        <div class="btns two"><button class="btn secondary small" id="retry">Réessayer</button>${task.model ? '<button class="btn secondary small" id="model2">Écouter le modèle</button>' : '<span></span>'}</div>
        ${isLastRound ? `<button class="btn ${aiConfigured() ? 'secondary' : ''}" id="finish">${inSession ? 'Étape suivante' : 'Terminer'}</button>` : ''}
      </div>
      ${task.model ? `<details class="card mt12"><summary class="h3">Lire le modèle</summary><p class="serif mt8">${esc(task.model)}</p></details>` : ''}`;
    bindModel();
    const m2 = view.querySelector('#model2'); if (m2) m2.onclick = () => speak(task.model, { rate: s.voiceRate, lang: s.voiceLang });
    view.querySelector('#retry').onclick = () => { idle(); };
    const nr = view.querySelector('#nextRound'); if (nr) nr.onclick = () => { round++; idle(); };
    const fin = view.querySelector('#finish'); if (fin) fin.onclick = () => done(totalSpoken, lastWpm ? { wpm: lastWpm } : null);
    const an = view.querySelector('#analyse'); if (an) an.onclick = () => analyse(lastTake);
  }

  let lastWpm = null;
  async function analyse(take) {
    const box = view.querySelector('#aiBox');
    if (!aiReady()) { box.innerHTML = '<div class="card mt12 small muted">Pas de connexion : l\'analyse sera possible au retour du réseau. Votre enregistrement est gardé.</div>'; return; }
    box.innerHTML = `<div class="card mt12"><p class="small muted">${esc(PRIVACY_NOTE)}</p><p class="mt8">Transcription en cours…</p></div>`;
    try {
      const { text } = await ai.transcribe(take.blob);
      const words = (text.match(/[A-Za-z'’-]+/g) || []).length;
      lastWpm = Math.round(words / Math.max(0.1, take.seconds / 60));
      box.innerHTML = `<div class="card mt12"><div class="eyebrow">Transcription · ${lastWpm} mots/min</div><p class="serif mt8">${esc(text)}</p><p class="mt8 muted">Analyse en cours…</p></div>`;
      const fb = await ai.speaking(text, task.prompt, take.seconds);
      await put('recordings', { id: take.id, at: Date.now(), day: today(), taskId: task.id, title: task.title, blob: s.keepAudio ? take.blob : null, mime: take.blob.type, duration: take.seconds, transcript: text, feedback: fb });
      box.innerHTML = `<div class="card mt12"><div class="eyebrow">Transcription · ${lastWpm} mots/min</div><p class="serif mt8">${esc(text)}</p></div>
        <div class="card mt12" style="box-shadow:inset 0 0 0 1.5px var(--sage2)"><div class="eyebrow" style="color:var(--sage)">Retour IA</div>
        ${fb.fluency ? `<p class="mt8">${esc(fb.fluency)}</p>` : ''}
        ${(fb.points || []).map((p, k) => `<div class="mt12"><div><s class="muted">${esc(p.said)}</s> → <b>${esc(p.better)}</b></div><div class="small muted">${esc(p.why || '')}</div>
          <button class="pill sage mt4" data-add="${k}">+ Ajouter à mes cartes</button></div>`).join('')}</div>`;
      box.querySelectorAll('[data-add]').forEach((b) => { b.onclick = async () => { const p = fb.points[Number(b.dataset.add)]; await addCustomCard({ fr: `Dis mieux : « ${p.said} »`, en: p.better, ex: p.why || '' }); b.textContent = '✓ Ajoutée'; b.disabled = true; }; });
    } catch (e) {
      box.innerHTML = `<div class="card mt12"><b>L'analyse n'a pas abouti</b><p class="small muted mt4">${esc(e.message)}</p></div>`;
    }
  }

  idle();
  return () => { cleanups.forEach((f) => f()); stopSpeaking(); };
}

function renderShadow(view, task, back, done, s) {
  let spoken = 0;
  const cleanups = [];
  view.innerHTML = `<a class="back" href="${back}">‹ Retour</a>
    <div class="eyebrow mt12" style="color:var(--gold)">Studio oral · shadowing</div>
    <div class="h2 mt4">${esc(task.title)}</div>
    <p class="muted mt8">${esc(task.prompt)} Écoutez, puis répétez en même temps que la voix, ou juste après. Visez le rythme et l'accent, pas la perfection.</p>
    <div class="list mt16">${task.lines.map((l, k) => `<div class="item" style="flex-wrap:wrap">
      <div class="txt"><b class="serif" style="font-size:17px">${esc(l)}</b></div>
      <div class="row" style="gap:6px"><button class="pill" data-play="${k}" aria-label="Écouter">${icons.speaker}</button><button class="pill rose" data-rec="${k}">● Répéter</button></div>
      <div style="width:100%" id="out${k}"></div></div>`).join('')}</div>
    <div class="row mt12"><span class="small muted">Vitesse</span><div class="seg" style="flex:1" id="speed"><button data-r="0.75">Lente</button><button data-r="0.95" aria-pressed="true">Normale</button></div></div>
    <button class="btn mt16" id="finish">Terminer</button>`;
  let rate = 0.95;
  view.querySelector('#speed').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; rate = Number(b.dataset.r); view.querySelectorAll('#speed button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); };
  view.querySelectorAll('[data-play]').forEach((b) => { b.onclick = () => speak(task.lines[Number(b.dataset.play)], { rate, lang: s.voiceLang }); });
  view.querySelectorAll('[data-rec]').forEach((b) => {
    b.onclick = async () => {
      const k = Number(b.dataset.rec);
      if (!recordingSupported()) { speak(task.lines[k], { rate, lang: s.voiceLang }); spoken += 6; b.textContent = '✓ Répété'; return; }
      if (b.dataset.on) return;
      let rec;
      try { rec = await createRecorder(); } catch (_) { toast('Micro indisponible : autorisez-le dans les réglages.'); return; }
      b.dataset.on = '1'; b.textContent = '■ Stop';
      rec.start();
      cleanups.push(() => rec.cancel());
      b.onclick = async () => {
        const r = await rec.stop();
        spoken += r.duration;
        const url = URL.createObjectURL(r.blob);
        cleanups.push(() => URL.revokeObjectURL(url));
        view.querySelector(`#out${k}`).innerHTML = `<audio controls src="${url}"></audio>`;
        b.textContent = '✓ Répété'; b.onclick = null;
      };
    };
  });
  view.querySelector('#finish').onclick = () => done(Math.max(spoken, 20));
  return () => { cleanups.forEach((f) => f()); stopSpeaking(); };
}
