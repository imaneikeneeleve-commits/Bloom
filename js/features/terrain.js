// Onglet Terrain : préparer l'accès, les entretiens, les meetings ; Jour J ; débrief privé.
import { esc, icons, uid, today, toast, confirmSheet, wordCount } from '../core/ui.js';
import { content } from '../core/content.js';
import { settings } from '../core/settings.js';
import { getAll, put, del, kv } from '../core/db.js';
import { speak, stopSpeaking } from '../core/audio.js';
import { logActivity } from '../engines/progress.js';
import { aiConfigured, ai, aiReady, PRIVACY_NOTE } from '../ai/client.js';

const link = (href, ico, title, sub, cls = '') => `<a class="item" href="${href}" style="text-decoration:none;color:inherit"><div class="ico ${cls}">${ico}</div><div class="txt"><b>${esc(title)}</b><span>${esc(sub)}</span></div><span class="chev">›</span></a>`;
const backTo = (section) => `back=${encodeURIComponent(`#/terrain/${section}`)}`;

export async function render(view) {
  const t = content().terrain;
  view.innerHTML = `
    <div class="title">Terrain</div>
    <p class="muted mt4">Tout ce qu'il faut pour mener vos entretiens et vos échanges FIRST en anglais. Situations et personnages fictifs : aucun vrai nom ici.</p>
    <div class="list mt16">${t.sections.map((s) => link(`#/terrain/${s.id}`, s.icon, s.title, s.desc, s.id === 'jourj' ? 'gold' : s.id === 'debrief' ? 'sage' : '')).join('')}</div>`;
}

export async function renderSection(view, [id]) {
  const fn = SECTIONS[id];
  if (!fn) { location.hash = '#/terrain'; return undefined; }
  return fn(view);
}

const head = (title, desc) => `<a class="back" href="#/terrain">‹ Terrain</a><div class="title mt8">${esc(title)}</div>${desc ? `<p class="muted mt4">${esc(desc)}</p>` : ''}`;

