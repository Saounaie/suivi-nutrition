// Écran Suivi : mesures, courbe, objectif, trophées.
import {
  daysSinceMeasure, editBody, fmtKg, movingAverage, nearestIndex, parseNumber, removeBodyRow, shiftDate, todayISO,
  upsertBody, weekOf, weekStats,
} from '../logic.js';
import { TROPHIES, TROPHY_GROUPS, computeStats, goalEta, goalKey, levelOf, trophyProgress, weekRecap } from '../motivation.js';
import { $, closeSheet, esc, fmt, openSheet, toast, view } from './dom.js';
import { msg } from './motivation.js';
import { render } from './router.js';
import { ls, persist, state } from './store.js';

let chartDays = 90;
export let showAllTrophies = false;
export const setChartDays = (v) => { chartDays = v; };
export const setShowAllTrophies = (v) => { showAllTrophies = v; };

function chartSVG(points, goal = null) {
  const pts = chartDays ? points.filter((p) => p.date >= shiftDate(todayISO(), -chartDays)) : points;
  if (pts.length < 2) return `<p class="muted small" style="margin:8px 0 0">${points.length < 2 ? 'La courbe apparaît dès la deuxième pesée.' : 'Pas assez de pesées sur cette période.'}</p>`;
  const avg = movingAverage(pts, 7);
  const W = 340, H = 170, L = 34, R = 8, T = 10, B = 22;
  const vals = pts.map((p) => p.value).concat(avg.map((p) => p.value));
  const near = goal != null && goal >= Math.min(...vals) - 4 && goal <= Math.max(...vals) + 4;
  if (near) vals.push(goal);
  const lo = Math.floor((Math.min(...vals) - 0.3) * 2) / 2, hi = Math.ceil((Math.max(...vals) + 0.3) * 2) / 2;
  const t0 = new Date(pts[0].date + 'T12:00:00').getTime(), t1 = new Date(pts[pts.length - 1].date + 'T12:00:00').getTime();
  const x = (d) => L + ((new Date(d + 'T12:00:00').getTime() - t0) / Math.max(1, t1 - t0)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / Math.max(0.1, hi - lo)) * (H - T - B);
  const ticks = [lo, (lo + hi) / 2, hi];
  const fd = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de poids, de ${fmtKg(pts[0].value)} à ${fmtKg(pts[pts.length - 1].value)} kg">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${fmt(v)}</text>`).join('')}
    ${near ? `<line class="goal-line" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/><text class="goal-txt" x="${W - R}" y="${y(goal) - 4}" text-anchor="end">Objectif ${fmt(goal)}</text>` : ''}
    ${pts.map((p) => `<circle class="raw" cx="${x(p.date)}" cy="${y(p.value)}" r="2.5"/>`).join('')}
    <polyline class="avg" points="${avg.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')}"/>
    <text x="${L}" y="${H - 6}">${fd(pts[0].date)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${fd(pts[pts.length - 1].date)}</text>
    <g class="cursor" visibility="hidden"><line class="c-line" y1="${T}" y2="${H - B}"/><circle class="c-dot" r="5"/>
      <g class="c-tip"><rect rx="7" height="30"/><text class="c-kg" y="13" text-anchor="middle"></text><text class="c-date" y="25" text-anchor="middle"></text></g></g>
  </svg>`;
}

/** Points du graphique affiché (coordonnées SVG), utilisés par bindChart pour l'infobulle. */
let chartPoints = [];

function chartPointsOf(points) {
  const pts = chartDays ? points.filter((p) => p.date >= shiftDate(todayISO(), -chartDays)) : points;
  if (pts.length < 2) return [];
  const svg = $('svg.chart'); if (!svg) return [];
  // Les cercles sont dans le même ordre que pts.
  return [...svg.querySelectorAll('circle.raw')].map((c, i) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')), ...pts[i] }));
}

/** Toucher ou glisser sur le graphique : repère + infobulle (poids et date) du point le plus proche. */
function bindChart(points) {
  const svg = $('svg.chart'); if (!svg) return;
  chartPoints = chartPointsOf(points);
  if (!chartPoints.length) return;
  const W = 340, cur = svg.querySelector('.cursor'), xs = chartPoints.map((p) => p.x);
  let lastI = -1;
  const show = (ev) => {
    const r = svg.getBoundingClientRect();
    const i = nearestIndex(xs, ((ev.clientX - r.left) / r.width) * W);
    if (i < 0 || i === lastI) return;
    lastI = i;
    const p = chartPoints[i];
    cur.setAttribute('visibility', 'visible');
    cur.querySelector('.c-line').setAttribute('x1', p.x); cur.querySelector('.c-line').setAttribute('x2', p.x);
    cur.querySelector('.c-dot').setAttribute('cx', p.x); cur.querySelector('.c-dot').setAttribute('cy', p.y);
    const kg = `${fmtKg(p.value)} kg`, dt = new Date(p.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    const w = Math.max(kg.length * 7.5, dt.length * 5.6) + 16;
    const tx = Math.min(Math.max(p.x, 34 + w / 2), W - 8 - w / 2);
    // Infobulle au-dessus du point (sous le point s'il est tout en haut), pour ne pas être cachée par le doigt.
    const ty = p.y - 40 < 2 ? p.y + 10 : p.y - 40;
    const tip = cur.querySelector('.c-tip');
    tip.setAttribute('transform', `translate(${tx - w / 2},${ty})`);
    tip.querySelector('rect').setAttribute('width', w);
    tip.querySelector('.c-kg').setAttribute('x', w / 2); tip.querySelector('.c-kg').textContent = kg;
    tip.querySelector('.c-date').setAttribute('x', w / 2); tip.querySelector('.c-date').textContent = dt;
  };
  svg.addEventListener('pointerdown', (ev) => { lastI = -1; show(ev); });
  svg.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' || ev.buttons || ev.pressure > 0) show(ev); });
}

const unlockedIds = () => TROPHIES.filter((t) => t.id in (state.trophies || {})).map((t) => t.id);

function levelHTML() {
  const n = unlockedIds().length, lv = levelOf(n);
  return `<div class="card level" style="margin-top:14px">
    <div class="row between"><div><span class="small muted">Ton niveau</span><b class="lv-name">${esc(lv.name)}</b></div><span class="lv-rank">${lv.rank}</span></div>
    <div class="bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
    <div class="small muted">${n} / ${TROPHIES.length} trophées${lv.next ? ` · encore ${lv.next.need} pour « ${esc(lv.next.name)} »` : ' · niveau maximum atteint'}</div>
  </div>`;
}

function goalHTML(st) {
  const g = state.settings.goalWeight;
  if (!g) return `<h2>Objectif</h2><div class="card stack"><p class="small muted" style="margin:0">Fixe un poids cible : l'appli suit ta progression et t'encourage en chemin.</p><button class="btn primary block" data-action="goal">Définir mon objectif</button></div>`;
  const edit = '<button class="btn block" data-action="goal">Modifier l\'objectif</button>';
  if (st.startWeight == null || st.curAvg == null) return `<h2>Objectif</h2><div class="card stack"><div>Poids cible : <b>${fmtKg(g)} kg</b></div><div class="small muted">Enregistre une première pesée pour suivre ta progression.</div>${edit}</div>`;
  if (st.goal == null) return `<h2>Objectif</h2><div class="card stack"><div class="small warn">Ton poids cible (${fmtKg(g)} kg) doit être différent de ton poids de départ (${fmtKg(st.startWeight)} kg).</div>${edit}</div>`;
  const gain = g > st.startWeight;
  const left = Math.max(0, Math.round((gain ? g - st.curAvg : st.curAvg - g) * 10) / 10), pct = Math.round(st.goalFrac * 100);
  const text = msg(goalKey(st.goalFrac), `goal:${weekOf(todayISO())[0]}`, { left: fmt(left) });
  const eta = left > 0 ? goalEta(state.body.filter((b) => b.weight != null).map((b) => ({ date: b.date, value: b.weight })), g, todayISO()) : null;
  const etaTxt = eta ? `À ce rythme (${eta.perWeek > 0 ? '+' : ''}${fmt(eta.perWeek)} kg par semaine) : objectif vers le ${new Date(eta.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.` : '';
  return `<h2>Objectif</h2><div class="card stack">
    <div class="row between"><span class="small muted">Départ ${fmtKg(st.startWeight)} kg</span><b>${pct} %</b><span class="small muted">Cible ${fmtKg(g)} kg</span></div>
    <div class="bar goal"><i style="width:${pct}%"></i></div>
    <div>${esc(text)}</div>
    <div class="small muted">Poids actuel (moyenne 7 jours) : ${fmt(st.curAvg)} kg${left > 0 ? ` · reste ${fmt(left)} kg` : ''}</div>
    ${etaTxt ? `<div class="eta">🗓️ ${etaTxt}</div>` : ''}
    ${edit}</div>`;
}

function recapHTML() {
  const today = todayISO(), r = weekRecap(state, today);
  const lines = r.days ? [
    `<li><b>${r.protDays}</b> ${r.protDays > 1 ? 'jours' : 'jour'} avec l'objectif de protéines atteint</li>`,
    r.trend != null ? `<li>Poids (moyenne) : <b class="${r.trend <= 0 ? 'down' : 'up'}">${r.trend > 0 ? '+' : ''}${fmt(r.trend)} kg</b> en 7 jours</li>` : '',
  ].join('') : '';
  return `<h2>Ta semaine</h2><div class="card"><p class="recap-msg">${esc(msg(r.key, `${weekOf(today)[0]}:${r.key}`))}</p>${lines ? `<ul class="recap">${lines}</ul>` : ''}</div>`;
}

function trophyCard(t, st) {
  const done = t.id in (state.trophies || {}), p = trophyProgress(t, st);
  return `<button type="button" class="trophy ${done ? 'done' : 'locked'}" data-action="trophy" data-id="${t.id}">
      <span class="t-ico">${t.icon}</span><span class="t-name">${esc(t.name)}</span>
      ${done ? '<span class="t-ok">Débloqué</span>' : `<div class="bar"><i style="width:${Math.round((p.value / p.target) * 100)}%"></i></div>`}</button>`;
}

/** Les trophées : les 3 plus proches d'être débloqués par défaut, la vitrine complète sur demande. */
function trophiesHTML(st) {
  const have = state.trophies || {};
  const soon = TROPHIES.filter((t) => !(t.id in have) && !(t.id.startsWith('goal') && !state.settings.goalWeight))
    .map((t) => ({ t, r: trophyProgress(t, st).value / t.target }))
    .sort((a, b) => b.r - a.r).slice(0, 3).map((x) => x.t);
  const toggle = `<button class="btn block" style="margin-top:12px" data-action="trophies-toggle">${showAllTrophies ? 'Réduire' : `Voir tous les trophées (${unlockedIds().length} / ${TROPHIES.length})`}</button>`;
  if (!showAllTrophies) return `<h2 id="trophies-top">Prochains trophées</h2><div class="trophies">${soon.map((t) => trophyCard(t, st)).join('') || '<div class="card muted" style="grid-column:1/-1">Tous les trophées sont débloqués. Bravo !</div>'}</div>${toggle}`;
  return `<span id="trophies-top"></span>${TROPHY_GROUPS.map((g) => `<h2>${g.label}</h2><div class="trophies">${TROPHIES.filter((t) => t.group === g.id).map((t) => trophyCard(t, st)).join('')}</div>`).join('')}${toggle}`;
}

export function sheetTrophy(id) {
  const t = TROPHIES.find((x) => x.id === id); if (!t) return;
  const p = trophyProgress(t, computeStats(state, todayISO())), at = state.trophies?.[id];
  const needGoal = id.startsWith('goal') && !state.settings.goalWeight;
  openSheet(`
    <header><h3>${esc(t.name)}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <div class="trophy-big ${at ? '' : 'locked'}">${t.icon}</div>
    <p style="text-align:center;margin:0">${esc(t.desc)}</p>
    ${at ? `<p class="small down" style="text-align:center;margin:0">Débloqué le ${new Date(at + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>`
      : `<div class="bar"><i style="width:${Math.round((p.value / p.target) * 100)}%"></i></div>
         <div class="small muted" style="text-align:center">${needGoal ? 'Fixe d\'abord un objectif de poids.' : `${fmt(p.value)} / ${fmt(p.target)}${t.unit ? ' ' + t.unit : ''}`}</div>`}`);
}

export function sheetBody(id) {
  const b = state.body.find((x) => x.id === id); if (!b) return;
  const val = (n) => (n == null ? '' : String(n).replace('.', ','));
  openSheet(`
    <header><h3>${new Date(b.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <div class="grid2">
      <label>Poids (kg)<input type="text" inputmode="decimal" id="eb-w" value="${val(b.weight)}"></label>
      <label>Tour de taille (cm)<input type="text" inputmode="decimal" id="eb-t" value="${val(b.waist)}"></label>
    </div>
    <div id="eb-err" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="eb-save">Enregistrer</button>
    <button class="btn danger block" id="eb-del">Supprimer cette mesure</button>`);
  $('#eb-save').addEventListener('click', async () => {
    const w = parseNumber($('#eb-w').value), t = parseNumber($('#eb-t').value);
    if (Number.isNaN(w) || Number.isNaN(t) || (w == null && t == null)) { $('#eb-err').textContent = 'Indique un poids ou un tour de taille (nombre).'; return; }
    if ((w != null && (w < 30 || w > 300)) || (t != null && (t < 40 || t > 200))) { $('#eb-err').textContent = 'Valeur peu plausible : vérifie la saisie.'; return; }
    editBody(state.body, id, { weight: w, waist: t });
    await persist(); closeSheet(); render(); toast('Mesure modifiée');
  });
  $('#eb-del').addEventListener('click', async () => {
    const r = removeBodyRow(state, id); if (!r) return;
    await persist(); closeSheet(); render(); toast('Mesure supprimée', 'remove', async () => { r.undo(); await persist(); render(); });
  });
}

export function sheetGoal() {
  const s = state.settings, firstW = state.body.find((b) => b.weight != null)?.weight ?? null;
  const val = (n) => (n == null ? '' : String(n).replace('.', ','));
  openSheet(`
    <header><h3>Objectif de poids</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <p class="small muted" style="margin:0">Indique ton poids de départ et le poids que tu vises (en dessous ou au-dessus, selon ton objectif).</p>
    <div class="grid2">
      <label>Poids de départ (kg)<input type="text" inputmode="decimal" id="g-start" value="${val(s.goalStart ?? firstW)}" placeholder="90" autocomplete="off"></label>
      <label>Poids cible (kg)<input type="text" inputmode="decimal" id="g-target" value="${val(s.goalWeight)}" placeholder="80" autocomplete="off"></label>
    </div>
    <div class="small muted">Départ laissé vide : ta première pesée sert de référence.</div>
    <div id="g-err" class="small" style="color:var(--danger)"></div>
    <button class="btn primary block" id="g-save">Enregistrer</button>
    ${s.goalWeight ? '<button class="btn danger block" id="g-del">Supprimer l\'objectif</button>' : ''}`);
  $('#g-save').addEventListener('click', async () => {
    const start = parseNumber($('#g-start').value), target = parseNumber($('#g-target').value);
    const from = start ?? firstW;
    if (Number.isNaN(start) || Number.isNaN(target) || target == null) { $('#g-err').textContent = 'Indique ton poids cible (nombre).'; return; }
    if (from == null) { $('#g-err').textContent = 'Indique ton poids de départ, ou enregistre d\'abord une pesée.'; return; }
    if (target < 30 || target > 300 || from < 30 || from > 300) { $('#g-err').textContent = 'Valeur peu plausible : vérifie la saisie.'; return; }
    if (target === from) { $('#g-err').textContent = 'Le poids cible doit être différent du poids de départ.'; return; }
    s.goalWeight = target; s.goalStart = start;
    await persist(); closeSheet(); render(); toast('Objectif enregistré');
  });
  $('#g-del')?.addEventListener('click', async () => {
    s.goalWeight = null; s.goalStart = null;
    await persist(); closeSheet(); render(); toast('Objectif supprimé', 'remove');
  });
}

export function renderTrack() {
  const today = todayISO();
  const st = computeStats(state, today);
  const weights = state.body.filter((b) => b.weight != null).map((b) => ({ date: b.date, value: b.weight }));
  const last = weights[weights.length - 1], first = weights[0];
  const ago7 = [...weights].reverse().find((w) => w.date <= shiftDate(today, -6) || w === first);
  const delta = (a, b) => (a == null || b == null ? '' : `<span class="${a - b <= 0 ? 'down' : 'up'}">${a - b > 0 ? '+' : ''}${fmtKg(a - b)} kg</span>`);
  const ws = weekStats(state.entries, today, state.settings.kcal);
  const waistAge = daysSinceMeasure(state.body, 'waist', today);
  const todayRow = state.body.find((b) => b.date === today);
  const recent = [...state.body].reverse().slice(0, 10);
  view.innerHTML = `
    <h1>Suivi</h1>
    ${(waistAge == null || waistAge >= 7) && Date.now() >= (ls.get('waistNagUntil') || 0) ? `<div class="waist-nag"><span>${waistAge == null ? 'Aucun tour de taille noté.' : `Dernier tour de taille il y a ${waistAge} jours.`} Mesure-le au nombril et prends ta photo de la semaine.</span><button class="icon-btn" data-action="waist-later">Plus tard</button></div>` : ''}
    ${levelHTML()}
    <h2>Mesure</h2>
    <div class="card stack">
      <label>Date<input type="date" id="b-date" value="${today}" max="${today}"></label>
      <div class="grid2">
        <label>Poids (kg)<input type="text" inputmode="decimal" id="b-w" value="${todayRow?.weight != null ? String(todayRow.weight).replace('.', ',') : ''}" placeholder="84,5"></label>
        <label>Tour de taille (cm)<input type="text" inputmode="decimal" id="b-t" value="${todayRow?.waist != null ? String(todayRow.waist).replace('.', ',') : ''}" placeholder="95"></label>
      </div>
      <div class="small muted">Pèse-toi le matin, après les toilettes, avant de manger, dans la même tenue.</div>
      <div id="b-err" class="small" style="color:var(--danger)"></div>
      <button class="btn primary block" id="b-save">Enregistrer</button>
    </div>
    <h2>Courbe de poids</h2>
    <div class="card">
      <div class="chips" style="margin-bottom:8px">${[[30, '30 j'], [90, '90 j'], [0, 'Tout']].map(([d, l]) => `<button type="button" class="chip ${chartDays === d ? 'on' : ''}" data-action="chart-range" data-days="${d}">${l}</button>`).join('')}</div>
      ${chartSVG(weights, state.settings.goalWeight)}<div class="small muted">Points : pesées · trait : moyenne sur 7 jours${state.settings.goalWeight ? ' · pointillés : objectif' : ''}. Touche ou glisse sur la courbe pour voir le poids d'un jour.</div></div>
    ${goalHTML(st)}
    <h2>Bilan</h2>
    <div class="stats">
      <div class="stat"><span class="small muted">Dernier poids</span><b>${last ? fmtKg(last.value) + ' kg' : '—'}</b></div>
      <div class="stat"><span class="small muted">Depuis la 1re pesée</span><b>${last && first && last !== first ? delta(last.value, first.value) : '—'}</b></div>
      <div class="stat"><span class="small muted">Sur 7 jours</span><b>${last && ago7 && ago7 !== last ? delta(last.value, ago7.value) : '—'}</b></div>
      <div class="stat"><span class="small muted">Jours saisis (7 j)</span><b>${ws.days} / 7</b></div>
      <div class="stat"><span class="small muted">Jours dans le budget (7 j)</span><b>${ws.days ? `${ws.ok} / ${ws.days}` : '—'}</b></div>
      <div class="stat"><span class="small muted">Moyenne kcal (7 j)</span><b>${ws.days ? ws.kcal : '—'}</b></div>
      <div class="stat"><span class="small muted">Moyenne protéines (7 j)</span><b>${ws.days ? fmt(ws.prot) + ' g' : '—'}</b></div>
    </div>
    ${recapHTML()}
    ${trophiesHTML(st)}
    ${recent.length ? `<h2>Dernières mesures</h2><div class="list">${recent.map((b) => `
      <button type="button" class="item" data-action="body-edit" data-id="${esc(b.id)}">
        <span>${new Date(b.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <span class="muted">${b.weight != null ? fmtKg(b.weight) + ' kg' : ''}${b.weight != null && b.waist != null ? ' · ' : ''}${b.waist != null ? fmtKg(b.waist) + ' cm' : ''}</span>
      </button>`).join('')}</div><p class="small muted">Touche une ligne pour la corriger ou la supprimer.</p>` : ''}`;
  $('#b-save').addEventListener('click', async () => {
    const date = $('#b-date').value || today, w = parseNumber($('#b-w').value), t = parseNumber($('#b-t').value);
    if (Number.isNaN(w) || Number.isNaN(t) || (w == null && t == null)) { $('#b-err').textContent = 'Indique un poids ou un tour de taille (nombre).'; return; }
    if ((w != null && (w < 30 || w > 300)) || (t != null && (t < 40 || t > 200))) { $('#b-err').textContent = 'Valeur peu plausible : vérifie la saisie.'; return; }
    upsertBody(state.body, { date, weight: w, waist: t });
    await persist(); render(); toast('Mesure enregistrée');
  });
  bindChart(weights);
}
