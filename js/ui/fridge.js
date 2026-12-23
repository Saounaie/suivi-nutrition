// Écran Frigo : stock, courses, idées de repas.
import {
  MACROS, ZONES, addStock, daysLeft, feasibleMeals, filterGroup, macrosFor, parseNumber, remaining, removeStockLine, searchFoods,
  stockOf, todayISO, totals,
} from '../logic.js';
import { SCAN_ICO } from './add.js';
import { $, chevIco, closeSheet, esc, fmt, openSheet, searchMode, svgIco, toast, view } from './dom.js';
import { render } from './router.js';
import { addButton, foodLine, groupChips } from './rows.js';
import { foodById, persist, state } from './store.js';

let zoneTab = null, stockGroup = 'tous', coursesGroup = 'tous';
const shortDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/** Quantité restante et DLC, à droite de la ligne : ce qui distingue le Frigo de la liste d'aliments. */
function stockSide(x) {
  const d = daysLeft(x.dlc, todayISO());
  const dlc = d == null ? '' : d < 0 ? '<small class="red">dépassée</small>' : `<small class="${d <= 2 ? 'soon' : ''}">${d === 0 ? "aujourd'hui" : shortDate(x.dlc)}</small>`;
  return `<span class="qt"><b>${fmt(x.grams)} g</b>${dlc}</span>`;
}

export function renderStock() {
  const items = state.stock.map((x) => ({ ...x, food: foodById(x.foodId) })).filter((x) => x.food);
  const soon = items.filter((x) => { const d = daysLeft(x.dlc, todayISO()); return d != null && d <= 2; })
    .sort((a, b) => a.dlc.localeCompare(b.dlc));
  const count = (z) => items.filter((x) => x.zone === z).length;
  if (!zoneTab || (!count(zoneTab) && items.length)) zoneTab = ZONES.find((z) => count(z.id))?.id ?? ZONES[0].id;
  const inZone = items.filter((x) => x.zone === zoneTab).sort((a, b) => a.food.name.localeCompare(b.food.name, 'fr'));
  const shown = filterGroup(inZone.map((x) => ({ ...x, name: x.food.name })), stockGroup);
  view.innerHTML = `
    <div class="row between"><h1>Frigo</h1><button class="btn primary" data-action="courses">+ Courses</button></div>
    ${soon.length ? `<div class="alert ${soon.some((x) => daysLeft(x.dlc, todayISO()) < 0) ? 'red' : ''}">À consommer vite : ${soon.map((x) => esc(x.food.name)).join(', ')}</div>` : ''}
    ${items.length ? `
      <div class="seg zones">${ZONES.map((z) => `<button type="button" class="${z.id === zoneTab ? 'on' : ''}" data-zone-tab="${z.id}">${z.label} · ${count(z.id)}</button>`).join('')}</div>
      ${groupChips(stockGroup)}
      <div class="small muted list-note">En stock · valeurs pour 100 g</div>
      <div class="list tight">${shown.map((x) => foodLine(x.food, x.food.per100, { attrs: `data-action="stock-edit" data-id="${esc(x.id)}"`, side: stockSide(x) })).join('') || '<div class="item"><span class="sub">Rien ici avec ce filtre.</span></div>'}</div>`
    : '<div class="card muted" style="margin-top:16px">Ton stock est vide. Touche « + Courses » pour ajouter ce que tu viens d\'acheter.</div>'}
    ${ideasHTML()}
    <p class="small muted" style="margin-top:18px">Quand tu ajoutes un repas, la quantité est retirée du stock automatiquement (frigo d'abord, puis placard et congélateur).</p>`;
  view.querySelector('.zones')?.addEventListener('click', (e) => { const b = e.target.closest('[data-zone-tab]'); if (b) { zoneTab = b.dataset.zoneTab; renderStock(); } });
  view.querySelector('.filters')?.addEventListener('click', (e) => { const b = e.target.closest('[data-group]'); if (b) { stockGroup = b.dataset.group; renderStock(); } });
}

