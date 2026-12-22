// Briques d'interface : sélecteurs, formats, message (toast), feuilles (dialogues), recherche.
import { todayISO } from '../logic.js';
import { sfx } from '../sound.js';

export const $ = (s) => document.querySelector(s);
export const view = $('#view');
export const sheet = $('#sheet');
const toastEl = $('#toast');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n) => (n == null ? '?' : String(Math.round(n * 10) / 10).replace('.', ','));
export const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

/** `onUndo` ajoute un bouton « Annuler », visible 5 s. */
export function toast(msg, sound = 'success', onUndo = null) {
  if (sound && sfx[sound]) sfx[sound]();
  const t = toastEl;
  // Une feuille ouverte (dialog modal) masque et bloque le reste de la page : le message doit être dedans.
  (sheet.open ? sheet : document.body).appendChild(t);
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span></span>';
  t.lastChild.textContent = msg;
  if (onUndo) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'undo'; b.textContent = 'Annuler';
    b.addEventListener('click', async (ev) => { ev.stopPropagation(); hideToast(); await onUndo(); });
    t.appendChild(b);
  }
  t.classList.toggle('action', !!onUndo);
  t.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(hideToast, onUndo ? 5000 : 2500);
}

function hideToast() { toastEl.classList.remove('show', 'action'); }

export function dateLabel(iso) {
  const d = new Date(iso + 'T12:00:00');
  const txt = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return iso === todayISO() ? `Aujourd'hui · ${txt}` : txt;
}

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export let stopScan = null;
export const setStopScan = (v) => { stopScan = v; };

sheet.addEventListener('close', () => { if (stopScan) { stopScan(); stopScan = null; } if (sheet.contains(toastEl)) document.body.appendChild(toastEl); });

export function openSheet(html) { document.body.appendChild(toastEl); sheet.classList.remove('searching', 'full'); sheet.innerHTML = `<div class="sheet">${html}</div>`; if (!sheet.open) sheet.showModal(); }

/**
 * Recherche dans une feuille : tant que le champ a le focus (ou un texte), la feuille passe en haut de l'écran
 * et masque les éléments .search-hide, pour que les résultats restent visibles au-dessus du clavier.
 */
export function searchMode(input) {
  const fit = () => {
    const vv = window.visualViewport;
    if (!vv) return;
    sheet.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    sheet.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
  };
  input.addEventListener('focus', () => {
    sheet.classList.add('searching'); fit();
    requestAnimationFrame(() => { sheet.scrollTop = 0; });
  });
  // Délai : un toucher sur un résultat retire le focus avant le clic ; on ne déplace rien avant qu'il soit pris en compte.
  input.addEventListener('blur', () => setTimeout(() => { if (input.isConnected && document.activeElement !== input && !input.value.trim()) sheet.classList.remove('searching'); }, 300));
}

window.visualViewport?.addEventListener('resize', () => {
  if (!sheet.classList.contains('searching')) return;
  sheet.style.setProperty('--vvh', `${Math.round(window.visualViewport.height)}px`);
  sheet.style.setProperty('--vvt', `${Math.round(window.visualViewport.offsetTop)}px`);
});

export function closeSheet() { if (sheet.open) sheet.close(); }

export const svgIco = (paths, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
export const chevIco = '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
