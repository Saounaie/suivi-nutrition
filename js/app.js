// Point d'entrée : actions des boutons, mises à jour, démarrage.
import { mealOfHour, reconcileEntries, shiftWeek, todayISO } from './logic.js';
import { sfx } from './sound.js';
import { askPersistent, loadState } from './store.js';
import { copyPrevious, sheetAdd, sheetQuantity, sheetQuick } from './ui/add.js';
import { $, closeSheet, dateLabel, sheet, toast } from './ui/dom.js';
import { seedCleanable, setFoodsView, sheetFood } from './ui/foods.js';
import { sheetCourses, sheetStockItem } from './ui/fridge.js';
import { saveWeighIn, sheetEntryMenu } from './ui/journal.js';
import { sheetMealEdit, sheetSaveMeal, sheetSavedMeal, sheetSavedMeals } from './ui/meals.js';
import { checkProgress, markDayAnnounced } from './ui/motivation.js';
import { openWizard } from './ui/profile.js';
import { render } from './ui/router.js';
import { sheetScan } from './ui/scan.js';
import { backfillPhotos } from './ui/photos.js';
import { onExport } from './ui/settings.js';
import { applyTheme, date, dayChanged, ls, persist, rollOver, setDate, setState, setTab, state } from './ui/store.js';
import { doSync } from './ui/synchro.js';
import { setChartDays, setShowAllTrophies, sheetBody, sheetGoal, sheetMeasure, sheetTrophy, showAllTrophies } from './ui/track.js';

document.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('#tabs button');
  if (tabBtn) { sfx.tap(); setTab(tabBtn.dataset.tab); render(true); window.scrollTo(0, 0); return; }
  if (e.target.closest('.day, .chip')) sfx.tap();
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action, id = el.dataset.id, meal = el.dataset.meal || mealOfHour(new Date().getHours());
  const actions = {
    goto: () => { setDate(el.dataset.date); render(true); },
    'week-nav': () => { setDate(shiftWeek(date, Number(el.dataset.dir), todayISO())); render(); },
    'today-btn': () => { setDate(todayISO()); render(true); },
    add: () => sheetAdd(meal),
    close: closeSheet,
    pick: () => sheetQuantity(id, meal),
    quick: () => sheetQuick(meal),
    'quick-missed': () => sheetQuick('diner', null, 'Jour non suivi (estimation)'),
    'quick-edit': () => sheetQuick(null, state.entries.find((x) => x.id === id)),
    'entry-menu': () => sheetEntryMenu(id),
    'food-new': () => sheetFood(null),
    'food-new-from-add': () => sheetFood(null, meal, null, { name: el.dataset.name || '' }),
    'food-edit': () => sheetFood(id),
    export: onExport,
    'body-edit': () => sheetBody(id),
    'weigh-in': () => saveWeighIn(),
    goal: sheetGoal,
    'body-new': sheetMeasure,
    trophy: () => sheetTrophy(id),
    wizard: () => openWizard(),
    'save-meal': () => sheetSaveMeal(el.dataset.meal),
    'saved-meals': () => sheetSavedMeals(meal),
    // Depuis le Frigo, « faisable maintenant » vise toujours aujourd'hui.
    'saved-open': () => { if (el.dataset.from === 'stock') setDate(todayISO()); sheetSavedMeal(id, meal); },
    'foods-view': () => { setFoodsView(el.dataset.v); render(); },
    'meal-new': () => sheetMealEdit(null),
    'meal-edit': () => sheetMealEdit(id, el.dataset.from === 'add' ? meal : null),
    'copy-prev': () => copyPrevious(meal),
    'chart-range': () => { setChartDays(Number(el.dataset.days)); render(); },
    'trophies-toggle': () => { setShowAllTrophies(!showAllTrophies); render(); if (showAllTrophies) $('#trophies-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    'open-trophies': () => { setTab('track'); setShowAllTrophies(false); render(true); window.scrollTo(0, 0); },
    'goto-settings': () => { setTab('settings'); render(true); window.scrollTo(0, 0); },
    'nag-later': () => { ls.set('exportNagUntil', Date.now() + 3 * 864e5); render(); },
    'waist-later': () => { ls.set('waistNagUntil', Date.now() + 7 * 864e5); render(); },
    'clean-seed': async () => {
      const del = seedCleanable();
      if (!del.length || !confirm(`Supprimer ${del.length} aliments d'exemple jamais utilisés ?`)) return;
      state.foods = state.foods.filter((f) => !del.includes(f));
      await persist(); render(); toast(`${del.length} aliments supprimés`, 'remove');
    },
    scan: () => sheetScan(el.dataset.mode, meal, el.dataset.zone || 'frigo'),
    'stock-edit': () => sheetStockItem(id),
    courses: () => sheetCourses(),
    'courses-pick': () => sheetCourses(el.dataset.zone, id),
    'courses-back': () => sheetCourses(el.dataset.zone),
    'food-new-courses': () => sheetFood(null, null, el.dataset.zone),
  };
  actions[a]?.();
});

function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloadWanted = false;
  const reload = () => { if (sheet.open) reloadWanted = true; else location.reload(); };
  sheet.addEventListener('close', () => { if (reloadWanted) location.reload(); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) reload(); });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    reg.update().catch(() => {});
  }).catch(() => {});
}

/** Au retour dans l'appli un autre jour : affiche aujourd'hui. Une feuille ouverte garde son jour jusqu'à sa fermeture. */
function watchDay() {
  const check = () => {
    if (document.visibilityState !== 'visible') return;
    if (sheet.open) { if (dayChanged()) toast(`Saisie en cours : ${dateLabel(date)}`, null); return; }
    if (rollOver()) { render(); window.scrollTo(0, 0); }
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  window.addEventListener('focus', check);
  sheet.addEventListener('close', check);
}

async function init() {
  setState(await loadState());
  if (reconcileEntries(state.entries, state.foods)) await persist();
  applyTheme();
  markDayAnnounced();
  render(true);
  if (!state.settings.onboarded) openWizard({ first: true });
  setTimeout(checkProgress, 900);
  askPersistent();
  if (ls.get('syncDirty')) doSync();
  watchUpdates();
  watchDay();
  setTimeout(backfillPhotos, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') backfillPhotos(); });
}

init();