/** Repas enregistrés faisables avec le stock et les kcal restantes. */
function ideasHTML() {
  const entries = state.entries.filter((e) => e.date === todayISO());
  const left = remaining(state.settings.kcal, entries);
  const protLeft = Math.round(state.settings.prot - totals(entries).prot);
  if (left < 150 || !state.stock.length) return '';
  const nMeals = (state.meals || []).length;
  const ideas = feasibleMeals(state.meals || [], state.foods, state.stock, left, protLeft);
  const body = ideas.length ? `<div class="list">${ideas.map(({ meal, kcal, prot }) => `
      <button type="button" class="item" data-action="saved-open" data-from="stock" data-id="${esc(meal.id)}">
        <span>${esc(meal.name)}<br><span class="sub">${kcal} kcal · ${fmt(prot)} g prot</span></span>${chevIco}
      </button>`).join('')}</div>`
    : `<p class="small muted" style="margin:0 6px">${nMeals ? 'Aucun de tes repas enregistrés ne passe avec ton stock et tes kcal restantes.' : 'Enregistre un repas avec l’étoile dans le Journal : il apparaîtra ici quand tu auras tout en stock.'}</p>`;
  return `<h2>Faisable maintenant</h2><div class="small muted" style="margin:-2px 6px 8px">Il te reste ${left} kcal et ${Math.max(0, protLeft)} g de protéines aujourd'hui.</div>${body}`;
}

const MACRO_LABELS = { kcal: 'Énergie', prot: 'Protéines', carbs: 'Glucides', sugars: 'dont sucres', fat: 'Lipides', fiber: 'Fibres' };

/** Tableau des macros pour 100 g et, si grams est donné, pour cette quantité. Les valeurs inconnues restent « ? ». */
function macroTable(per100, grams) {
  const unit = (k) => (k === 'kcal' ? ' kcal' : ' g');
  const forQty = (k) => (per100[k] == null ? '?' : fmt(macrosFor(per100, grams)[k]) + unit(k));
  return `<table class="macros">
    <thead><tr><th></th><th>100 g</th>${grams ? `<th>${fmt(grams)} g</th>` : ''}</tr></thead>
    <tbody>${MACROS.filter((k) => k !== 'sugars' || per100.sugars != null).map((k) => `<tr${k === 'sugars' ? ' class="sub-row"' : ''}><th>${MACRO_LABELS[k]}</th>
      <td>${per100[k] == null ? '?' : fmt(per100[k]) + unit(k)}</td>${grams ? `<td><b>${forQty(k)}</b></td>` : ''}</tr>`).join('')}</tbody>
  </table>`;
}

export function sheetStockItem(id) {
  const x = state.stock.find((s) => s.id === id); if (!x) return;
  const f = foodById(x.foodId);
  openSheet(`
    <header><h3>${esc(f.name)}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <div class="grid2">
      <label>Quantité restante (g)<input type="text" inputmode="decimal" id="sg" value="${String(x.grams).replace('.', ',')}"></label>
      <label>Emplacement<select id="sz">${ZONES.map((z) => `<option value="${z.id}" ${z.id === x.zone ? 'selected' : ''}>${z.label}</option>`).join('')}</select></label>
    </div>
    <label>DLC (facultatif)<input type="date" id="sd" value="${x.dlc || ''}"></label>
    <h2>Valeurs nutritionnelles</h2>
    <div class="macros-box" id="smac"></div>
    <div id="serr" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="save">Enregistrer</button>
    <button class="btn danger block" id="del">Retirer du stock</button>`);
  const drawMacros = () => {
    const g = parseNumber($('#sg').value);
    $('#smac').innerHTML = macroTable(f.per100, g > 0 ? g : null);
  };
  $('#sg').addEventListener('input', drawMacros); drawMacros();
  $('#save').addEventListener('click', async () => {
    const g = parseNumber($('#sg').value);
    if (!(g >= 0)) { $('#serr').textContent = 'Quantité invalide.'; return; }
    x.grams = g; x.zone = $('#sz').value; x.dlc = $('#sd').value || null;
    if (g === 0) state.stock = state.stock.filter((s) => s.id !== id);
    await persist(); closeSheet(); render();
  });
  $('#del').addEventListener('click', async () => {
    const r = removeStockLine(state, id); if (!r) return;
    await persist(); closeSheet(); render(); toast('Retiré du stock', 'remove', async () => { r.undo(); await persist(); render(); });
  });
}

