// Jardin de progression et statistiques.
import { getGarden, getStats } from '../engines/progress.js';
import { cardStats } from '../engines/srs.js';
import { esc } from '../core/ui.js';

// Dessine une plante selon son stade (0 graine → 5 épanouie).
export function plantSVG(x, stage, color, waiting = false) {
  const h = [10, 34, 60, 82, 100, 118][stage];
  const op = waiting ? 0.55 : 1;
  const ground = 140;
  if (stage === 0) return `<g opacity="${op}"><ellipse cx="${x}" cy="${ground - 2}" rx="6" ry="4" fill="#8B6B4E"/></g>`;
  const top = ground - h;
  const leaves = stage >= 1 ? `
    <path d="M${x} ${ground - h * 0.4} C${x - 14} ${ground - h * 0.5} ${x - 18} ${ground - h * 0.65} ${x - 21} ${ground - h * 0.7} C${x - 8} ${ground - h * 0.68} ${x - 2} ${ground - h * 0.55} ${x} ${ground - h * 0.4}z" fill="#8FB894"/>
    ${stage >= 2 ? `<path d="M${x} ${ground - h * 0.58} C${x + 14} ${ground - h * 0.68} ${x + 18} ${ground - h * 0.82} ${x + 21} ${ground - h * 0.88} C${x + 8} ${ground - h * 0.86} ${x + 2} ${ground - h * 0.72} ${x} ${ground - h * 0.58}z" fill="#A7C9A9"/>` : ''}` : '';
  let head = '';
  if (stage === 3) head = `<ellipse cx="${x}" cy="${top}" rx="6" ry="9" fill="${color}"/>`;
  if (stage >= 4) {
    const r = stage === 5 ? 1.25 : 1;
    head = `<g transform="translate(${x},${top}) scale(${r})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-8" rx="6" ry="9" fill="${color}" transform="rotate(${a})"/>`).join('')}<circle r="4.5" fill="#F2D27A"/></g>`;
  }
  if (stage <= 2 && stage >= 1) head = `<circle cx="${x}" cy="${top}" r="3.5" fill="#8FB894"/>`;
  return `<g class="grow" opacity="${op}"><path d="M${x} ${ground} C${x} ${ground - h * 0.5} ${x + 2} ${ground - h * 0.8} ${x} ${top}" stroke="#6E9A72" stroke-width="3" fill="none"/>${leaves}${head}</g>`;
}

export function gardenSVG(plants, { height = 170 } = {}) {
  const n = plants.length;
  const xs = plants.map((_, i) => 40 + (i * 270) / Math.max(1, n - 1));
  return `<svg viewBox="0 0 350 ${height}" role="img" aria-label="Jardin de progression">
    <circle cx="300" cy="30" r="20" fill="#F6D9A6" opacity=".75"/>
    <ellipse cx="175" cy="150" rx="210" ry="22" fill="#D6BE9F" opacity=".9"/>
    ${plants.map((p, i) => plantSVG(xs[i], p.stage, p.color, p.waiting)).join('')}
  </svg>`;
}

export async function render(view) {
  const [plants, stats, cs] = await Promise.all([getGarden(), getStats(), cardStats()]);
  const maxDay = Math.max(60, ...stats.last7.map((d) => d.seconds));
  const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  view.innerHTML = `
    <div class="title">Mon jardin</div>
    <p class="muted mt4">Chaque plante est une compétence. Elle pousse quand vous pratiquez et attend sans faner pendant les pauses.</p>
    <div class="garden mt16">${gardenSVG(plants)}</div>
    <div class="card mt16">
      ${plants.map((p) => `<div class="skill">
        <span class="dot" style="background:${p.color}"></span>
        <div><b style="font-size:14.5px">${esc(p.label)}</b><div class="small muted">${p.plant} · ${p.name}${p.waiting ? ' · vous attend' : ''}</div></div>
        <div class="bar"><i style="width:${Math.round(p.pct * 100)}%;background:${p.color}"></i></div>
      </div>`).join('')}
    </div>
    <div class="grid3 mt16">
      <div class="stat"><b style="color:var(--gold)">${stats.streak}</b><span>jours d'affilée</span></div>
      <div class="stat"><b style="color:var(--rose)">${stats.spokenMinutes}</b><span>min parlées</span></div>
      <div class="stat"><b style="color:var(--sage)">${stats.wordsWritten}</b><span>mots écrits</span></div>
    </div>
    <div class="grid3 mt8">
      <div class="stat"><b>${cs.seen}</b><span>cartes vues</span></div>
      <div class="stat"><b>${cs.learned}</b><span>cartes acquises</span></div>
      <div class="stat"><b>${stats.recordings}</b><span>enregistrements</span></div>
    </div>
    <div class="card mt16">
      <div class="eyebrow">7 derniers jours</div>
      <div class="row mt12" style="align-items:flex-end;height:90px;gap:8px">
        ${stats.last7.map((d) => { const dt = new Date(`${d.day}T12:00:00`); return `<div style="flex:1;text-align:center">
          <div style="height:${Math.round((d.seconds / maxDay) * 64) + 2}px;background:var(--sage);border-radius:6px;opacity:${d.seconds ? 1 : 0.25}"></div>
          <div class="small muted mt4">${dayNames[dt.getDay()]}</div></div>`; }).join('')}
      </div>
    </div>
    ${stats.wpm.length ? `<div class="card mt12"><div class="eyebrow">Débit oral mesuré</div>
      <p class="mt8">Dernière mesure : <b>${stats.wpm.at(-1).wpm} mots/min</b> (${stats.wpm.length} mesure${stats.wpm.length > 1 ? 's' : ''}).</p>
      <p class="small muted mt4">Mesuré à partir des transcriptions (IA niveau 3).</p></div>`
      : `<p class="small muted mt12 center">Le débit en mots par minute s'affiche quand la transcription (IA niveau 3) est activée.</p>`}
  `;
}
