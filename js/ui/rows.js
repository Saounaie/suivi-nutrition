// Ligne d'aliment compacte et filtres, communs à Ajouter, Aliments, Frigo et Courses.
import { FOOD_GROUPS } from '../logic.js';
import { esc, svgIco } from './dom.js';
import { thumbHTML } from './thumb.js';

const round = (v) => (v == null ? '?' : Math.round(v));
export const PLUS = '<path d="M12 5v14M5 12h14"/>';

export const macroLine = (m) => `<span class="ml"><b>${round(m.kcal)}<i> kcal</i></b><b class="prot"><i>P </i>${round(m.prot)}</b><b class="carb"><i>G </i>${round(m.carbs)}</b><b class="fat"><i>L </i>${round(m.fat)}</b></span>`;

/** `attrs` : attributs data-* de la ligne ; `side` : bloc à droite dans la ligne ; `button` : bouton séparé. */
export function foodLine(food, macros, { attrs, extra = '', side = '', button = '' }) {
  return `<div class="ln"><button type="button" class="ln-main" ${attrs}>${thumbHTML(food, 'sm')}
    <span class="ln-txt"><span class="nm">${esc(food.name)}</span><span class="under">${macroLine(macros)}${extra}</span></span>${side}</button>${button}</div>`;
}

export const addButton = (attrs, label) => `<button type="button" class="ln-add" ${attrs} aria-label="${esc(label)}"><span>${svgIco(PLUS, 20)}</span></button>`;

export const groupChips = (on) => `<div class="filters">${FOOD_GROUPS.map((g) => `<button type="button" class="filter ${g.id === on ? 'on' : ''}" data-group="${g.id}" aria-pressed="${g.id === on}">${g.label}</button>`).join('')}</div>`;
