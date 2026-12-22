// État partagé de l'appli (données, onglet, jour affiché) et enregistrement.
import { todayISO } from '../logic.js';
import { setSoundEnabled } from '../sound.js';
import { saveState } from '../store.js';
import { toast } from './dom.js';
import { checkProgress } from './motivation.js';
import { scheduleSync } from './synchro.js';

export let state;
export const setState = (v) => { state = v; };
export let tab = 'today';
export const setTab = (v) => { tab = v; };
export let date = todayISO();
export const setDate = (v) => { date = v; };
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
