// Repas enregistrés : liste, ajout au journal, modification.
import {
  MEALS, cleanSavedMeal, emptyMacros, lastGrams, macrosFor, parseNumber, removeEntry, removeSavedMeal, searchFoods, totals, uid,
} from '../logic.js';
import { sfx } from '../sound.js';
import { addFoodEntry, sheetAdd } from './add.js';
import { $, closeSheet, esc, fmt, openSheet, plural, searchMode, sheet, toast, view } from './dom.js';
import { foodsSeg } from './foods.js';
import { markNew } from './journal.js';
import { render } from './router.js';
import { macroLine } from './rows.js';
import { date, dayNote, foodById, persist, state } from './store.js';
import { thumbHTML } from './thumb.js';

/** Liste des repas enregistrés (), modifiables. */
export function renderSavedMeals() {
  const list = state.meals || [];
  view.innerHTML = `
    <div class="row between"><h1>Mes repas</h1><button class="btn primary" data-action="meal-new">+ Nouveau</button></div>
    ${foodsSeg()}
    <h2>${plural(list.length, 'repas enregistré')}</h2>
    ${list.length ? list.map((m) => mealCard(m, `data-action="meal-edit" data-id="${esc(m.id)}"`)).join('')
      : '<div class="card muted">Aucun repas enregistré. Crée-en un avec « + Nouveau », ou touche l’étoile d\'un repas dans le Journal.</div>'}`;
}

export const sheetSavedMeals = (meal) => sheetAdd(meal, 'meals');

/** Ligne d'un aliment dans un repas : vignette, nom, quantité. */
function ingredient(i) {
  const f = foodById(i.foodId);
  return `<span class="ing">${thumbHTML(f ?? { name: '' }, 'xs')}<span class="nm">${f ? esc(f.name) : 'aliment supprimé'}</span><em>${fmt(i.grams)} g</em></span>`;
}

/** Encadré d'un repas enregistré. `button` : bouton « + » optionnel, à côté du nom. */
export function mealCard(m, attrs, button = '') {
  return `<div class="card meal-card">
    <button type="button" class="meal-main" ${attrs}>
      <span class="meal-title"><b>${esc(m.name)}</b>${macroLine(savedMealTotals(m))}</span>
      <span class="ings">${m.items.map(ingredient).join('')}</span>
    </button>${button}</div>`;
}

/** Ajoute tous les aliments d'un repas enregistré au journal, annulable. */
export async function addSavedMeal(m, meal, redraw) {
  const before = state.entries.length;
  for (const i of m.items) { const f = foodById(i.foodId); if (f) addFoodEntry(f, i.grams, meal, date); }
  const ids = state.entries.slice(before).map((e) => e.id);
  if (!ids.length) { toast('Les aliments de ce repas ont été supprimés', 'error'); return false; }
  const done = async () => { await persist(); render(); if (sheet.open) redraw?.(); };
  markNew(); await done();
  toast(`Ajouté : ${m.name}`, 'success', async () => { ids.forEach((id) => removeEntry(state, id)); await done(); });
  return true;
}

function savedMealTotals(m) {
  return totals(m.items.map((i) => foodById(i.foodId)).map((f, k) => (f ? macrosFor(f.per100, m.items[k].grams) : emptyMacros())));
}

export function sheetSaveMeal(mealId) {
  const items = state.entries.filter((e) => e.date === date && e.meal === mealId && e.foodId && e.grams > 0);
  const skipped = state.entries.filter((e) => e.date === date && e.meal === mealId).length - items.length;
  const label = MEALS.find((m) => m.id === mealId).label;
  openSheet(`
    <header><h3>Enregistrer ce repas</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <div class="muted small">${items.map((e) => `${esc(e.label)} ${fmt(e.grams)} g`).join(' · ')}</div>
    ${skipped ? `<div class="small warn">${skipped} saisie${skipped > 1 ? 's' : ''} rapide${skipped > 1 ? 's' : ''} non incluse${skipped > 1 ? 's' : ''} : seuls les aliments de ta liste sont enregistrés.</div>` : ''}
    <label>Nom du repas<input type="text" id="mn" value="${esc(label)}" autocomplete="off"></label>
    <div id="merr" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="msave">Enregistrer</button>`);
  $('#msave').addEventListener('click', async () => {
    const name = $('#mn').value.trim();
    if (!name) { $('#merr').textContent = 'Donne un nom à ce repas.'; return; }
    state.meals.push({ id: uid(), name: name.slice(0, 60), items: items.map((e) => ({ foodId: e.foodId, grams: e.grams })) });
    await persist(); closeSheet(); render(); toast('Repas enregistré');
  });
}