const SECTIONS = {
  acces(view) {
    const sp = content().speakingById; const wr = content().writingById;
    view.innerHTML = `${head('Accès au terrain', 'Se présenter en quelques secondes, écrire le bon mail, relancer sans gêner.')}
      <div class="eyebrow mt16">À l'oral</div>
      <div class="list mt8">${['sp-pitch30', 'sp-pitch2', 'sh-pitch', 'sp-objection'].map((k) => link(`#/speak/${k}?${backTo('acces')}`, '🎙️', sp[k].title, sp[k].kind === 'shadow' ? 'shadowing' : `${sp[k].seconds} s`)).join('')}</div>
      <div class="eyebrow mt16">À l'écrit</div>
      <div class="list mt8">${['wr-mail-access', 'wr-mail-followup', 'wr-mail-observe'].map((k) => link(`#/write/${k}`, '✉️', wr[k].title, 'mail', 'gold')).join('')}</div>`;
  },

  entretiens(view) {
    const t = content().terrain; const sp = content().speakingById; const s = settings();
    view.innerHTML = `${head('Entretiens', 'Ouvrir, relancer sans orienter, reformuler, aborder les sujets sensibles, conclure.')}
      <div class="list mt16">${['sp-consent', 'sh-relances', 'sp-close'].map((k) => link(`#/speak/${k}?${backTo('entretiens')}`, '🎙️', sp[k].title, sp[k].kind === 'shadow' ? 'shadowing' : `${sp[k].seconds} s`)).join('')}
        ${link('#/cards?deck=interview&n=12', '🃏', 'Cartes : phrases d\'entretien', 'relances, consentement, clôture', 'sage')}</div>
      <div class="eyebrow mt24">Reformuler à voix haute</div>
      <p class="small muted mt4">Écoutez ce que dit l'interlocuteur, reformulez à voix haute, puis comparez.</p>
      <div id="ref" class="mt8"></div>
      <div class="eyebrow mt24">Questions sensibles : version directe → version diplomatique</div>
      <div class="list mt8">${t.sensitive.map((q, k) => `<div class="item" style="display:block"><b>${esc(q.topic)}</b>
        <div class="small muted mt4"><s>${esc(q.blunt)}</s></div>
        <div class="mt4" data-tact="${k}" hidden><span class="serif">${esc(q.tactful)}</span></div>
        <div class="row mt8" style="gap:6px"><button class="pill rose" data-show="${k}">Voir la version diplomatique</button><button class="pill" data-say="${k}">${icons.speaker}</button></div></div>`).join('')}</div>`;
    let r = 0;
    const drawRef = () => {
      const item = t.reformulations[r % t.reformulations.length];
      view.querySelector('#ref').innerHTML = `<div class="card"><div class="small muted">L'interlocuteur :</div><p class="serif mt4" style="font-size:17px">« ${esc(item.said)} »</p>
        <div class="row mt8" style="gap:6px"><button class="pill" id="refSay">${icons.speaker} Écouter</button><button class="pill rose" id="refShow">Ma reformulation est faite</button></div>
        <div id="refModel" hidden class="mt12"><div class="small muted">Une reformulation possible :</div><p class="serif mt4"><b>${esc(item.model)}</b></p>
        <button class="btn secondary small mt8" id="refNext">Suivante</button></div></div>`;
      view.querySelector('#refSay').onclick = () => speak(item.said, { rate: s.voiceRate, lang: s.voiceLang });
      view.querySelector('#refShow').onclick = async () => { view.querySelector('#refModel').hidden = false; speak(item.model, { rate: s.voiceRate, lang: s.voiceLang }); await logActivity({ type: 'speak', skill: 'entretiens', seconds: 20, xp: 3, ref: 'reformulation' }); };
      view.querySelector('#refNext').onclick = () => { r++; drawRef(); };
    };
    drawRef();
    view.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { view.querySelector(`[data-tact="${b.dataset.show}"]`).hidden = false; b.remove(); }; });
    view.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => speak(t.sensitive[Number(b.dataset.say)].tactful, { rate: s.voiceRate, lang: s.voiceLang }); });
    return () => stopSpeaking();
  },

  meetings(view) {
    const t = content().terrain; const sp = content().speakingById; const s = settings();
    view.innerHTML = `${head('Meetings et conférences', 'Jeux de rôle audio : la voix joue l\'autre personne, vous dites vos répliques.')}
      <div class="seg mt16" id="dlPick">${t.dialogues.map((d, k) => `<button data-d="${k}" aria-pressed="${k === 0}">${esc(d.title)}</button>`).join('')}</div>
      <label class="check mt8"><input type="checkbox" id="hideMine"> Masquer mes répliques (mode défi)</label>
      <div id="dl" class="mt8"></div>
      <button class="btn mt12" id="playDl">${icons.speaker} Jouer la scène</button>
      <div class="list mt24">${['sp-smalltalk', 'sp-wg'].map((k) => link(`#/speak/${k}?${backTo('meetings')}`, '🎙️', sp[k].title, `${sp[k].seconds} s`)).join('')}
        ${link('#/cards?deck=meetings&n=12', '🃏', 'Cartes : phrases de meeting', 'prendre la parole, réseauter', 'sage')}</div>`;
    let cur = 0; let playing = false;
    const draw = () => {
      const d = t.dialogues[cur]; const hide = view.querySelector('#hideMine').checked;
      view.querySelector('#dl').innerHTML = d.lines.map((l, k) => `<div class="bubble ${l.who === 'You' ? 'me' : 'them'}" id="ln${k}">${l.who === 'You' && hide ? '<i>(à vous)</i>' : esc(l.en)}</div>`).join('');
    };
    draw();
    view.querySelector('#dlPick').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cur = Number(b.dataset.d); view.querySelectorAll('#dlPick button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); };
    view.querySelector('#hideMine').onchange = draw;
    const btn = view.querySelector('#playDl');
    btn.onclick = async () => {
      if (playing) { playing = false; stopSpeaking(); return; }
      playing = true; btn.textContent = '■ Arrêter';
      const d = t.dialogues[cur];
      const t0 = Date.now();
      for (let k = 0; k < d.lines.length && playing; k++) {
        const el = view.querySelector(`#ln${k}`); el.style.outline = '2px solid var(--gold)';
        if (d.lines[k].who === 'You') {
          // Pause pour laisser Imane dire sa réplique (environ 2,5 s + 0,4 s par mot)
          await new Promise((res) => setTimeout(res, 2500 + d.lines[k].en.split(' ').length * 400));
        } else {
          await speak(d.lines[k].en, { rate: s.voiceRate, lang: s.voiceLang });
        }
        el.style.outline = '';
      }
      if (playing) await logActivity({ type: 'speak', skill: 'oral', seconds: (Date.now() - t0) / 1000 / 2, xp: 4, ref: d.id });
      playing = false; btn.innerHTML = `${icons.speaker} Jouer la scène`;
    };
    return () => { playing = false; stopSpeaking(); };
  },

  simulation(view) {
    const t = content().terrain;
    const ok = aiConfigured();
    view.innerHTML = `${head('Simulation d\'entretien', 'Un personnage fictif joue la personne interrogée. Vous menez l\'entretien, puis vous recevez trois conseils.')}
      ${ok ? '' : `<div class="card mt16"><b>Nécessite l'IA (niveau 3)</b><p class="small muted mt4">Les simulations demandent le relais sécurisé et une connexion. En attendant, entraînez-vous avec les jeux de rôle des meetings et les reformulations.</p><a class="btn secondary small mt12" href="#/me/ai">Configurer l'IA</a></div>`}
      <div class="list mt16">${t.personas.map((p) => `<a class="item" href="#/sim?persona=${p.id}" style="text-decoration:none;color:inherit;${ok ? '' : 'opacity:.5;pointer-events:none'}"><div class="ico">🎭</div><div class="txt"><b>${esc(p.name)}</b><span>${esc(p.role)}</span></div><span class="chev">›</span></a>`).join('')}</div>`;
  },

  async jourj(view) {
    const t = content().terrain; const sp = content().speakingById;
    const done = (await kv.get(`jourj:${today()}`, [])) || [];
    view.innerHTML = `${head('Mode Jour J', '10 minutes avant un entretien : on chauffe la voix, les phrases clés et la prononciation. Fonctionne hors connexion.')}
      <div class="list mt16">${t.jourj.map((st, k) => `<a class="item" data-k="${k}" href="#/speak/${st.ref}?${backTo('jourj')}" style="text-decoration:none;color:inherit">
        <div class="ico ${done.includes(k) ? 'sage' : 'gold'}">${done.includes(k) ? '✓' : k + 1}</div><div class="txt"><b>${esc(st.label)}</b><span>${esc(sp[st.ref].title)} · ${st.minutes} min</span></div><span class="chev">›</span></a>`).join('')}</div>
      <div class="card mt16"><b>Juste avant de commencer</b><p class="small muted mt4">Respirez, parlez un peu plus lentement que d'habitude, et souvenez-vous : « Could you walk me through… » vous sauve dans presque toutes les situations.</p></div>
      <button class="btn secondary mt16" id="resetJ">Remettre à zéro</button>`;
    view.querySelectorAll('[data-k]').forEach((a) => { a.addEventListener('click', async () => { const k = Number(a.dataset.k); if (!done.includes(k)) { done.push(k); await kv.set(`jourj:${today()}`, done); } }); });
    view.querySelector('#resetJ').onclick = async () => { await kv.del(`jourj:${today()}`); SECTIONS.jourj(view); };
  },

  async debrief(view) {
    const notes = (await getAll('notes')).sort((a, b) => b.at - a.at);
    view.innerHTML = `${head('Débrief', 'Vos impressions de terrain, en anglais. Elles restent sur cet iPhone (et dans vos sauvegardes chiffrées).')}
      <div class="card mt16" style="background:var(--gold2)"><b>Confidentialité</b><p class="small mt4">Utilisez des initiales ou des pseudonymes, jamais de vrais noms ni d'informations TLP. Rien n'est envoyé, sauf si vous demandez une correction IA.</p></div>
      <textarea id="note" class="mt12" placeholder="Interview with \"R.\" (pseudonym). What struck me was…" lang="en" autocapitalize="sentences"></textarea>
      <div class="btns ${aiConfigured() ? 'two' : ''} mt8"><button class="btn small" id="saveNote">Enregistrer la note</button>${aiConfigured() ? '<button class="btn gold small" id="fixNote">Corriger l\'anglais (IA)</button>' : ''}</div>
      <div id="fb"></div>
      <div class="eyebrow mt24">Mes notes (${notes.length})</div>
      ${notes.length ? notes.map((n) => `<details class="card mt8"><summary><b>${new Date(n.at).toLocaleDateString('fr-FR')}</b> <span class="small muted">· ${n.words} mots</span></summary><p class="serif mt8" style="white-space:pre-wrap">${esc(n.text)}</p><button class="pill mt8" data-del="${n.id}">Supprimer</button></details>`).join('') : '<div class="empty">Aucune note pour l\'instant.</div>'}`;
    const ta = view.querySelector('#note');
    ta.value = (await kv.get('draft:debrief', '')) || '';
    ta.oninput = () => kv.set('draft:debrief', ta.value);
    view.querySelector('#saveNote').onclick = async () => {
      const text = ta.value.trim(); if (!text) return;
      const words = wordCount(text);
      await put('notes', { id: uid(), at: Date.now(), day: today(), text, words });
      await logActivity({ type: 'write', skill: 'redaction', words, seconds: 120, xp: Math.max(4, Math.round(words / 8)), ref: 'debrief' });
      await kv.del('draft:debrief');
      toast('Note enregistrée sur votre iPhone.');
      SECTIONS.debrief(view);
    };
    const fix = view.querySelector('#fixNote');
    if (fix) fix.onclick = async () => {
      const text = ta.value.trim(); if (!text) return;
      if (!aiReady()) { toast('Pas de connexion : réessayez plus tard.'); return; }
      const ok = await confirmSheet('Envoyer cette note à l\'IA ?', `${PRIVACY_NOTE} Vérifiez qu'elle ne contient aucun nom réel.`, 'Envoyer');
      if (!ok) return;
      const fb = view.querySelector('#fb');
      fb.innerHTML = '<div class="card mt12">Correction en cours…</div>';
      try {
        const r = await ai.correct(text, 'Field note written by a PhD researcher after an interview. Correct the English only; keep the meaning.');
        fb.innerHTML = `<div class="card mt12"><div class="eyebrow" style="color:var(--sage)">Correction IA</div>${(r.corrections || []).map((c) => `<div class="mt8"><s class="muted">${esc(c.original)}</s> → <b>${esc(c.better)}</b></div>`).join('')}${r.rewrite ? `<button class="btn secondary small mt12" id="useRw">Remplacer par la version corrigée</button>` : ''}</div>`;
        const use = fb.querySelector('#useRw'); if (use) use.onclick = () => { ta.value = r.rewrite; ta.dispatchEvent(new Event('input')); toast('Texte remplacé : pensez à enregistrer.'); };
      } catch (e) { fb.innerHTML = `<div class="card mt12 small">${esc(e.message)}</div>`; }
    };
    view.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (await confirmSheet('Supprimer cette note ?', 'Elle sera effacée de cet iPhone.', 'Supprimer', true)) { await del('notes', b.dataset.del); SECTIONS.debrief(view); } }; });
  },
};
