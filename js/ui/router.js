// Affiche l'écran de l'onglet courant.
import { view } from './dom.js';
import { renderFoods } from './foods.js';
import { renderStock } from './fridge.js';
import { renderToday } from './journal.js';
import { renderSettings } from './settings.js';
import { tab } from './store.js';
import { renderTrack } from './track.js';

export function render(animate = false) {
  view.classList.remove('enter');
  if (animate) { void view.offsetWidth; view.classList.add('enter'); }
  document.querySelectorAll('#tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ today: renderToday, stock: renderStock, track: renderTrack, foods: renderFoods, settings: renderSettings })[tab]();
}
