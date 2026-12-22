// Trophées et petits encouragements.
import { todayISO, totals } from '../logic.js';
import { TROPHIES, computeStats, pickMessage, seedOf, situation, unlockedTrophies } from '../motivation.js';
import { sfx } from '../sound.js';
import { saveState } from '../store.js';
import { $, esc, plural, reduceMotion, sheet, toast } from './dom.js';
import { state } from './store.js';
import { scheduleSync } from './synchro.js';

const tone = () => state.settings.tone || 'mix';
export const msg = (key, seedStr, vars) => pickMessage(key, seedOf(seedStr), tone(), vars);
const announced = new Set();
let pendingPop = [];

export function markDayAnnounced() {
  const today = todayISO();
  if (totals(state.entries.filter((e) => e.date === today)).prot >= state.settings.prot) announced.add(`${today}:prot`);
}

/** Débloque les nouveaux trophées (une seule fois chacun) et félicite pour l'objectif de protéines du jour. */
export async function checkProgress() {
  const today = todayISO();
  state.trophies = state.trophies || {};
  const fresh = unlockedTrophies(computeStats(state, today)).filter((id) => !(id in state.trophies));
  if (fresh.length) {
    for (const id of fresh) state.trophies[id] = today;
    await saveState(state); scheduleSync();
    pendingPop.push(...fresh);
  }
  const key = `${today}:prot`;
  const protHit = !announced.has(key) && totals(state.entries.filter((e) => e.date === today)).prot >= state.settings.prot;
  if (protHit) announced.add(key);
  if (pendingPop.length) showPop();
  else if (protHit) toast(msg('protGoal', key), 'goal');
}

export function showPop() {
  if (sheet.open || document.body.classList.contains('wz-open') || !pendingPop.length) return;
  const ids = [...new Set(pendingPop)]; pendingPop = [];
  const list = ids.map((id) => TROPHIES.find((t) => t.id === id)).filter(Boolean);
  if (!list.length) return;
  const el = $('#trophy-pop');
  const names = list.length <= 2 ? list.map((t) => esc(t.name)).join(' · ') : 'Grâce à ton historique';
  el.innerHTML = `<div class="pop-card"><div class="pop-icon">${list.length === 1 ? list[0].icon : '🏆'}</div>
    <div><b>${list.length === 1 ? 'Trophée débloqué !' : `${list.length} trophées débloqués !`}</b><span>${names}</span></div>
    ${list.length > 1 ? '<button type="button" class="pop-btn" data-action="open-trophies">Voir</button>' : ''}</div>`;
  if (!reduceMotion()) {
    const colors = ['#6ee7a8', '#ffb454', '#6aa8ff', '#b79cff', '#f2d56b', '#ff7a7a'];
    el.insertAdjacentHTML('beforeend', Array.from({ length: 28 }, (_, i) =>
      `<i class="confetti" style="--x:${Math.round((Math.random() - .5) * 320)}px;--r:${Math.round(Math.random() * 720 - 360)}deg;--d:${(1.4 + Math.random() * 1.2).toFixed(2)}s;--w:${(Math.random() * .25).toFixed(2)}s;background:${colors[i % colors.length]}"></i>`).join(''));
  }
  el.classList.add('show');
  sfx.goal();
  clearTimeout(showPop.h);
  showPop.h = setTimeout(() => el.classList.remove('show'), 4600);
}

$('#trophy-pop').addEventListener('click', () => $('#trophy-pop').classList.remove('show'));

sheet.addEventListener('close', () => setTimeout(showPop, 250));

/** Messages et séries du jour, affichés en haut du journal. */
export function cheerHTML() {
  const today = todayISO();
  const st = computeStats(state, today);
  const entries = state.entries.filter((e) => e.date === today);
  const t = totals(entries);
  const sit = situation({ hour: new Date().getHours(), count: entries.length, kcal: t.kcal, budget: state.settings.kcal, prot: t.prot, protGoal: state.settings.prot, streak: st.log.current, daysAway: st.daysAway });
  const text = msg(sit.key, `${today}:${sit.key}`, sit.vars);
  const chips = [
    st.log.current >= 1 ? `<span class="streak-chip">🔥 ${plural(st.log.current, 'jour')} de suivi</span>` : '',
    st.budget.current >= 1 ? `<span class="streak-chip">🎯 ${plural(st.budget.current, 'jour')} dans le budget</span>` : '',
    st.log.current >= 2 ? `<span class="streak-chip dim" title="Un jour raté par semaine ne casse pas ta série">🃏 ${st.log.jokerLeft ? 'Joker dispo' : 'Joker pris'}</span>` : '',
  ].join('');
  return `<div class="cheer"><p>${esc(text)}</p>${chips ? `<div class="streaks">${chips}</div>` : ''}</div>`;
}
