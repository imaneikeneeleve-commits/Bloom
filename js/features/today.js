// Écran « Aujourd'hui » : la session du jour, la reprise, la clôture et le guide d'installation.
import { esc, frDate, today, toast, uid, wordCount } from '../core/ui.js';
import { kv, put } from '../core/db.js';
import { settings, saveSettings } from '../core/settings.js';
import { FORMATS, getSession, startSession, stepRoute, stepLabel, completeStep, resetSession } from '../engines/session.js';
import { getGarden, getStats, logActivity } from '../engines/progress.js';
import { gardenSVG } from './garden.js';

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Still up, Imane?';
  if (h < 12) return 'Good morning, Imane';
  if (h < 18) return 'Good afternoon, Imane';
  return 'Good evening, Imane';
}

export async function render(view) {
  const s = settings();
  const [session, stats, plants, hideInstall] = await Promise.all([getSession(), getStats(), getGarden(), kv.get('hideInstall', false)]);
  const showInstall = !isStandalone() && !hideInstall;

  let sessionCard;
  if (!session) {
    sessionCard = `
      <div class="card accent">
        <div class="row between"><span class="eyebrow">Session du jour</span><span class="pill gold">un seul bouton</span></div>
        <div class="h2 mt8">Combien de temps avez-vous ?</div>
        <div class="seg mt12" id="fmt">${Object.entries(FORMATS).map(([k, f]) => `<button type="button" data-f="${k}" aria-pressed="${k === s.format}">${f.label}<small>${f.minutes} min</small></button>`).join('')}</div>
        <p class="small muted mt8" id="fmtDesc">${FORMATS[s.format].desc}</p>
        <button class="btn mt16" id="go">Commencer</button>
      </div>`;
  } else if (session.done) {
    sessionCard = `
      <div class="card accent">
        <span class="eyebrow">Session du jour</span>
        <div class="h2 mt8 bloom-pop">C'est fait pour aujourd'hui 🌸</div>
        <p class="muted mt4">Envie de plus ? Le Terrain et le studio oral restent ouverts.</p>
        <div class="btns two mt16"><a class="btn secondary small" href="#/terrain">Terrain</a><button class="btn secondary small" id="again">Nouvelle session</button></div>
      </div>`;
  } else {
    const cur = session.steps[session.idx];
    const total = FORMATS[session.format].minutes;
    sessionCard = `
      <div class="card accent">
        <div class="row between"><span class="eyebrow">Session ${FORMATS[session.format].label.toLowerCase()}</span><span class="pill gold">${total} min</span></div>
        <div class="steps mt16">${session.steps.map((st, i) => `<div class="${st.done ? 'done' : i === session.idx ? 'cur' : ''}"><div class="bar"></div><span>${stepLabel(st)}</span></div>`).join('')}</div>
        <div class="mt16" style="padding:12px 14px;border-radius:14px;background:var(--bg)"><div class="small muted">Étape en cours</div><b>${esc(stepLabel(cur))}</b></div>
        <a class="btn mt12" href="${stepRoute(cur)}">${session.idx ? 'Reprendre là où je m\'étais arrêtée' : 'C\'est parti'}</a>
        <button class="btn secondary small mt8" id="reset">Changer de format</button>
      </div>`;
  }

  view.innerHTML = `
    <div class="muted small">${frDate()}</div>
    <div class="title mt4">${greeting()}</div>
    ${showInstall ? `<a class="card mt16 row" href="#/install" style="text-decoration:none;color:inherit;gap:14px">
      <span style="font-size:26px">📲</span><span style="flex:1"><b>Installer Bloom sur l'iPhone</b><br><span class="small muted">Pour le hors connexion et garder votre progression.</span></span><span class="muted">›</span></a>` : ''}
    <div class="mt16">${sessionCard}</div>
    <div class="grid3 mt12">
      <div class="stat"><b style="color:var(--gold)">${stats.streak}</b><span>jours d'affilée</span></div>
      <div class="stat"><b style="color:var(--rose)">${stats.spokenMinutes}</b><span>min parlées</span></div>
      <div class="stat"><b style="color:var(--sage)">${stats.wordsWritten}</b><span>mots écrits</span></div>
    </div>
    <a class="card mt12 row" href="#/garden" style="padding:0;overflow:hidden;text-decoration:none;color:inherit;align-items:stretch">
      <div class="garden" style="width:150px;flex:none;border-radius:0;box-shadow:none">${gardenSVG(plants.slice(0, 3), { height: 160 })}</div>
      <div style="padding:16px"><span class="eyebrow">Mon jardin</span><div class="h3 mt4">${esc(bestPlantLine(plants))}</div><div class="small muted mt4">Voir la progression ›</div></div>
    </a>
    <a class="card mt12 row" href="#/terrain/jourj" style="text-decoration:none;color:inherit;gap:14px">
      <span style="font-size:24px">⏱️</span><span style="flex:1"><b>Un entretien aujourd'hui ?</b><br><span class="small muted">Mode Jour J : 10 minutes d'échauffement.</span></span><span class="muted">›</span></a>
  `;

  const seg = view.querySelector('#fmt');
  if (seg) {
    let chosen = s.format;
    seg.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      chosen = b.dataset.f;
      seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      view.querySelector('#fmtDesc').textContent = FORMATS[chosen].desc;
    };
    view.querySelector('#go').onclick = async () => {
      await saveSettings({ format: chosen });
      const ses = await startSession(chosen);
      location.hash = stepRoute(ses.steps[0]);
    };
  }
  const reset = view.querySelector('#reset');
  if (reset) reset.onclick = async () => { await resetSession(); render(view); };
  const again = view.querySelector('#again');
  if (again) again.onclick = async () => { await resetSession(); render(view); };
}

function bestPlantLine(plants) {
  const best = [...plants].sort((a, b) => b.xp - a.xp)[0];
  if (!best || best.xp === 0) return 'Votre jardin attend ses premières graines';
  return `${best.plant} « ${best.label} » : ${best.name.toLowerCase()}`;
}

// Clôture : une phrase de journal, puis le jardin s'anime.
export async function renderClose(view) {
  view.innerHTML = `
    <div class="eyebrow">Clôture</div>
    <div class="title mt4">One sentence about today</div>
    <p class="muted mt8">Une phrase en anglais : ce que vous avez appris, ressenti ou envie de dire demain.</p>
    <textarea id="j" class="mt16" style="min-height:110px" placeholder="Today I realised that…" autocapitalize="sentences"></textarea>
    <button class="btn mt12" id="save">Terminer la session</button>
    <button class="btn secondary small mt8" id="skip">Passer</button>
  `;
  const finish = async (text) => {
    if (text) {
      await put('journal', { id: uid(), day: today(), at: Date.now(), text });
      await logActivity({ type: 'journal', skill: 'redaction', words: wordCount(text), xp: 5, seconds: 60 });
    }
    await completeStep();
    const plants = await getGarden();
    view.innerHTML = `<div class="center" style="padding-top:30px">
      <div class="garden bloom-pop">${gardenSVG(plants)}</div>
      <div class="title mt24">Well done, Imane.</div>
      <p class="muted mt8">Votre jardin a poussé. À demain !</p>
      <a class="btn mt24" href="#/today">Revenir à l'accueil</a></div>`;
  };
  view.querySelector('#save').onclick = () => finish(view.querySelector('#j').value.trim());
  view.querySelector('#skip').onclick = () => finish('');
}

