// Vignette d'un aliment : photo Open Food Facts si connue, sinon icône de sa famille.
import { foodCategory, offImageURL } from '../logic.js';
import { esc } from './dom.js';

const ICONS = {
  oeuf: 'M12 3c4 0 7 6 7 10.5a7 7 0 0 1-14 0C5 9 8 3 12 3z',
  viande: 'M15 4a5 5 0 0 1 5 5c0 4-4 6-7 6l-3 3a2 2 0 1 1-3 1a2 2 0 1 1 1-3l3-3c0-4 1-9 4-9z',
  patate: 'M6 10l1.5 11h9L18 10M6 10h12M8 10V5h2v5M11 10V3h2v7M14 10V5h2v5',
  feculent: 'M4 12a8 5 0 0 1 16 0v1H4zM5 13v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4M9 10l1 2M14 10l1 2',
  laitier: 'M9 3h6v3l2 3v12H7V9l2-3zM7 12h10',
  boisson: 'M6 7h12l-1.5 14h-9zM6.5 11h11M13 7l2-4',
  sauce: 'M10 3h4v4l2 3v11H8V10l2-3zM8 14h8',
  plat: 'M3 14h18M5 14a7 7 0 0 1 14 0M12 7V5M4 18h16',
  autre: 'M5 7h14v13H5zM8 7V4h8v3',
};

const imgHTML = (url) => `<img src="${esc(url)}" alt="" crossorigin="anonymous" decoding="async">`;

export function thumbHTML(food, size = '') {
  const cat = foodCategory(food?.name), url = offImageURL(food?.image);
  return `<span class="thumb ${size}" data-food="${esc(food?.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[cat]}"/></svg>${url ? imgHTML(url) : ''}</span>`;
}

/** Une photo vient d'être trouvée : on la pose sur les vignettes déjà à l'écran, sans redessiner. */
export function showPhoto(food) {
  const url = offImageURL(food.image);
  if (!url) return;
  document.querySelectorAll('.thumb[data-food]').forEach((el) => {
    if (el.dataset.food === food.id && !el.querySelector('img')) el.insertAdjacentHTML('beforeend', imgHTML(url));
  });
}

// Photo indisponible (hors ligne, retirée) : on laisse voir l'icône.
document.addEventListener('error', (e) => { if (e.target.matches?.('.thumb img')) e.target.remove(); }, true);