/** Mode courses : on ajoute les produits un par un sans fermer la feuille. */
export function sheetCourses(zone = 'frigo', picked = null) {
  if (picked) {
    const f = foodById(picked);
    const presets = [...f.portions.map((p) => p.grams), 250, 500, 1000, 2500].filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
    openSheet(`
      <header><h3>${esc(f.name)}</h3><button class="icon-btn" data-action="courses-back" data-zone="${zone}">Retour</button></header>
      <div class="small muted">En stock : ${fmt(stockOf(state.stock, f.id))} g</div>
      <label>Quantité achetée (g)<input type="text" inputmode="decimal" id="cg" value="" placeholder="ex. 2500" autocomplete="off"></label>
      <div class="chips">${presets.map((v) => `<button type="button" class="chip" data-g="${v}">${fmt(v)} g</button>`).join('')}</div>
      <div class="grid2">
        <label>Emplacement<select id="cz">${ZONES.map((z) => `<option value="${z.id}" ${z.id === zone ? 'selected' : ''}>${z.label}</option>`).join('')}</select></label>
        <label>DLC (facultatif)<input type="date" id="cd"></label>
      </div>
      <div id="cerr" class="small" style="color:var(--danger)"></div>
      <button class="btn primary block" id="confirm">Ajouter au stock</button>`);
    document.querySelectorAll('.chip[data-g]').forEach((c) => c.addEventListener('click', () => { $('#cg').value = c.dataset.g; }));
    $('#confirm').addEventListener('click', async () => {
      const g = parseNumber($('#cg').value);
      if (!(g > 0)) { $('#cerr').textContent = 'Indique une quantité en grammes.'; return; }
      const z = $('#cz').value;
      addStock(state.stock, { foodId: f.id, grams: g, zone: z, dlc: $('#cd').value || null });
      await persist(); render(); toast(`Ajouté : ${f.name} ${fmt(g)} g`);
      sheetCourses(z);
    });
    return;
  }
  openSheet(`
    <header><h3>Courses</h3><button class="icon-btn" data-action="close">Terminé</button></header>
    <div class="search-row">
      <input type="search" id="cq" placeholder="Rechercher un produit…" aria-label="Rechercher un produit" autocomplete="off">
      <button type="button" class="scan-btn" data-action="scan" data-mode="courses" data-zone="${zone}" aria-label="Scanner un code-barres">${svgIco(SCAN_ICO, 24)}</button>
    </div>
    <div class="search-hide" id="cfilters"></div>
    <div class="list tight" id="clist"></div>
    <button class="btn block search-hide" data-action="food-new-courses" data-zone="${zone}">+ Nouvel aliment</button>`);
  const input = $('#cq'), list = $('#clist'), filters = $('#cfilters');
  const draw = () => {
    filters.innerHTML = groupChips(coursesGroup);
    list.innerHTML = filterGroup(searchFoods(state.foods, input.value), coursesGroup).map((f) => {
      const st = stockOf(state.stock, f.id), attrs = `data-action="courses-pick" data-id="${esc(f.id)}" data-zone="${zone}"`;
      return foodLine(f, f.per100, { attrs, extra: st > 0 ? `<em class="has">${fmt(st)} g</em>` : '', button: addButton(attrs, `Ajouter ${f.name} au stock`) });
    }).join('') || '<div class="item"><span class="sub">Aucun résultat</span></div>';
  };
  filters.addEventListener('click', (e) => { const b = e.target.closest('[data-group]'); if (b) { coursesGroup = b.dataset.group; draw(); } });
  input.addEventListener('input', draw); draw();
  searchMode(input);
}
