// Écran Journal.
import {
  DAY_START_HOUR, MACROS, MEALS, addStock, dayStatus, deductStock, fmtKg, macrosFor, parseNumber, partialMacros,
  remaining, removeBodyRow, removeEntry, shiftWeek, todayISO, totals, upsertBody, weekOf,
} from '../logic.js';
import { $, chevIco, closeSheet, dateLabel, esc, fmt, openSheet, reduceMotion, svgIco, toast, view } from './dom.js';
import { cheerHTML } from './motivation.js';
import { render } from './router.js';
import { date, foodById, latestWeight, ls, persist, setDate, state } from './store.js';
import { syncActive } from './synchro.js';

/** Rappel d'export, repoussable : remplace l'ancien message qui recouvrait la liste des repas. */
function exportNagHTML() {
  const last = localStorage.getItem('lastExport');
  const due = state.entries.length > 20 && (!last || Date.now() - new Date(last) > 14 * 864e5);
  if (!due || syncActive() || Date.now() < (ls.get('exportNagUntil') || 0)) return '';
  return `<div class="alert nag"><span>Pense à exporter tes données : elles ne sont que sur ce téléphone.</span>
    <div class="row"><button class="btn" data-action="goto-settings">Exporter</button><button class="icon-btn" data-action="nag-later">Plus tard</button></div></div>`;
}