export function sheetSavedMeal(id, meal) {
  const m = (state.meals || []).find((x) => x.id === id); if (!m) return;
  openSheet(`
    <header><h3>${esc(m.name)}</h3><button class="icon-btn" data-action="saved-meals" data-meal="${meal}">Retour</button></header>
    ${dayNote()}
    <div class="list tight">${m.items.map((i) => { const f = foodById(i.foodId);
    return f ? `<div class="ln"><div class="ln-main">${thumbHTML(f, 'sm')}<span class="ln-txt"><span class="nm">${esc(f.name)}</span><span class="under">${macroLine(macrosFor(f.per100, i.grams))}<em>${fmt(i.grams)} g</em></span></span></div></div>`
      : `<div class="ln"><div class="ln-main"><span class="ln-txt muted">Aliment supprimé · ${fmt(i.grams)} g</span></div></div>`; }).join('')}</div>
    <div class="card between row"><b>Total</b>${macroLine(savedMealTotals(m))}</div>
    <button class="btn primary block" id="madd">Ajouter : ${esc(MEALS.find((x) => x.id === meal).label.toLowerCase())}</button>
    <button class="btn block" data-action="meal-edit" data-id="${esc(m.id)}" data-meal="${meal}" data-from="add">Modifier ce repas</button>
    <button class="btn danger block" id="mdel">Supprimer ce repas enregistré</button>`);
  $('#madd').addEventListener('click', async () => { if (await addSavedMeal(m, meal)) closeSheet(); });
  $('#mdel').addEventListener('click', async () => {
    const r = removeSavedMeal(state, id); if (!r) return;
    await persist(); sheetSavedMeals(meal);
    toast('Repas supprimé', 'remove', async () => { r.undo(); await persist(); render(); if (sheet.open) sheetSavedMeals(meal); });
  });
}

/**
 * Modifier (ou créer) un repas enregistré : nom, quantités, retirer/ajouter des aliments.
 * Travaille sur une copie : rien n'est enregistré avant « Enregistrer ».
 * fromMeal : si on vient de la feuille « Ajouter », on y revient après.
 */
