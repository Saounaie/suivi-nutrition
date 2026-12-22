// Ajouter au journal : choix d'un aliment, quantité, saisie rapide.
import {
  MEALS, deductStock, lastGrams, macrosFor, parseEstimate, parseNumber, pickerCategory, searchFoods, shiftDate, stockOf, uid,
} from '../logic.js';
import { $, closeSheet, esc, fmt, openSheet, searchMode, sheet, svgIco, toast } from './dom.js';
import { markNew } from './journal.js';
import { render } from './router.js';
import { date, dayNote, foodById, persist, state, zoneOf } from './store.js';
import { thumbHTML } from './thumb.js';

const CATS = [
  { id: 'stock', label: 'Dans mon stock', ico: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M5 10h14M8.5 6.5v1.5M8.5 13v2.5"/>' },
  { id: 'all', label: 'Tous les aliments', ico: '<path d="M4 6h16M4 12h16M4 18h16"/>' },
];

const TOOLS = [
  { action: 'saved-meals', label: 'Mes repas', ico: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>' },
  { action: 'quick', label: 'Saisie rapide', ico: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>' },
  { action: 'copy-prev', label: 'Copier hier', ico: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>' },
];
export const SCAN_ICO = '<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M14 9v6M17 9v6"/>';
const RECENT_MAX = 8;

/** Ligne d'aliment cliquable du choix d'aliment. */
function pickRow(f, meal) {
  const st = stockOf(state.stock, f.id);
  return `
      <button type="button" class="item" data-action="pick" data-id="${esc(f.id)}" data-meal="${meal}">
        <span>${esc(f.name)}<br><span class="sub">${fmt(f.per100.kcal)} kcal · ${fmt(f.per100.prot)} g prot /100 g${st > 0 ? ` · <span class="in-stock">${fmt(st)} g en stock</span>` : ''}</span></span>
      </button>`;
}

/** Dernière ligne de la liste : créer un aliment, avec le texte cherché comme nom. */
const createRow = (meal, name = '') => `
      <button type="button" class="item add-row" data-action="food-new-from-add" data-meal="${meal}" data-name="${esc(name)}">${svgIco('<path d="M12 5v14M5 12h14"/>', 18)}<span>${name ? `Créer « ${esc(name)} »` : 'Nouvel aliment'}</span></button>`;

/**
 * Ajouter un aliment : recherche et scan en haut, trois raccourcis, l'accès au stock et à la liste complète
 * (sheetCategory), puis les derniers aliments utilisés.
 */
export function sheetAdd(meal) {
  const prevCount = state.entries.filter((e) => e.date === shiftDate(date, -1) && e.meal === meal).length;
  const inCategory = (id) => pickerCategory(id, state.entries, state.foods, state.stock);
  const nMeals = (state.meals || []).length;
  openSheet(`
    <header><h3>Ajouter · ${MEALS.find((m) => m.id === meal).label}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    ${dayNote()}
    <div class="search-row">
      <input type="search" id="add-q" placeholder="Rechercher un aliment…" aria-label="Rechercher un aliment" autocomplete="off">
      <button type="button" class="scan-btn" data-action="scan" data-mode="meal" data-meal="${meal}" aria-label="Scanner un code-barres">${svgIco(SCAN_ICO, 24)}</button>
    </div>
    <div class="toolbar search-hide">
      ${TOOLS.map((t) => `<button type="button" class="tool" data-action="${t.action}" data-meal="${meal}" ${t.action === 'copy-prev' && !prevCount ? 'disabled' : ''}>
        ${svgIco(t.ico)}<span>${t.label}${t.action === 'saved-meals' && nMeals ? ` (${nMeals})` : ''}</span></button>`).join('')}
    </div>
    <div class="cats search-hide">
      ${CATS.map((c) => { const n = inCategory(c.id).length; return `<button type="button" class="cat" data-action="cat-open" data-cat="${c.id}" data-meal="${meal}" ${n ? '' : 'disabled'}>
        <span class="cat-ico">${svgIco(c.ico, 20)}</span><span class="cat-txt"><b>${c.label}</b><span class="sub">${n} aliment${n > 1 ? 's' : ''}</span></span></button>`; }).join('')}
    </div>
    <div class="list" id="add-list"></div>`);
  const list = $('#add-list'), input = $('#add-q');
  const draw = () => {
    const q = input.value.trim();
    if (q) {
      list.innerHTML = searchFoods(state.foods, q).map((f) => pickRow(f, meal)).join('') + createRow(meal, q);
      return;
    }
    const rec = inCategory('recent').slice(0, RECENT_MAX);
    list.innerHTML = (rec.length ? `<div class="list-title">Derniers utilisés</div>${rec.map((f) => pickRow(f, meal)).join('')}` : '') + createRow(meal);
  };
  input.addEventListener('input', draw); draw();
  searchMode(input);
}

/** Vue plein écran d'une catégorie : tous ses aliments, un filtre, et Retour vers l'écran Ajouter. */
export function sheetCategory(cat, meal) {
  const c = CATS.find((x) => x.id === cat) || CATS[1];
  const foods = pickerCategory(c.id, state.entries, state.foods, state.stock);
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
  const portions = f.portions;
  const inStock = stockOf(state.stock, f.id);
  const last = lastGrams(state.entries, f.id);
  const start = last ?? portions[0]?.grams ?? 100;
  const mealName = MEALS.find((m) => m.id === meal).label.toLowerCase();
  const chip = (grams, label) => `<button type="button" class="chip" data-grams="${grams}">${label}</button>`;
  openSheet(`
    <header><h3>Quantité</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    ${dayNote()}
    <div class="food-hero">${thumbHTML(f, 'xl')}<b>${esc(f.name)}</b><span class="small muted">${f.brand ? `${esc(f.brand)} · ` : ''}${fmt(f.per100.kcal)} kcal /100 g</span></div>
    ${f.per100.kcal == null ? '<div class="small warn">Les kcal de cet aliment ne sont pas renseignées : complète sa fiche pour un total juste.</div>' : ''}
    <div class="card stack">
      <div class="qty-row">
        <button type="button" data-step="-10" aria-label="Moins 10 g">−</button>
        <label><input type="text" inputmode="decimal" id="qty" value="${String(start).replace('.', ',')}" autocomplete="off">grammes</label>
        <button type="button" data-step="10" aria-label="Plus 10 g">+</button>
      </div>
      <div class="chips center" id="portions">
        ${chip(Math.round(start * 5) / 10, '½')}
        ${last != null ? chip(last, 'Dernière fois') : ''}
        ${portions.map((p) => chip(p.grams, `${esc(p.name)} · ${fmt(p.grams)} g`)).join('')}
      </div>
    </div>
    <div class="mcs four" id="preview" role="status"></div>
    ${inStock > 0 ? `<label class="check"><input type="checkbox" id="ded" checked>Retirer du stock <span class="muted">(${fmt(inStock)} g disponibles)</span></label>` : ''}
    <button class="btn primary block" id="confirm">Ajouter : ${mealName}</button>`);
  const qty = $('#qty'), prev = $('#preview');
  const upd = () => {
    const g = parseNumber(qty.value);
    if (!(g > 0)) { prev.innerHTML = '<div class="small warn">Quantité invalide</div>'; return null; }
    const m = macrosFor(f.per100, g);
    const tile = (cls, name, key, unit) => `<div class="mc ${cls}"><span>${name}</span><b>${f.per100[key] == null ? '?' : fmt(m[key]) + unit}</b></div>`;
    prev.innerHTML = tile('kc', 'Kcal', 'kcal', '') + tile('prot', 'Protéines', 'prot', ' g') + tile('carb', 'Glucides', 'carbs', ' g') + tile('fat', 'Lipides', 'fat', ' g');
    document.querySelectorAll('#portions .chip').forEach((c) => c.classList.toggle('on', Number(c.dataset.grams) === g));
    return { g, m };
  };
  qty.addEventListener('input', upd);
  const setQty = (g) => { qty.value = String(g).replace('.', ','); upd(); };
  $('#portions').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) setQty(c.dataset.grams); });
  document.querySelectorAll('.qty-row [data-step]').forEach((b) => b.addEventListener('click', () => {
    const g = parseNumber(qty.value);
    setQty(Math.max(0, Math.round(((g > 0 ? g : 0) + Number(b.dataset.step)) * 10) / 10));
  }));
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
    ${entry ? '' : dayNote()}
    <button type="button" class="paste-card" id="qpaste">${svgIco('<path d="M9 4h6v3H9zM9 5H6v16h12V5h-3"/>', 22)}<span><b>Coller l'estimation de Claude</b><small>Remplit le nom et les 5 valeurs</small></span></button>
    <label id="qpaste-box" hidden>Colle le texte ici<textarea id="qpaste-txt" placeholder="780 kcal, 54 g de protéines, 40 g de glucides…"></textarea></label>
    <div id="qpaste-msg" class="small muted" role="status" hidden></div>
    <label>Description<input type="text" id="ql" value="${esc(entry?.label ?? preset)}" placeholder="Cantine midi, restaurant…" autocomplete="off"></label>
    <label class="mc kc big"><span>Calories (kcal)</span><input type="text" inputmode="decimal" id="qk" value="${entry ? entry.kcal : ''}" placeholder="0"></label>
    <div class="mcs two">
      <label class="mc prot"><span>Protéines (g)</span><input type="text" inputmode="decimal" id="qp" value="${entry ? String(entry.prot).replace('.', ',') : ''}" placeholder="0"></label>
      <label class="mc carb"><span>Glucides (g)</span><input type="text" inputmode="decimal" id="qc" value="${entry && entry.carbs ? String(entry.carbs).replace('.', ',') : ''}" placeholder="0"></label>
      <label class="mc fat"><span>Lipides (g)</span><input type="text" inputmode="decimal" id="ql2" value="${entry && entry.fat ? String(entry.fat).replace('.', ',') : ''}" placeholder="0"></label>
      <label class="mc fib"><span>Fibres (g)</span><input type="text" inputmode="decimal" id="qf" value="${entry && entry.fiber ? String(entry.fiber).replace('.', ',') : ''}" placeholder="0"></label>
    </div>
    <div id="qerr" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="confirm">${entry ? 'Enregistrer' : meal ? `Ajouter : ${MEALS.find((m) => m.id === meal).label.toLowerCase()}` : 'Ajouter'}</button>`);
  const fill = (text) => {
    const r = parseEstimate(text), info = $('#qpaste-msg');
    info.hidden = false;
    if (!r) { info.textContent = 'Pas de kcal trouvées dans ce texte : copie le message de Claude avec les valeurs.'; return false; }
    const put = (id, v) => { $(id).value = v == null ? '' : String(v).replace('.', ','); };
    if (r.label) $('#ql').value = r.label;
    put('#qk', r.kcal); put('#qp', r.prot); put('#qc', r.carbs); put('#ql2', r.fat); put('#qf', r.fiber);
    const missing = [['prot', 'protéines'], ['carbs', 'glucides'], ['fat', 'lipides'], ['fiber', 'fibres']].filter(([key]) => r[key] == null).map(([, l]) => l);
    info.textContent = missing.length ? `Vérifie les valeurs. Pas trouvé : ${missing.join(', ')}.` : 'Les 5 valeurs sont remplies : vérifie, puis valide.';
    return true;
  };
  // Lecture directe si l'iPhone l'autorise (il affiche une bulle « Coller »), sinon une zone de texte.
  $('#qpaste').addEventListener('click', async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch (_) { /* refusé : zone de texte */ }
    if (!$('#qpaste') || (text && fill(text))) return;
    $('#qpaste-box').hidden = false; $('#qpaste-txt').focus();
  });
  $('#qpaste-txt').addEventListener('input', (e) => { if (fill(e.target.value)) $('#qpaste-box').hidden = true; });
  $('#confirm').addEventListener('click', async () => {
    const k = parseNumber($('#qk').value), p = parseNumber($('#qp').value), fb = parseNumber($('#qf').value), c = parseNumber($('#qc').value), fat = parseNumber($('#ql2').value);
    if (!(k >= 0) || Number.isNaN(p) || [fb, c, fat].some(Number.isNaN)) { $('#qerr').textContent = 'Kcal obligatoires (nombre). Les autres champs : nombre ou vide.'; return; }
    const label = $('#ql').value.trim() || 'Repas';
    if (entry) Object.assign(entry, { label, kcal: k, prot: p ?? 0, carbs: c ?? 0, fat: fat ?? 0, fiber: fb ?? 0 });
    else state.entries.push({ id: uid(), date, meal, foodId: null, label, grams: null, kcal: k, prot: p ?? 0, carbs: c ?? 0, sugars: 0, fat: fat ?? 0, fiber: fb ?? 0 });
    if (!entry) markNew(); await persist(); closeSheet(); render(); toast(entry ? 'Modifié' : 'Ajouté');
  });
}
