// Écran Frigo : stock, courses, idées de repas.
import {
  MACROS, ZONES, addStock, daysLeft, deductStock, macrosFor, mealOfHour, parseNumber, remaining, removeStockLine,
  searchFoods, stockOf, suggestMeals, todayISO, totals, uid,
} from '../logic.js';
import { $, closeSheet, esc, fmt, openSheet, searchMode, toast, view } from './dom.js';
import { markNew } from './journal.js';
import { render } from './router.js';
import { foodById, persist, state, zoneOf } from './store.js';

function dlcPill(dlc) {
  const d = daysLeft(dlc, todayISO());
  if (d == null) return '';
  if (d < 0) return '<span class="pill red">DLC dépassée</span>';
  if (d <= 2) return `<span class="pill warn">DLC ${d === 0 ? "aujourd'hui" : 'dans ' + d + ' j'}</span>`;
  return `<span class="pill">DLC ${new Date(dlc + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>`;
}

export function renderStock() {
  const items = state.stock.map((x) => ({ ...x, food: foodById(x.foodId) })).filter((x) => x.food);
  const soon = items.filter((x) => { const d = daysLeft(x.dlc, todayISO()); return d != null && d <= 2; })
    .sort((a, b) => a.dlc.localeCompare(b.dlc));
  const zones = ZONES.map((z) => {
    const list = items.filter((x) => x.zone === z.id).sort((a, b) => a.food.name.localeCompare(b.food.name, 'fr'));
    if (!list.length) return '';
    return `<h2>${z.label}</h2><div class="list">${list.map((x) => `
      <button type="button" class="item" data-action="stock-edit" data-id="${esc(x.id)}">
        <span>${esc(x.food.name)}<br><span class="sub">${fmt(x.grams)} g${x.food.per100.kcal != null ? ' · ' + Math.round(x.food.per100.kcal * x.grams / 100) + ' kcal en stock' : ''}</span></span>
        ${dlcPill(x.dlc)}
      </button>`).join('')}</div>`;
  }).join('');
  view.innerHTML = `
    <div class="row between"><h1>Frigo</h1><button class="btn primary" data-action="courses">+ Courses</button></div>
    ${soon.length ? `<div class="alert ${soon.some((x) => daysLeft(x.dlc, todayISO()) < 0) ? 'red' : ''}">À consommer vite : ${soon.map((x) => esc(x.food.name)).join(', ')}</div>` : ''}
    ${zones || '<div class="card muted" style="margin-top:16px">Ton stock est vide. Touche « + Courses » pour ajouter ce que tu viens d\'acheter.</div>'}
    ${ideasHTML()}
    <p class="small muted" style="margin-top:18px">Quand tu ajoutes un repas, la quantité est retirée du stock automatiquement (frigo d'abord, puis placard et congélateur).</p>`;
}

let ideas = [];

function ideasHTML() {
  const entries = state.entries.filter((e) => e.date === todayISO());
  const left = remaining(state.settings.kcal, entries);
  const protLeft = Math.round(state.settings.prot - totals(entries).prot);
  ideas = suggestMeals(state.stock, state.foods, left, protLeft);
  if (!ideas.length) return left < 150 ? '' : '<p class="small muted" style="margin-top:16px">Pas d\'idée de repas : ajoute des aliments avec leurs kcal au stock.</p>';
  return `<h2>Idées de repas</h2><div class="small muted" style="margin:-2px 6px 4px">Il te reste ${left} kcal et ${Math.max(0, protLeft)} g de protéines aujourd'hui.</div>
    ${ideas.map((m, i) => `<div class="card" style="margin-top:10px">
      <div>${m.items.map((c) => `${esc(c.food.name)} ${fmt(c.grams)} g`).join(' + ')}</div>
      <div class="small muted" style="margin:4px 0 10px">${m.kcal} kcal · ${fmt(m.prot)} g prot</div>
      <button class="btn block" data-action="idea-add" data-i="${i}">Ajouter à mon journal</button></div>`).join('')}`;
}

export async function logIdea(i) {
  const m = ideas[i]; if (!m) return;
  const meal = mealOfHour(new Date().getHours());
  for (const c of m.items) {
    const zone = zoneOf(c.food.id);
    const d = deductStock(state.stock, c.food.id, c.grams);
    state.entries.push({ id: uid(), date: todayISO(), meal, foodId: c.food.id, label: c.food.name, grams: c.grams, deducted: d.deducted, zone, ...c.m });
  }
  markNew(); await persist(); render(); toast('Ajouté au journal · retiré du stock');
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
    <details class="macros-box">
      <summary>Valeurs nutritionnelles</summary>
      <div id="smac"></div>
    </details>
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
    <div class="stack search-hide">
      <div class="small muted">Choisis un produit, indique la quantité, et enchaîne.</div>
      <button class="btn primary block" data-action="scan" data-mode="courses" data-zone="${zone}">Scanner un code-barres</button>
      <button class="btn block" data-action="food-new-courses" data-zone="${zone}">+ Nouvel aliment</button>
    </div>
    <input type="search" id="cq" placeholder="Rechercher un produit…" aria-label="Rechercher un produit" autocomplete="off">
    <div class="list" id="clist"></div>`);
  const input = $('#cq'), list = $('#clist');
  const draw = () => {
    list.innerHTML = searchFoods(state.foods, input.value).map((f) => `
      <button type="button" class="item" data-action="courses-pick" data-id="${esc(f.id)}" data-zone="${zone}">
        <span>${esc(f.name)}<br><span class="sub">${fmt(stockOf(state.stock, f.id))} g en stock</span></span>
      </button>`).join('') || '<div class="item"><span class="sub">Aucun résultat</span></div>';
  };
  input.addEventListener('input', draw); draw();
  searchMode(input);
}