export function renderToday() {
  const entries = state.entries.filter((e) => e.date === date);
  const t = totals(entries);
  const left = remaining(state.settings.kcal, entries);
  const pct = Math.min(100, Math.round((t.kcal / state.settings.kcal) * 100));
  const plusIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const meals = MEALS.map((m) => {
    const list = entries.filter((e) => e.meal === m.id);
    const mt = totals(list);
    return `
      <section class="card meal">
        <div class="meal-head"><h2>${m.label}</h2><span>${list.length ? `${mt.kcal} kcal · ${fmt(mt.prot)} g prot` : ''}</span>
          ${list.some((e) => e.foodId) ? `<button type="button" class="star-btn" data-action="save-meal" data-meal="${m.id}" aria-label="Enregistrer ce repas">${svgIco(STAR, 19)}</button>` : ''}
          <button type="button" class="meal-add" data-action="add" data-meal="${m.id}" aria-label="Ajouter au repas : ${m.label}">${svgIco('<path d="M12 5v14M5 12h14"/>', 22)}</button></div>
        ${list.map((e) => `
          <button type="button" class="item ${e.id === lastAddedId ? 'new' : ''}" data-action="entry-menu" data-id="${esc(e.id)}">
            <span class="grow">${esc(e.label)}<br><span class="sub">${e.grams ? fmt(e.grams) + ' g · ' : ''}${fmt(e.prot)} g prot</span></span>
            <b class="kcal">${e.kcal} kcal</b>${chevIco}
          </button>`).join('')}
      </section>`;
  }).join('');
  const isPast = date < todayISO();
  const st = dayStatus(t.kcal, state.settings.kcal, isPast);
  const stText = { empty: 'Journée vide', ok: 'Dans ton budget', low: 'Un peu bas pour la journée', high: 'Légèrement au-dessus', over: 'Nettement au-dessus' }[st];
  const dayNames = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
  const week = weekOf(date).map((iso, i) => {
    const k = totals(state.entries.filter((e) => e.date === iso)).kcal;
    const s2 = dayStatus(k, state.settings.kcal, iso < todayISO());
    return `<button type="button" class="day s-${s2}" data-action="goto" data-date="${iso}" aria-pressed="${iso === date}" ${iso === todayISO() ? 'aria-current="date"' : ''} aria-label="${dateLabel(iso)}" ${iso > todayISO() && !k ? 'disabled' : ''}>${dayNames[i]}<b>${Number(iso.slice(8))}</b><i></i></button>`;
  }).join('');
  const C = 2 * Math.PI * 42;
  const ringTarget = C * (1 - Math.min(1, t.kcal / state.settings.kcal));
  const partial = partialMacros(entries);
  const protPct = Math.min(100, Math.round((t.prot / state.settings.prot) * 100));
  const macro = (cls, name, val) => `<div class="mc ${cls}"><span>${name}</span><b>${val}</b></div>`;
  view.innerHTML = `
    <div class="row between">
      <h1>Journal</h1>
      <button class="icon-btn" data-action="today-btn" ${date === todayISO() ? 'hidden' : ''}>Aujourd'hui</button>
    </div>
    <div class="week-bar">
      <span class="muted small">${esc(dateLabel(date))}</span>
      <button type="button" class="icon-btn" data-action="week-nav" data-dir="-1" aria-label="Semaine précédente">${chevron('M15 6l-6 6 6 6')}</button>
      <button type="button" class="icon-btn" data-action="week-nav" data-dir="1" aria-label="Semaine suivante" ${weekOf(date).includes(todayISO()) ? 'disabled' : ''}>${chevron('M9 6l6 6-6 6')}</button>
    </div>
    <div class="week">${week}</div>
    ${weighInHTML()}
    <div class="card summary s-${st}">
      <div class="sum-top">
        <div class="ring" role="img" aria-label="${t.kcal} kcal sur ${state.settings.kcal}">
          <svg viewBox="0 0 104 104"><circle class="ring-bg" cx="52" cy="52" r="42"/><circle class="ring-fg" id="ring" cx="52" cy="52" r="42" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-target="${ringTarget}"/></svg>
          <div class="ring-num"><span class="big" id="kcal-num" data-to="${Math.abs(left)}">${Math.abs(left)}</span><span class="small muted">${left >= 0 ? 'restantes' : 'en trop'}</span></div>
        </div>
        <div class="sum-side">
          <div class="kv"><span>Mangées</span><b>${t.kcal} kcal</b></div>
          <div class="kv"><span>Budget</span><b>${state.settings.kcal} kcal</b></div>
          <div class="kv"><span>Protéines</span><b>${fmt(t.prot)} / ${state.settings.prot} g</b></div>
          <div class="bar prot"><i style="width:${protPct}%"></i></div>
          <span class="status">${stText}</span>
        </div>
      </div>
      <div class="mcs three">
        ${macro('carb', 'Glucides', `${fmt(t.carbs)} g`)}
        ${macro('fat', 'Lipides', `${fmt(t.fat)} g`)}
        ${macro('fib', 'Fibres', `${fmt(t.fiber)} <small>/ 30 g</small>`)}
      </div>
      ${partial ? '<div class="small muted">Glucides, lipides et fibres partiels : certaines saisies ne les précisent pas.</div>' : ''}
    </div>
    ${date === todayISO() ? cheerHTML() : ''}
    ${exportNagHTML()}
    ${isPast && !entries.length ? `<div class="card stack"><div class="small muted">Aucune saisie ce jour-là : il ne compte pas dans tes moyennes. Une estimation vaut mieux qu'un trou.</div><button class="btn block" data-action="quick-missed">Noter une estimation</button></div>` : ''}
    ${meals}`;
  bindWeekSwipe();
  $('#weigh-in')?.addEventListener('submit', (e) => { e.preventDefault(); saveWeighIn(); });
  animateHero(left, C, ringTarget);
}

/** Pesée du matin, tant que celle d'aujourd'hui n'est pas notée. */
function weighInHTML() {
  if (date !== todayISO() || new Date().getHours() < DAY_START_HOUR || state.body.some((b) => b.date === date && b.weight != null)) return '';
  const last = latestWeight();
  return `<form class="weigh-in" id="weigh-in">
    <label for="wi">Poids ce matin</label>
    <input type="text" inputmode="decimal" id="wi" placeholder="${last == null ? 'kg' : fmtKg(last)}" autocomplete="off" aria-describedby="wi-err">
    <button type="button" class="btn" data-action="weigh-in">Noter</button>
    <div id="wi-err" class="small" role="alert"></div></form>`;
}

export async function saveWeighIn() {
  const w = parseNumber($('#wi').value), today = todayISO();
  if (w == null || Number.isNaN(w)) { $('#wi-err').textContent = 'Indique ton poids en kg, par exemple 79,4.'; return; }
  if (w < 30 || w > 300) { $('#wi-err').textContent = 'Valeur peu plausible : vérifie la saisie.'; return; }
  const row = upsertBody(state.body, { date: today, weight: w });
  await persist(); render();
  toast(`${fmtKg(w)} kg noté`, 'success', async () => {
    if (row.waist == null) removeBodyRow(state, row.id); else row.weight = null;
    await persist(); render();
  });
}

const STAR = '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>';
const chevron = (d) => svgIco(`<path d="${d}"/>`, 20);

/** Glisser la rangée des jours change de semaine. */
function bindWeekSwipe() {
  const el = $('.week');
  let x0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const dx = x0 == null ? 0 : e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 50 || (dx < 0 && weekOf(date).includes(todayISO()))) return;
    e.preventDefault();
    setDate(shiftWeek(date, dx > 0 ? -1 : 1, todayISO())); render();
  });
}

let lastLeft = null, lastAddedId = null;

export function markNew() { lastAddedId = state.entries[state.entries.length - 1]?.id || null; setTimeout(() => { lastAddedId = null; }, 1600); }

function animateHero(left, C, target) {
  const ring = $('#ring'), num = $('#kcal-num');
  if (!ring || !num) return;
  if (reduceMotion()) { ring.style.strokeDashoffset = target; lastLeft = Math.abs(left); return; }
  requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.strokeDashoffset = target; }));
  const from = lastLeft ?? 0, to = Math.abs(left);
  lastLeft = to;
  if (from === to) return;
  const t0 = performance.now(), dur = 900;
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    num.textContent = Math.round(from + (to - from) * e);
    if (k < 1 && document.body.contains(num)) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function sheetEntryMenu(id) {
  const e = state.entries.find((x) => x.id === id); if (!e) return;
  openSheet(`
    <header><h3>${esc(e.label)}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <div class="muted">${e.grams ? fmt(e.grams) + ' g · ' : ''}${e.kcal} kcal · ${fmt(e.prot)} g prot</div>
    ${e.foodId && e.grams > 0 ? `
      <label>Quantité (g)<input type="text" inputmode="decimal" id="eg" value="${String(e.grams).replace('.', ',')}" autocomplete="off"></label>
      <div class="row between"><b id="epreview"></b></div>
      <div id="eerr" class="small" style="color:var(--danger)"></div>
      <button class="btn primary block" id="esave">Enregistrer la quantité</button>` : ''}
    <label>Déplacer vers
      <select id="mv">${MEALS.map((m) => `<option value="${m.id}" ${m.id === e.meal ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
    </label>
    ${e.foodId ? '' : '<button class="btn block" data-action="quick-edit" data-id="' + esc(e.id) + '">Modifier</button>'}
    <button class="btn danger block" id="del">Supprimer</button>`);
  if (e.foodId && e.grams > 0) {
    const food = foodById(e.foodId);
    const macrosAt = (g) => (food ? macrosFor(food.per100, g) : Object.fromEntries(MACROS.map((k) => [k, k === 'kcal' ? Math.round((e[k] * g) / e.grams) : Math.round(((e[k] * g) / e.grams) * 10) / 10])));
    const eg = $('#eg'), prev = $('#epreview');
    const upd = () => {
      const g = parseNumber(eg.value);
      if (!(g > 0)) { prev.textContent = 'Quantité invalide'; return null; }
      const m = macrosAt(g);
      prev.textContent = `${m.kcal} kcal · ${fmt(m.prot)} g prot`;
      return { g, m };
    };
    eg.addEventListener('input', upd); upd();
    $('#esave').addEventListener('click', async () => {
      const r = upd(); if (!r) { $('#eerr').textContent = 'Indique une quantité en grammes.'; return; }
      const diff = Math.round((r.g - e.grams) * 10) / 10;
      if (e.deducted > 0 && food) {
        if (diff < 0) {
          const back = Math.min(e.deducted, -diff);
          addStock(state.stock, { foodId: e.foodId, grams: back, zone: e.zone || 'frigo' });
          e.deducted = Math.round((e.deducted - back) * 10) / 10;
        } else if (diff > 0) {
          e.deducted = Math.round((e.deducted + deductStock(state.stock, e.foodId, diff).deducted) * 10) / 10;
        }
      }
      Object.assign(e, r.m, { grams: r.g });
      await persist(); closeSheet(); render(); toast('Quantité modifiée');
    });
  }
  $('#mv').addEventListener('change', async () => { e.meal = $('#mv').value; await persist(); closeSheet(); render(); });
  $('#del').addEventListener('click', async () => {
    const r = removeEntry(state, id); if (!r) return;
    await persist(); closeSheet(); render();
    toast(r.returned ? `Supprimé · ${fmt(r.returned)} g remis en stock` : 'Supprimé', 'remove', async () => { r.undo(); await persist(); render(); });
  });
}