export function sheetMealEdit(id, fromMeal) {
  const orig = id ? (state.meals || []).find((x) => x.id === id) : null;
  if (id && !orig) return;
  const draft = orig ? { id: orig.id, name: orig.name, items: orig.items.map((i) => ({ ...i, grams: String(i.grams).replace('.', ',') })) } : { id: null, name: '', items: [] };
  const back = fromMeal ? `<button class="icon-btn" data-action="saved-open" data-id="${esc(id)}" data-meal="${fromMeal}">Retour</button>` : '<button class="icon-btn" data-action="close">Fermer</button>';
  openSheet(`
    <header><h3>${orig ? 'Modifier le repas' : 'Nouveau repas'}</h3>${back}</header>
    <div class="stack search-hide">
      <label>Nom du repas<input type="text" id="me-name" value="${esc(draft.name)}" placeholder="Carbos, burger frites…" autocomplete="off"></label>
      <div class="list" id="me-items"></div>
      <b id="me-total"></b>
    </div>
    <label>Ajouter un aliment<input type="search" id="me-q" placeholder="lardons, pâtes…" autocomplete="off"></label>
    <div class="list" id="me-res" hidden></div>
    <div id="me-err" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="me-save">Enregistrer</button>
    ${orig ? '<button class="btn danger block" id="me-del">Supprimer ce repas</button>' : ''}`);
  const itemsEl = $('#me-items'), totalEl = $('#me-total'), q = $('#me-q'), res = $('#me-res');
  const total = () => {
    const t = totals(draft.items.map((i) => { const f = foodById(i.foodId), g = parseNumber(i.grams); return f && g > 0 ? macrosFor(f.per100, g) : emptyMacros(); }));
    totalEl.textContent = `Total : ${t.kcal} kcal · ${fmt(t.prot)} g prot${t.fiber ? ` · ${fmt(t.fiber)} g fibres` : ''}`;
  };
  const drawItems = () => {
    itemsEl.innerHTML = draft.items.map((i, k) => { const f = foodById(i.foodId); return `
      <div class="item me-row">
        <span>${f ? esc(f.name) : '<i>aliment supprimé</i>'}<br><span class="sub" data-sub="${k}"></span></span>
        <input type="text" inputmode="decimal" class="me-g" data-k="${k}" value="${esc(i.grams)}" aria-label="Grammes">
        <span class="small muted">g</span>
        <button type="button" class="icon-btn me-rm" data-k="${k}" aria-label="Retirer">✕</button>
      </div>`; }).join('') || '<div class="item"><span class="sub">Aucun aliment pour l\'instant</span></div>';
    draft.items.forEach((_, k) => sub(k));
    total();
  };
  const sub = (k) => {
    const el = itemsEl.querySelector(`[data-sub="${k}"]`); if (!el) return;
    const f = foodById(draft.items[k].foodId), g = parseNumber(draft.items[k].grams);
    el.textContent = !f ? '' : g > 0 ? `${macrosFor(f.per100, g).kcal} kcal · ${fmt(macrosFor(f.per100, g).prot)} g prot` : 'Quantité invalide';
  };
  itemsEl.addEventListener('input', (e) => { const k = e.target.dataset.k; if (k == null) return; draft.items[k].grams = e.target.value; sub(k); total(); });
  itemsEl.addEventListener('click', (e) => { const b = e.target.closest('.me-rm'); if (!b) return; draft.items.splice(Number(b.dataset.k), 1); sfx.remove(); drawItems(); });
  const drawRes = () => {
    const found = q.value.trim() ? searchFoods(state.foods, q.value).slice(0, 8) : [];
    res.hidden = !q.value.trim();
    res.innerHTML = found.map((f) => `<button type="button" class="item" data-fid="${esc(f.id)}"><span>${esc(f.name)}<br><span class="sub">${fmt(f.per100.kcal)} kcal · ${fmt(f.per100.prot)} g prot /100 g</span></span></button>`).join('')
      || '<div class="item"><span class="sub">Aucun aliment trouvé</span></div>';
  };
  q.addEventListener('input', drawRes);
  searchMode(q);
  res.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fid]'); if (!b) return;
    const f = foodById(b.dataset.fid); if (!f) return;
    draft.items.push({ foodId: f.id, grams: String(lastGrams(state.entries, f.id) ?? f.portions[0]?.grams ?? 100).replace('.', ',') });
    q.value = ''; drawRes(); drawItems(); sfx.tap();
  });
  drawItems();
  $('#me-save').addEventListener('click', async () => {
    draft.name = $('#me-name').value;
    const r = cleanSavedMeal(draft);
    if (r.error) { $('#me-err').textContent = r.error; return; }
    if (orig) Object.assign(orig, { name: r.meal.name, items: r.meal.items });
    else state.meals.push({ ...r.meal, id: uid() });
    await persist(); render();
    if (fromMeal) sheetSavedMeal(orig.id, fromMeal); else closeSheet();
    toast(orig ? 'Repas modifié' : 'Repas enregistré');
  });
  $('#me-del')?.addEventListener('click', async () => {
    const r = removeSavedMeal(state, orig.id); if (!r) return;
    await persist(); render();
    if (fromMeal) sheetSavedMeals(fromMeal); else closeSheet();
    toast('Repas supprimé', 'remove', async () => { r.undo(); await persist(); render(); if (sheet.open && fromMeal) sheetSavedMeals(fromMeal); });
  });
}
