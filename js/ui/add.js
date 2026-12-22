// Ajouter au journal : choix d'un aliment, quantité, saisie rapide.
import {
  MEALS, deductStock, lastGrams, macrosFor, parseNumber, pickerCategory, searchFoods, shiftDate, stockOf, todayISO, uid,
} from '../logic.js';
import { $, chevIco, closeSheet, esc, fmt, openSheet, searchMode, sheet, svgIco, toast } from './dom.js';
import { markNew } from './journal.js';
import { render } from './router.js';
import { date, foodById, persist, state, zoneOf } from './store.js';

const CATS = [
  { id: 'recent', label: 'Récents', ico: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8.5"/>' },
  { id: 'frequent', label: 'Fréquents', ico: '<path d="M6 20v-8M12 20V5M18 20v-5"/>' },
  { id: 'stock', label: 'Dans mon stock', ico: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M5 10h14M8.5 6.5v1.5M8.5 13v2.5"/>' },
  { id: 'all', label: 'Tous les aliments', ico: '<path d="M4 6h16M4 12h16M4 18h16"/>' },
];

const TOOLS = [
  { action: 'scan', label: 'Scanner', extra: 'data-mode="meal"', primary: true, ico: '<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M14 9v6M17 9v6"/>' },
  { action: 'quick', label: 'Rapide', ico: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>' },
  { action: 'food-new-from-add', label: 'Nouvel aliment', ico: '<path d="M12 5v14M5 12h14"/>' },
  { action: 'saved-meals', label: 'Mes repas', ico: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>' },
  { action: 'copy-prev', label: 'Copier hier', ico: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>' },
];

/** Ligne d'aliment cliquable du choix d'aliment. */
function pickRow(f, meal) {
  const st = stockOf(state.stock, f.id);
  return `
      <button type="button" class="item" data-action="pick" data-id="${esc(f.id)}" data-meal="${meal}">
        <span>${esc(f.name)}<br><span class="sub">${fmt(f.per100.kcal)} kcal · ${fmt(f.per100.prot)} g prot /100 g${st > 0 ? ` · <span class="in-stock">${fmt(st)} g en stock</span>` : ''}</span></span>
      </button>`;
}

/**
 * Ajouter un aliment : barre d'actions compacte (icônes), recherche, puis une tuile par catégorie
 * qui ouvre la liste complète (sheetCategory). Les derniers aliments utilisés restent visibles en dessous.
 */
export function sheetAdd(meal) {
  const prevCount = state.entries.filter((e) => e.date === shiftDate(date, -1) && e.meal === meal).length;
  const today = todayISO();
  const counts = Object.fromEntries(CATS.map((c) => [c.id, pickerCategory(c.id, state.entries, state.foods, state.stock, today).length]));
  const nMeals = (state.meals || []).length;
  openSheet(`
    <header><h3>Ajouter · ${MEALS.find((m) => m.id === meal).label}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <div class="toolbar search-hide">
      ${TOOLS.map((t) => `<button type="button" class="tool${t.primary ? ' primary' : ''}" data-action="${t.action}" data-meal="${meal}" ${t.extra || ''} ${t.action === 'copy-prev' && !prevCount ? 'disabled' : ''}>
        ${svgIco(t.ico)}<span>${t.label}${t.action === 'saved-meals' && nMeals ? ` (${nMeals})` : ''}</span></button>`).join('')}
    </div>
    <input type="search" id="add-q" placeholder="Rechercher un aliment…" aria-label="Rechercher un aliment" autocomplete="off">
    <div class="cats search-hide">
      ${CATS.map((c) => `<button type="button" class="cat" data-action="cat-open" data-cat="${c.id}" data-meal="${meal}" ${counts[c.id] ? '' : 'disabled'}>
        <span class="cat-ico">${svgIco(c.ico, 20)}</span><span class="cat-txt"><b>${c.label}</b><span class="sub">${counts[c.id]} aliment${counts[c.id] > 1 ? 's' : ''}</span></span>${chevIco}</button>`).join('')}
    </div>
    <div class="list" id="add-list"></div>`);
  const list = $('#add-list'), input = $('#add-q');
  const draw = () => {
    if (input.value.trim()) {
      list.innerHTML = searchFoods(state.foods, input.value).map((f) => pickRow(f, meal)).join('') || '<div class="item"><span class="sub">Aucun résultat</span></div>';
      return;
    }
    const rec = pickerCategory('recent', state.entries, state.foods, state.stock, today).slice(0, 6);
    list.innerHTML = rec.length ? `<div class="list-title">Derniers utilisés</div>${rec.map((f) => pickRow(f, meal)).join('')}`
      : state.foods.length ? '' : '<div class="item"><span class="sub">Aucun aliment : scanne un produit ou crée-le.</span></div>';
    list.hidden = !list.innerHTML;
  };
  input.addEventListener('input', () => { list.hidden = false; draw(); }); draw();
  searchMode(input);
}

/** Vue plein écran d'une catégorie : tous ses aliments, un filtre, et Retour vers l'écran Ajouter. */
export function sheetCategory(cat, meal) {
  const c = CATS.find((x) => x.id === cat) || CATS[3];
  const foods = pickerCategory(c.id, state.entries, state.foods, state.stock, todayISO());
  openSheet(`
    <header><button class="icon-btn back" data-action="add" data-meal="${meal}" aria-label="Retour"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Retour</button>
      <h3>${c.label} <span class="muted small">(${foods.length})</span></h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <input type="search" id="cat-q" placeholder="Filtrer : ${c.label.toLowerCase()}…" aria-label="Filtrer la liste" autocomplete="off">
    <div class="list" id="cat-list"></div>`);
  sheet.classList.add('full');
  const list = $('#cat-list'), input = $('#cat-q');
  const draw = () => {
    const q = input.value.trim();
    const shown = q ? searchFoods(foods, q) : foods;
    list.innerHTML = shown.map((f) => pickRow(f, meal)).join('') || `<div class="item"><span class="sub">${q ? 'Aucun résultat' : 'Aucun aliment dans cette catégorie.'}</span></div>`;
  };
  input.addEventListener('input', draw); draw();
  searchMode(input);
  sheet.scrollTop = 0;
}

/** Ajoute un aliment au journal à une date ; retire du stock ce qui est disponible. */
export function addFoodEntry(food, grams, meal, on) {
  const zone = zoneOf(food.id);
  const deducted = stockOf(state.stock, food.id) > 0 ? deductStock(state.stock, food.id, grams).deducted : null;
  state.entries.push({ id: uid(), date: on, meal, foodId: food.id, label: food.name, grams, deducted, zone, ...macrosFor(food.per100, grams) });
}

export async function copyPrevious(meal) {
  const src = state.entries.filter((e) => e.date === shiftDate(date, -1) && e.meal === meal);
  if (!src.length) return;
  for (const e of src) {
    const f = e.foodId ? foodById(e.foodId) : null;
    if (f && e.grams > 0) addFoodEntry(f, e.grams, meal, date);
    else state.entries.push({ ...e, id: uid(), date, deducted: null });
  }
  markNew(); await persist(); closeSheet(); render(); toast(`Repas d'hier copié (${src.length})`);
}

export function sheetQuantity(foodId, meal) {
  const f = foodById(foodId);
  const portions = f.portions.length ? f.portions : [];
  const inStock = stockOf(state.stock, f.id);
  openSheet(`
    <header><h3>${esc(f.name)}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    ${f.per100.kcal == null ? '<div class="small warn">Les kcal de cet aliment ne sont pas renseignées : complète sa fiche pour un total juste.</div>' : ''}
    <div class="chips" id="portions">
      ${portions.map((p) => `<button type="button" class="chip" data-grams="${p.grams}">${esc(p.name)} · ${fmt(p.grams)} g</button>`).join('')}
    </div>
    <label>Quantité (g)<input type="text" inputmode="decimal" id="qty" value="${lastGrams(state.entries, f.id) ?? (portions[0] ? portions[0].grams : 100)}" autocomplete="off"></label>
    ${lastGrams(state.entries, f.id) != null ? '<div class="small muted" style="margin-top:-6px">Ta dernière quantité est pré-remplie.</div>' : ''}
    <div class="row between"><b id="preview"></b></div>
    ${inStock > 0 ? `<label style="flex-direction:row;align-items:center;gap:10px;color:var(--text);font-size:15px"><input type="checkbox" id="ded" checked style="width:22px;min-height:22px">Retirer du stock <span class="muted">(${fmt(inStock)} g disponibles)</span></label>` : ''}
    <button class="btn primary block" id="confirm">Ajouter</button>`);
  const qty = $('#qty'), prev = $('#preview');
  const upd = () => {
    const g = parseNumber(qty.value);
    if (!(g > 0)) { prev.textContent = 'Quantité invalide'; return null; }
    const m = macrosFor(f.per100, g);
    prev.textContent = `${m.kcal} kcal · ${fmt(m.prot)} g prot`;
    document.querySelectorAll('#portions .chip').forEach((c) => c.classList.toggle('on', Number(c.dataset.grams) === g));
    return { g, m };
  };
  qty.addEventListener('input', upd);
  $('#portions').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { qty.value = c.dataset.grams; upd(); } });
  $('#confirm').addEventListener('click', async () => {
    const r = upd(); if (!r) return;
    let deducted = null, msg = 'Ajouté';
    if ($('#ded')?.checked) {
      const zone = zoneOf(f.id);
      const d = deductStock(state.stock, f.id, r.g);
      deducted = d.deducted;
      msg = d.short > 0 ? `Ajouté · stock insuffisant (il manquait ${fmt(d.short)} g)` : 'Ajouté · retiré du stock';
      state.entries.push({ id: uid(), date, meal, foodId: f.id, label: f.name, grams: r.g, deducted, zone, ...r.m });
    } else {
      state.entries.push({ id: uid(), date, meal, foodId: f.id, label: f.name, grams: r.g, deducted: null, zone: 'frigo', ...r.m });
    }
    markNew(); await persist(); closeSheet(); render(); toast(msg);
  });
  upd();
}

export function sheetQuick(meal, entry, preset = '') {
  openSheet(`
    <header><h3>${entry ? 'Modifier' : 'Saisie rapide'}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <label>Description<input type="text" id="ql" value="${esc(entry?.label ?? preset)}" placeholder="Cantine midi, restaurant…" autocomplete="off"></label>
    <div class="grid2">
      <label>Kcal<input type="text" inputmode="decimal" id="qk" value="${entry ? entry.kcal : ''}"></label>
      <label>Protéines (g)<input type="text" inputmode="decimal" id="qp" value="${entry ? String(entry.prot).replace('.', ',') : ''}"></label>
    </div>
    <div class="grid2">
      <label>Glucides (g, facultatif)<input type="text" inputmode="decimal" id="qc" value="${entry && entry.carbs ? String(entry.carbs).replace('.', ',') : ''}"></label>
      <label>Lipides (g, facultatif)<input type="text" inputmode="decimal" id="ql2" value="${entry && entry.fat ? String(entry.fat).replace('.', ',') : ''}"></label>
    </div>
    <label>Fibres (g, facultatif)<input type="text" inputmode="decimal" id="qf" value="${entry && entry.fiber ? String(entry.fiber).replace('.', ',') : ''}"></label>
    <div id="qerr" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="confirm">${entry ? 'Enregistrer' : 'Ajouter'}</button>`);
  $('#confirm').addEventListener('click', async () => {
    const k = parseNumber($('#qk').value), p = parseNumber($('#qp').value), fb = parseNumber($('#qf').value), c = parseNumber($('#qc').value), fat = parseNumber($('#ql2').value);
    if (!(k >= 0) || Number.isNaN(p) || [fb, c, fat].some(Number.isNaN)) { $('#qerr').textContent = 'Kcal obligatoires (nombre). Les autres champs : nombre ou vide.'; return; }
    const label = $('#ql').value.trim() || 'Repas';
    if (entry) Object.assign(entry, { label, kcal: k, prot: p ?? 0, carbs: c ?? 0, fat: fat ?? 0, fiber: fb ?? 0 });
    else state.entries.push({ id: uid(), date, meal, foodId: null, label, grams: null, kcal: k, prot: p ?? 0, carbs: c ?? 0, sugars: 0, fat: fat ?? 0, fiber: fb ?? 0 });
    if (!entry) markNew(); await persist(); closeSheet(); render(); toast(entry ? 'Modifié' : 'Ajouté');
  });
}
