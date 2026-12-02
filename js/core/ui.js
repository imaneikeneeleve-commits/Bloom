// Petits outils d'interface partagés par tous les écrans.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function today(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function frDate(d = new Date()) {
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
}
export function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
export function wordCount(text) { return (String(text).trim().match(/[A-Za-zÀ-ɏ'’-]+/g) || []).length; }

let toastTimer = null;
export function toast(msg, action) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) el.querySelector('button').onclick = () => { el.hidden = true; action.run(); };
  clearTimeout(toastTimer);
  // Un message avec action (ex. mise à jour) reste affiché jusqu'au choix.
  if (!action) toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

// Feuille modale glissant du bas. Retourne { el, close }.
export function sheet(html, { onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const el = document.createElement('div');
  el.className = 'sheet';
  el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="grab"></div>${html}`;
  const close = () => { bg.remove(); el.remove(); onClose && onClose(); };
  bg.onclick = close;
  document.body.append(bg, el);
  return { el, close };
}

export function confirmSheet(title, text, okLabel = 'Confirmer', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const s = sheet(`<div class="h2">${esc(title)}</div><p class="muted mt8">${esc(text)}</p>
      <div class="btns mt16"><button class="btn ${danger ? 'danger' : ''}" data-ok>${esc(okLabel)}</button>
      <button class="btn secondary" data-no>Annuler</button></div>`, { onClose: () => { if (!done) resolve(false); } });
    s.el.querySelector('[data-ok]').onclick = () => { done = true; s.close(); resolve(true); };
    s.el.querySelector('[data-no]').onclick = () => { done = true; s.close(); resolve(false); };
  });
}

export const icons = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/></svg>',
  terrain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18.5V6.5a2 2 0 0 1 2-2h9l5 5v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M8 10h5M8 13.5h8M8 17h6"/></svg>',
  practice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  garden: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-8"/><path d="M12 13c0-5 3-8.5 8.5-9 0 5.5-3.5 9-8.5 9z"/><path d="M12 15.5C12 11.5 9.5 9 4 8.5c0 4.5 3 7 8 7z"/></svg>',
  me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/></svg>',
  speaker: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
};

export const backLink = (href, label) => `<a class="back" href="${href}">‹ ${esc(label)}</a>`;

// Barre d'outils collée au-dessus du clavier iOS (visualViewport).
export function attachKeyboardBar(bar) {
  const vv = window.visualViewport;
  const place = () => {
    if (!vv) return;
    const offset = window.innerHeight - vv.height - vv.offsetTop;
    bar.style.bottom = `${Math.max(0, offset)}px`;
  };
  if (vv) { vv.addEventListener('resize', place); vv.addEventListener('scroll', place); }
  place();
  return () => { if (vv) { vv.removeEventListener('resize', place); vv.removeEventListener('scroll', place); } };
}

export function insertAtCursor(textarea, text) {
  const s = textarea.selectionStart ?? textarea.value.length;
  const e = textarea.selectionEnd ?? s;
  const before = textarea.value.slice(0, s);
  const sep = before && !/\s$/.test(before) ? ' ' : '';
  textarea.value = before + sep + text + textarea.value.slice(e);
  const pos = (before + sep + text).length;
  textarea.setSelectionRange(pos, pos);
  textarea.dispatchEvent(new Event('input'));
  textarea.focus();
}
