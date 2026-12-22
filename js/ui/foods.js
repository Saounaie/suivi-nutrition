// Écran Aliments et fiche d'un aliment.
import { parseNumber, reconcileEntries, searchFoods, uid } from '../logic.js';
import { isSeedFood } from '../seed.js';
import { SCAN_ICO, sheetQuantity } from './add.js';
import { $, closeSheet, esc, fmt, openSheet, svgIco, toast, view } from './dom.js';
import { sheetCourses } from './fridge.js';
import { renderSavedMeals } from './meals.js';
import { render } from './router.js';
import { foodById, persist, state } from './store.js';

let query = '';
let foodsView = 'foods'; // onglet Aliments : 'foods' ou 'meals' (repas enregistrés)
export const setFoodsView = (v) => { foodsView = v; };

export const seedCleanable = () => state.foods.filter((f) => isSeedFood(f)
  && !state.entries.some((e) => e.foodId === f.id) && !state.stock.some((x) => x.foodId === f.id));

export const foodsSeg = () => `<div class="seg" style="margin-top:14px">
    <button type="button" data-action="foods-view" data-v="foods" class="${foodsView === 'foods' ? 'on' : ''}">Aliments</button>
    <button type="button" data-action="foods-view" data-v="meals" class="${foodsView === 'meals' ? 'on' : ''}">⭐ Mes repas</button></div>`;

export function renderFoods() {
  if (foodsView === 'meals') { renderSavedMeals(); return; }
  const foods = searchFoods(state.foods, query);
  view.innerHTML = `
    <div class="row between"><h1>Aliments</h1><div class="row"><button class="btn btn-ico" data-action="scan" data-mode="catalog" aria-label="Scanner un code-barres">${svgIco(SCAN_ICO, 24)}</button><button class="btn primary" data-action="food-new">+ Nouveau</button></div></div>
    ${foodsSeg()}
    <label style="margin-top:14px">Rechercher<input type="search" id="q" value="${esc(query)}" placeholder="poulet, frites, code-barres…" autocomplete="off"></label>
    ${seedCleanable().length ? `<div class="alert"><b>${seedCleanable().length} aliment${seedCleanable().length > 1 ? 's' : ''} d'exemple</b> créé${seedCleanable().length > 1 ? 's' : ''} automatiquement par les premières versions.<br><button class="btn block" style="margin-top:10px" data-action="clean-seed">Les supprimer (ceux que tu n'as jamais utilisés)</button></div>` : ''}
    <h2>${foods.length} aliment${foods.length > 1 ? 's' : ''}</h2>
    <div class="list">
      ${foods.map((f) => `
        <button type="button" class="item" data-action="food-edit" data-id="${esc(f.id)}">
          <span>${esc(f.name)}${f.brand ? ` <span class="muted">· ${esc(f.brand)}</span>` : ''}<br>
            <span class="sub">${fmt(f.per100.kcal)} kcal · ${fmt(f.per100.prot)} g prot /100 g</span></span>
          ${f.per100.kcal == null || f.per100.prot == null ? '<span class="pill warn">à compléter</span>' : ''}
        </button>`).join('') || '<div class="item"><span class="sub">Aucun résultat</span></div>'}
    </div>`;
  const q = $('#q');
  q.addEventListener('input', () => { query = q.value; const pos = q.selectionStart; renderFoods(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); });
}

export function sheetFood(id, afterMeal, afterZone, prefill) {
  const f = id ? foodById(id) : { name: '', brand: '', barcode: '', per100: {}, portions: [], note: '', ...prefill };
  const v = (k) => (f.per100[k] == null ? '' : String(f.per100[k]).replace('.', ','));
  const fields = [['kcal', 'Kcal'], ['prot', 'Protéines (g)'], ['carbs', 'Glucides (g)'], ['sugars', 'dont sucres (g)'], ['fat', 'Lipides (g)'], ['fiber', 'Fibres (g)']];
  openSheet(`
    <header><h3>${id ? 'Fiche aliment' : 'Nouvel aliment'}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    ${f.source === 'off' && !id ? '<div class="alert" style="margin:0">Trouvé sur Open Food Facts : compare avec le paquet avant d\'enregistrer. Ces valeurs viennent d\'utilisateurs et peuvent être fausses.</div>' : ''}
    ${prefill && prefill.notFound ? `<div class="alert" style="margin:0">${esc(prefill.notFound)}</div>` : ''}
    <label>Nom<input type="text" id="fn" value="${esc(f.name)}" autocomplete="off"></label>
    <div class="grid2">
      <label>Marque<input type="text" id="fb" value="${esc(f.brand)}" autocomplete="off"></label>
      <label>Code-barres<input type="text" inputmode="numeric" id="fc" value="${esc(f.barcode)}" autocomplete="off"></label>
    </div>
    <h2 style="margin:4px 0 0">Pour 100 g</h2>
    <div class="grid2">${fields.map(([k, l]) => `<label>${l}<input type="text" inputmode="decimal" id="f-${k}" value="${v(k)}"></label>`).join('')}</div>
    <label>Portions (une par ligne : nom = grammes)<textarea id="fp" placeholder="1 pot = 150&#10;Ma dose = 200">${esc(f.portions.map((p) => `${p.name} = ${p.grams}`).join('\n'))}</textarea></label>
    <label>Note<input type="text" id="fnote" value="${esc(f.note)}" autocomplete="off"></label>
    <div id="ferr" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="save">Enregistrer</button>
    ${id ? '<button class="btn danger block" id="del">Supprimer cet aliment</button>' : ''}`);
  $('#save').addEventListener('click', async () => {
    const name = $('#fn').value.trim();
    if (!name) { $('#ferr').textContent = 'Le nom est obligatoire.'; return; }
    const per100 = {};
    for (const [k, l] of fields) {
      const n = parseNumber($(`#f-${k}`).value);
      if (Number.isNaN(n)) { $('#ferr').textContent = `${l} : nombre invalide.`; return; }
      per100[k] = n;
    }
    const portions = $('#fp').value.split('\n').map((l) => l.split('=')).filter((p) => p.length === 2)
      .map(([n, g]) => ({ name: n.trim(), grams: parseNumber(g) })).filter((p) => p.name && p.grams > 0);
    const barcode = $('#fc').value.replace(/\D/g, '');
    const dup = barcode && state.foods.find((x) => x.barcode === barcode && x.id !== id);
    if (dup) { $('#ferr').textContent = `Ce code-barres est déjà utilisé par « ${dup.name} ».`; return; }
    const data = { name, brand: $('#fb').value.trim(), barcode, per100, portions, note: $('#fnote').value.trim(), source: f.source === 'off' ? 'off' : 'manual' };
    let updated = 0, newId = null;
    if (id) { Object.assign(f, data); updated = reconcileEntries(state.entries, state.foods); } else { newId = uid(); state.foods.push({ id: newId, ...data }); }
    await persist(); closeSheet(); render(); toast(updated ? `Enregistré · ${updated} repas mis à jour` : 'Enregistré');
    if (afterMeal && newId) sheetQuantity(newId, afterMeal);
    if (afterZone && newId) sheetCourses(afterZone, newId);
  });
  const del = $('#del');
  if (del) del.addEventListener('click', async () => {
    if (!confirm(`Supprimer « ${f.name} » ? Les repas déjà notés restent dans le journal.`)) return;
    state.foods = state.foods.filter((x) => x.id !== id); await persist(); closeSheet(); render(); toast('Aliment supprimé', 'remove');
  });
}
