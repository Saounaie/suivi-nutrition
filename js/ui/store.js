// État partagé de l'appli (données, onglet, jour affiché) et enregistrement.
import { logicalDay, todayISO } from '../logic.js';
import { setSoundEnabled } from '../sound.js';
import { saveState } from '../store.js';
import { dateLabel, toast } from './dom.js';
import { checkProgress } from './motivation.js';
import { scheduleSync } from './synchro.js';

export let state;
export const setState = (v) => { state = v; };
export let tab = 'today';
export const setTab = (v) => { tab = v; };
export let date = todayISO();
export const setDate = (v) => { date = v; };
let seenDay = logicalDay();
export const dayChanged = () => logicalDay() !== seenDay;
/** Nouvelle journée depuis la dernière vérification (appli restée en mémoire) : revient à aujourd'hui. Renvoie true si c'est le cas. */
export function rollOver() {
  if (!dayChanged()) return false;
  seenDay = logicalDay();
  date = todayISO();
  return true;
}
/** Rappel du jour visé dans les feuilles d'ajout, quand ce n'est pas aujourd'hui. */
export const dayNote = () => (date === todayISO() ? '' : `<div class="day-note">Pour le ${dateLabel(date)}</div>`);
export const foodById = (id) => state.foods.find((f) => f.id === id);

export async function persist() {
  const ok = await saveState(state);
  if (!ok) toast("Enregistrement impossible : exporte tes données.", 'error');
  scheduleSync();
  setTimeout(checkProgress, 350);
}

export function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
  setSoundEnabled(state.settings.sounds !== false);
}

export const ls = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* ignore */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } },
};

export const latestWeight = () => [...state.body].reverse().find((b) => b.weight != null)?.weight ?? null;
/** Emplacement d'où un aliment sera retiré en premier (frigo, puis placard, puis congélateur). */
const ZONE_RANK = { frigo: 0, placard: 1, congel: 2 };
export const zoneOf = (foodId) => state.stock.filter((x) => x.foodId === foodId).sort((a, b) => ZONE_RANK[a.zone] - ZONE_RANK[b.zone])[0]?.zone || 'frigo';