export async function renderInstall(view) {
  const ios = isIOS();
  view.innerHTML = `
    <a class="back" href="#/today">‹ Aujourd'hui</a>
    <div class="center mt16">
      <img src="./assets/icons/icon-192.png" alt="" width="96" height="96" style="border-radius:22px;box-shadow:var(--shadow)">
      <div class="title mt16">Installer Bloom</div>
      <p class="muted mt8">Installez l'app sur l'écran d'accueil pour l'utiliser hors connexion et garder votre progression.</p>
    </div>
    <div class="list mt24">
      ${(ios ? [
        ['1', 'Touchez le bouton Partager', 'le carré avec une flèche, dans Safari'],
        ['2', 'Choisissez « Sur l\'écran d\'accueil »', 'faites défiler le menu si besoin'],
        ['3', 'Touchez « Ajouter »', 'puis ouvrez Bloom depuis son icône'],
      ] : [
        ['1', 'Ouvrez le menu du navigateur', 'les trois points ou le bouton Partager'],
        ['2', 'Choisissez « Installer l\'application »', 'ou « Ajouter à l\'écran d\'accueil »'],
        ['3', 'Ouvrez Bloom depuis son icône', ''],
      ]).map(([n, t, d]) => `<div class="item"><div class="ico">${n}</div><div class="txt"><b>${t}</b><span>${d}</span></div></div>`).join('')}
    </div>
    <div class="card mt16"><b>Important</b><p class="small muted mt4">Sur iPhone, l'app installée a son propre stockage, séparé de Safari. Ce que vous faites ici dans Safari n'apparaîtra pas dans l'app installée : installez-la dès maintenant.</p></div>
    <button class="btn secondary mt16" id="hide">Ne plus afficher ce rappel</button>
  `;
  view.querySelector('#hide').onclick = async () => { await kv.set('hideInstall', true); toast('Rappel masqué.'); location.hash = '#/today'; };
}
