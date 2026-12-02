// Atelier d'écriture : brouillon enregistré à chaque frappe, aide au-dessus du clavier,
// vérificateur local (niveau 2) et correction IA à la demande (niveau 3).
import { esc, uid, today, toast, wordCount, attachKeyboardBar, insertAtCursor } from '../core/ui.js';
import { kv, put } from '../core/db.js';
import { content } from '../core/content.js';
import { check } from '../engines/checker.js';
import { logActivity } from '../engines/progress.js';
import { completeStep } from '../engines/session.js';
import { addCustomCard } from '../engines/srs.js';
import { ai, aiReady, aiConfigured, PRIVACY_NOTE } from '../ai/client.js';

export async function render(view, [id], query) {
  const isFree = id === 'libre';
  const task = isFree
    ? { id: 'libre', kind: 'free', title: 'Écriture libre', prompt: 'Write anything: a field note, an idea for your thesis, an email draft. No real names.', minWords: 0, phrases: [], checklist: [] }
    : content().writingById[id];
  if (!task) throw new Error('Exercice introuvable.');
  const inSession = query.session === '1';
  const micro = inSession;
  const back = inSession ? '#/today' : '#/writing';
  const draftKey = `draft:${task.id}`;
  const draft = (await kv.get(draftKey, '')) || '';
  const startedAt = Date.now();

  view.innerHTML = `
    <div class="row between"><a class="back" href="${back}">‹ Retour</a><span class="small" id="saved" style="color:var(--sage)"></span></div>
    <div class="eyebrow mt8" style="color:var(--rose)">Atelier d'écriture</div>
    <div class="h2 mt4">${esc(task.title)}</div>
    <p class="serif mt8" style="font-size:16.5px">${esc(task.prompt)}</p>
    ${micro ? '<p class="small muted mt4">Session : 3 minutes suffisent. Commencez, vous pourrez terminer plus tard, le brouillon est gardé.</p>' : ''}
    <textarea id="txt" class="mt12" autocapitalize="sentences" spellcheck="true" lang="en" placeholder="Start writing in English…">${esc(draft)}</textarea>
    <div class="row between small muted mt4"><span id="wc"></span><span>${task.minWords ? `objectif ${task.minWords} mots` : ''}</span></div>
    <div class="btns two mt12">
      <button class="btn secondary small" id="checkBtn">Vérifier (local)</button>
      ${aiConfigured() ? '<button class="btn gold small" id="aiBtn">Corriger avec l\'IA</button>' : (task.model ? '<button class="btn secondary small" id="modelBtn">Voir un modèle</button>' : '<span></span>')}
    </div>
    <div id="feedback"></div>
    ${task.checklist && task.checklist.length ? `<div class="card mt12"><div class="eyebrow">Auto-correction</div>${task.checklist.map((c) => `<label class="check"><input type="checkbox"> ${esc(c)}</label>`).join('')}</div>` : ''}
    ${aiConfigured() && task.model ? '<button class="btn secondary small mt12" id="modelBtn">Voir un modèle</button>' : ''}
    <div id="model"></div>
    <button class="btn mt16" id="done">${inSession ? 'Enregistrer et continuer' : 'Enregistrer mon texte'}</button>
    <div class="kbbar" id="kbbar">${(task.phrases || []).map((p, k) => `<button class="pill" data-p="${k}">${esc(p)}</button>`).join('')}<button class="pill rose" id="kbDone" style="margin-left:auto">OK</button></div>
  `;
  const ta = view.querySelector('#txt');
  const wc = view.querySelector('#wc');
  const savedEl = view.querySelector('#saved');
  const bar = view.querySelector('#kbbar');
  let t = null;
  const updateCount = () => { wc.textContent = `${wordCount(ta.value)} mots`; };
  updateCount();
  ta.addEventListener('input', () => {
    updateCount();
    clearTimeout(t);
    t = setTimeout(async () => { await kv.set(draftKey, ta.value); savedEl.textContent = '✓ Brouillon enregistré'; }, 400);
  });
  const detach = attachKeyboardBar(bar);
  ta.addEventListener('focus', () => { if (task.phrases && task.phrases.length) bar.classList.add('show'); setTimeout(() => ta.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); });
  ta.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== ta) bar.classList.remove('show'); }, 150));
  bar.addEventListener('mousedown', (e) => e.preventDefault()); // garde le focus dans le texte
  bar.addEventListener('touchstart', (e) => { if (e.target.closest('[data-p]')) e.preventDefault(); }, { passive: false });
  bar.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (b) insertAtCursor(ta, task.phrases[Number(b.dataset.p)]);
    if (e.target.id === 'kbDone') ta.blur();
  };

  const fb = view.querySelector('#feedback');
  view.querySelector('#checkBtn').onclick = () => {
    const issues = check(ta.value);
    fb.innerHTML = `<div class="card mt12"><div class="eyebrow">Vérificateur local · hors connexion</div>
      ${issues.length ? issues.map((i) => `<div class="mt8"><b>${esc(i.match)}</b> <span class="small muted">: ${esc(i.msg)}</span></div>`).join('') : '<p class="mt8">Aucune des erreurs fréquentes repérée. Le vérificateur local ne voit que des motifs précis ; relisez aussi le sens et le ton.</p>'}</div>`;
  };
  const showModel = () => { view.querySelector('#model').innerHTML = `<div class="card mt12"><div class="eyebrow">Un modèle possible</div><p class="serif mt8" style="white-space:pre-wrap">${esc(task.model)}</p></div>`; };
  view.querySelectorAll('#modelBtn').forEach((b) => { b.onclick = showModel; });

  let aiResult = null;
  const aiBtn = view.querySelector('#aiBtn');
  if (aiBtn) aiBtn.onclick = async () => {
    const text = ta.value.trim();
    if (wordCount(text) < 5) { toast('Écrivez au moins une phrase.'); return; }
    if (!aiReady()) { await kv.set(`pendingAI:${task.id}`, true); fb.innerHTML = '<div class="card mt12 small">Pas de connexion : votre texte est gardé. Revenez ici au retour du réseau pour le faire corriger.</div>'; return; }
    fb.innerHTML = `<div class="card mt12"><p class="small muted">${esc(PRIVACY_NOTE)}</p><p class="mt8">Correction en cours…</p></div>`;
    try {
      aiResult = await ai.correct(text, task.prompt);
      await kv.del(`pendingAI:${task.id}`);
      fb.innerHTML = `<div class="card mt12" style="box-shadow:inset 0 0 0 1.5px var(--sage2)">
        <div class="row between"><span class="eyebrow" style="color:var(--sage)">Correction IA · niveau 3</span><span class="small muted">envoyé à votre demande</span></div>
        ${aiResult.summary ? `<p class="mt8">${esc(aiResult.summary)}</p>` : ''}
        ${(aiResult.corrections || []).map((c, k) => `<div class="mt12"><s class="muted">${esc(c.original)}</s> → <b>${esc(c.better)}</b><div class="small muted">${esc(c.why || '')}</div><button class="pill sage mt4" data-add="${k}">+ Ajouter à mes cartes</button></div>`).join('')}
        ${aiResult.rewrite ? `<details class="mt12"><summary><b>Version reformulée</b></summary><p class="serif mt8" style="white-space:pre-wrap">${esc(aiResult.rewrite)}</p></details>` : ''}
      </div>`;
      fb.querySelectorAll('[data-add]').forEach((b) => { b.onclick = async () => { const c = aiResult.corrections[Number(b.dataset.add)]; await addCustomCard({ fr: `Corrige : « ${c.original} »`, en: c.better, ex: c.why || '' }); b.textContent = '✓ Ajoutée'; b.disabled = true; }; });
    } catch (e) {
      fb.innerHTML = `<div class="card mt12"><b>La correction n'a pas abouti</b><p class="small muted mt4">${esc(e.message)}</p></div>`;
    }
  };
  if (aiBtn && (await kv.get(`pendingAI:${task.id}`, false)) && aiReady()) toast('Ce texte attendait une correction : touchez « Corriger avec l\'IA ».');

  view.querySelector('#done').onclick = async () => {
    const text = ta.value.trim();
    if (!text) { location.hash = inSession ? await completeStep() : back; return; }
    const words = wordCount(text);
    await put('writings', { id: uid(), day: today(), at: Date.now(), taskId: task.id, title: task.title, text, words, feedback: aiResult });
    await logActivity({ type: 'write', skill: 'redaction', words, seconds: Math.min(1800, (Date.now() - startedAt) / 1000), xp: Math.max(5, Math.round(words / 8)), ref: task.id });
    await kv.del(draftKey);
    toast('Texte enregistré sur votre iPhone.');
    location.hash = inSession ? await completeStep() : back;
  };

  return () => { detach(); clearTimeout(t); bar.remove(); };
}

