// Logique pure (sans DOM, sans stockage) : testable avec `node --test`.
import { cleanProfile } from './profile.js';

export const MEALS = [
  { id: 'petit-dej', label: 'Petit-déjeuner' },
  { id: 'dejeuner', label: 'Déjeuner' },
  { id: 'diner', label: 'Dîner' },
  { id: 'collation', label: 'Collations' },
];

export const ZONES = [
  { id: 'frigo', label: 'Frigo' },
  { id: 'congel', label: 'Congélateur' },
  { id: 'placard', label: 'Placard' },
];

export const MACROS = ['kcal', 'prot', 'carbs', 'sugars', 'fat', 'fiber'];

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;

/** Poids et mensurations : deux décimales au plus (la balance donne du 0,05). */
export function fmtKg(n) {
  return n == null ? '?' : String(round2(n)).replace('.', ',');
}

export function emptyMacros() {
  return { kcal: 0, prot: 0, carbs: 0, sugars: 0, fat: 0, fiber: 0 };
}

/** Macros d'une quantité (g) d'un aliment dont les valeurs sont pour 100 g. Une valeur absente (null) compte 0. */
export function macrosFor(per100, grams) {
  const out = emptyMacros();
  for (const k of MACROS) out[k] = round1(((Number(per100?.[k]) || 0) * grams) / 100);
  out.kcal = Math.round(out.kcal);
  return out;
}

export function totals(entries) {
  const t = emptyMacros();
  for (const e of entries) for (const k of MACROS) t[k] += Number(e[k]) || 0;
  for (const k of MACROS) t[k] = k === 'kcal' ? Math.round(t[k]) : round1(t[k]);
  return t;
}

export function remaining(budgetKcal, entries) {
  return Math.round(budgetKcal - totals(entries).kcal);
}

export function mealOfHour(hour) {
  if (hour < 10) return 'petit-dej';
  if (hour < 15) return 'dejeuner';
  if (hour < 18) return 'collation';
  return 'diner';
}

/** "3,9" ou "3.9" -> 3.9 ; vide -> null ; invalide -> NaN */
export function parseNumber(s) {
  if (s == null) return null;
  const t = String(s).trim().replace(',', '.');
  if (t === '') return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export function todayISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shiftDate(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return todayISO(new Date(y, m - 1, d + days));
}

/** Heure à laquelle commence une nouvelle journée de saisie : on note souvent le dîner après minuit. */
export const DAY_START_HOUR = 4;

/** Journée de saisie en cours : avant 4 h, c'est encore la veille. */
export function logicalDay(now = new Date()) {
  const d = new Date(now);
  d.setHours(d.getHours() - DAY_START_HOUR);
  return todayISO(d);
}

/** Même jour de la semaine, une semaine avant (dir -1) ou après (dir 1), sans dépasser aujourd'hui. */
export function shiftWeek(iso, dir, today) {
  const d = shiftDate(iso, 7 * dir);
  return d > today ? today : d;
}

export function normalize(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function searchFoods(foods, query) {
  const q = normalize(query).trim();
  if (!q) return [...foods].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return foods
    .filter((f) => normalize(`${f.name} ${f.brand || ''} ${f.barcode || ''}`).includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Valide et nettoie un état importé. Lance une Error si le fichier n'est pas utilisable. */
export function validateState(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) throw new Error("Fichier non reconnu (version attendue : 1).");
  if (!Array.isArray(raw.foods) || !Array.isArray(raw.entries)) throw new Error('Fichier incomplet.');
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const optNum = (x) => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
  const str = (x, max = 200) => String(x ?? '').slice(0, max);
  const foods = raw.foods.map((f) => ({
    id: str(f.id, 60),
    name: str(f.name),
    brand: str(f.brand),
    barcode: str(f.barcode, 20),
    per100: Object.fromEntries(MACROS.map((k) => [k, optNum(f.per100?.[k])])),
    portions: (Array.isArray(f.portions) ? f.portions : []).map((p) => ({ name: str(p.name, 60), grams: num(p.grams) })).filter((p) => p.grams > 0),
    source: f.source === 'off' ? 'off' : 'manual',
    note: str(f.note, 300),
    ...(f.image == null ? {} : { image: offImageURL(f.image) }),
  }));
  const entries = raw.entries.map((e) => ({
    id: str(e.id, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayISO(),
    meal: MEALS.some((m) => m.id === e.meal) ? e.meal : 'collation',
    foodId: e.foodId ? str(e.foodId, 60) : null,
    label: str(e.label),
    grams: optNum(e.grams),
    deducted: optNum(e.deducted),
    zone: ZONES.some((z) => z.id === e.zone) ? e.zone : 'frigo',
    ...Object.fromEntries(MACROS.map((k) => [k, num(e[k])])),
  }));
  const foodIds = new Set(foods.map((f) => f.id));
  const stock = (Array.isArray(raw.stock) ? raw.stock : [])
    .map((x) => ({
      id: str(x.id, 60), foodId: str(x.foodId, 60), grams: Math.max(0, num(x.grams)),
      zone: ZONES.some((z) => z.id === x.zone) ? x.zone : 'frigo',
      dlc: /^\d{4}-\d{2}-\d{2}$/.test(x.dlc) ? x.dlc : null,
    }))
    .filter((x) => foodIds.has(x.foodId) && x.grams > 0);
  const inRange = (x, lo, hi) => { const n = optNum(x); return n != null && n >= lo && n <= hi ? round2(n) : null; };
  const s = raw.settings || {};
  const settings = {
    kcal: num(s.kcal) || 1900,
    prot: num(s.prot) || 115,
    theme: ['dark', 'light', 'auto'].includes(s.theme) ? s.theme : 'dark',
    sounds: s.sounds !== false,
    goalWeight: inRange(s.goalWeight, 30, 300),
    goalStart: inRange(s.goalStart, 30, 300),
    tone: ['mix', 'warm', 'fun'].includes(s.tone) ? s.tone : 'mix',
    onboarded: s.onboarded === true,
  };
  const meals = (Array.isArray(raw.meals) ? raw.meals : [])
    .map((m) => ({
      id: str(m.id, 60), name: str(m.name, 60),
      items: (Array.isArray(m.items) ? m.items : []).map((i) => ({ foodId: str(i.foodId, 60), grams: num(i.grams) })).filter((i) => i.foodId && i.grams > 0),
    }))
    .filter((m) => m.id && m.name && m.items.length);
  const trophies = {};
  if (raw.trophies && typeof raw.trophies === 'object') {
    for (const [k, v] of Object.entries(raw.trophies)) if (/^[a-z0-9-]{1,40}$/.test(k) && /^\d{4}-\d{2}-\d{2}$/.test(v)) trophies[k] = v;
  }
  const body = (Array.isArray(raw.body) ? raw.body : [])
    .map((b) => ({ id: str(b.id, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : null, weight: inRange(b.weight, 20, 400), waist: inRange(b.waist, 30, 250) }))
    .filter((b) => b.date && (b.weight != null || b.waist != null));
  return { v: 1, settings, foods, entries, stock, body, trophies, meals, profile: cleanProfile(raw.profile) };
}

/**
 * Liste complète d'une catégorie du choix d'aliment (vue plein écran).
 * kind : 'recent' (déjà utilisés, du plus récent au plus ancien), 'stock' (en stock, A-Z) ou 'all' (tous, A-Z).
 * Un aliment peut apparaître dans plusieurs catégories.
 */
export function pickerCategory(kind, entries, foods, stock) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  if (kind === 'recent') {
    const last = new Map();
    entries.forEach((e, i) => {
      if (!e.foodId || !byId.has(e.foodId)) return;
      const p = last.get(e.foodId);
      if (!p || e.date > p.date || (e.date === p.date && i > p.i)) last.set(e.foodId, { date: e.date, i });
    });
    return [...last].sort((a, b) => b[1].date.localeCompare(a[1].date) || b[1].i - a[1].i).map(([id]) => byId.get(id));
  }
  if (kind === 'stock') return searchFoods(foods, '').filter((f) => stockOf(stock, f.id) > 0);
  return searchFoods(foods, '');
}

/** Indice de la valeur de `xs` (triées croissantes) la plus proche de `x` ; -1 si la liste est vide. */
export function nearestIndex(xs, x) {
  if (!xs.length) return -1;
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  return Math.abs(xs[hi] - x) < Math.abs(x - xs[lo]) ? hi : lo;
}

/** Dernière quantité (g) notée pour un aliment, null s'il n'a jamais été utilisé. */
export function lastGrams(entries, foodId) {
  let best = null;
  for (const e of entries) if (e.foodId === foodId && e.grams > 0 && (!best || e.date >= best.date)) best = e;
  return best ? best.grams : null;
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Statut d'une journée : 'empty' | 'ok' | 'low' (trop bas, jour passé) | 'high' (au-dessus) | 'over' (>10 % au-dessus). */
export function dayStatus(kcal, budget, isPast) {
  if (!(kcal > 0)) return 'empty';
  if (kcal > budget * 1.1) return 'over';
  if (kcal > budget) return 'high';
  if (isPast && kcal < budget * 0.75) return 'low';
  return 'ok';
}

/** Les 7 jours (lundi -> dimanche) de la semaine contenant `iso`. */
export function weekOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDate(iso, i - dow));
}

/** Recalcule les repas liés à un aliment (foodId + quantité) d'après ses valeurs actuelles. Les saisies rapides et les aliments supprimés gardent leurs valeurs. Renvoie le nombre de repas modifiés. */
export function reconcileEntries(entries, foods) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  let changed = 0;
  for (const e of entries) {
    const f = e.foodId ? byId.get(e.foodId) : null;
    if (!f || !(e.grams > 0)) continue;
    const m = macrosFor(f.per100, e.grams);
    let diff = false;
    for (const k of MACROS) if (e[k] !== m[k]) { e[k] = m[k]; diff = true; }
    if (e.label !== f.name) { e.label = f.name; diff = true; }
    if (diff) changed++;
  }
  return changed;
}

/* ---------- Stock (frigo) ---------- */
const ZONE_RANK = { frigo: 0, placard: 1, congel: 2 };

/** Ajoute du stock (g). Fusionne avec la ligne existante du même aliment et de la même zone ; garde la DLC la plus proche. */
export function addStock(stock, { foodId, grams, zone = 'frigo', dlc = null }) {
  const ex = stock.find((x) => x.foodId === foodId && x.zone === zone);
  if (ex) {
    ex.grams = round1(ex.grams + grams);
    if (dlc && (!ex.dlc || dlc < ex.dlc)) ex.dlc = dlc;
    return ex;
  }
  const item = { id: uid(), foodId, grams: round1(grams), zone, dlc: dlc || null };
  stock.push(item);
  return item;
}

export function stockOf(stock, foodId) {
  return round1(stock.filter((x) => x.foodId === foodId).reduce((a, x) => a + x.grams, 0));
}

/** Retire `grams` du stock d'un aliment : frigo puis placard puis congélateur, DLC la plus proche d'abord. Supprime les lignes vides. Renvoie { deducted, short }. */
export function deductStock(stock, foodId, grams) {
  let left = grams;
  const items = stock
    .filter((x) => x.foodId === foodId)
    .sort((a, b) => ZONE_RANK[a.zone] - ZONE_RANK[b.zone] || (a.dlc || '9999').localeCompare(b.dlc || '9999'));
  for (const it of items) {
    if (left <= 0) break;
    const take = Math.min(it.grams, left);
    it.grams = round1(it.grams - take);
    left = round1(left - take);
  }
  for (let i = stock.length - 1; i >= 0; i--) if (stock[i].grams <= 0) stock.splice(i, 1);
  return { deducted: round1(grams - left), short: left };
}

/** Jours restants avant la DLC (négatif si dépassée), null sans DLC. */
export function daysLeft(dlc, today) {
  if (!dlc) return null;
  const t = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(dlc) - t(today)) / 864e5);
}

/* ---------- Code-barres et Open Food Facts ---------- */

/** Garde les chiffres ; un UPC-A (12 chiffres) devient un EAN-13 (zéro devant). */
export function normalizeBarcode(code) {
  const d = String(code ?? '').replace(/\D/g, '');
  return d.length === 12 ? '0' + d : d;
}

export function findByBarcode(foods, code) {
  const c = normalizeBarcode(code);
  return c ? foods.find((f) => normalizeBarcode(f.barcode) === c) || null : null;
}

/** Transforme la réponse de l'API Open Food Facts en fiche pré-remplie. Renvoie null si le produit n'existe pas ou n'a aucune valeur nutritionnelle. */
export function mapOffProduct(json, code) {
  const p = json && json.product;
  if (!json || json.status === 0 || !p) return null;
  const n = p.nutriments || {};
  const v = (k) => (n[k] == null || n[k] === '' || !Number.isFinite(Number(n[k])) ? null : Math.round(Number(n[k]) * 10) / 10);
  let kcal = v('energy-kcal_100g');
  if (kcal == null && v('energy_100g') != null) kcal = Math.round(v('energy_100g') / 4.184);
  const per100 = { kcal, prot: v('proteins_100g'), carbs: v('carbohydrates_100g'), sugars: v('sugars_100g'), fat: v('fat_100g'), fiber: v('fiber_100g') };
  if (MACROS.every((k) => per100[k] == null)) return null;
  const portions = [];
  const sq = Number(p.serving_quantity);
  if (sq > 0) portions.push({ name: 'Portion', grams: sq });
  const pq = Number(p.product_quantity);
  if (pq > 0 && pq !== sq) portions.push({ name: 'Paquet', grams: pq });
  return {
    name: String(p.product_name_fr || p.product_name || '').trim().slice(0, 120),
    brand: String(p.brands || '').split(',')[0].trim().slice(0, 80),
    barcode: normalizeBarcode(code || p.code),
    per100, portions, source: 'off', image: offImageURL(p.image_front_small_url),
    note: 'Données Open Food Facts : vérifie avec le paquet.',
  };
}

/* ---------- Suivi : poids, tour de taille, moyennes ---------- */

/** Ajoute ou remplace la mesure d'un jour. Une valeur null laisse l'ancienne en place. */
export function upsertBody(body, { date, weight = null, waist = null }) {
  let b = body.find((x) => x.date === date);
  if (!b) { b = { id: uid(), date, weight: null, waist: null }; body.push(b); }
  if (weight != null) b.weight = weight;
  if (waist != null) b.waist = waist;
  body.sort((a, c) => a.date.localeCompare(c.date));
  return b;
}

/** Moyenne glissante sur `days` jours calendaires (valeurs présentes dans la fenêtre). points = [{date, value}] triés. */
export function movingAverage(points, days = 7) {
  return points.map((p) => {
    const from = shiftDate(p.date, -(days - 1));
    const w = points.filter((q) => q.date >= from && q.date <= p.date);
    return { date: p.date, value: Math.round((w.reduce((a, q) => a + q.value, 0) / w.length) * 10) / 10 };
  });
}

/** Moyennes des 7 derniers jours (aujourd'hui inclus) sur les jours qui ont des repas. */
export function weekStats(entries, today, budget) {
  let days = 0, kcal = 0, prot = 0, ok = 0;
  for (let i = 0; i < 7; i++) {
    const d = shiftDate(today, -i);
    const list = entries.filter((e) => e.date === d);
    if (!list.length) continue;
    const t = totals(list);
    days++; kcal += t.kcal; prot += t.prot;
    if (dayStatus(t.kcal, budget, d < today) === 'ok') ok++;
  }
  return days ? { days, kcal: Math.round(kcal / days), prot: Math.round((prot / days) * 10) / 10, ok } : { days: 0, kcal: 0, prot: 0, ok: 0 };
}

/** Jours écoulés depuis la dernière mesure `field` ('weight' | 'waist'), null s'il n'y en a jamais eu. */
export function daysSinceMeasure(body, field, today) {
  const last = [...body].reverse().find((b) => b[field] != null);
  return last ? daysLeft(today, last.date) : null;
}

/* ---------- Idées de repas à partir du stock ---------- */
/**
 * Repas enregistrés faisables maintenant : chaque aliment est en stock en quantité suffisante et le total tient
 * dans les kcal restantes. Les plus proches des protéines qui manquent d'abord.
 */
export function feasibleMeals(meals, foods, stock, kcalLeft, protLeft, max = 3) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const out = [];
  for (const m of meals) {
    const need = new Map();
    for (const i of m.items) need.set(i.foodId, (need.get(i.foodId) || 0) + i.grams);
    if (!need.size || [...need].some(([id, g]) => !byId.has(id) || stockOf(stock, id) < g)) continue;
    const t = totals(m.items.map((i) => macrosFor(byId.get(i.foodId).per100, i.grams)));
    if (t.kcal <= kcalLeft) out.push({ meal: m, kcal: t.kcal, prot: t.prot });
  }
  const goal = Math.max(protLeft, 0);
  return out.sort((a, b) => Math.abs(a.prot - goal) - Math.abs(b.prot - goal)).slice(0, max);
}

/* ---------- Coller une estimation ---------- */
/**
 * Lit une estimation de repas écrite en texte (« 780 kcal, 54 g de protéines… », liste à puces, « ~520 kcal / 22 g »).
 * Renvoie { label, kcal, prot, carbs, fat, fiber } avec null pour ce qui est absent, ou null sans kcal.
 * Si le texte contient plusieurs estimations, la première est retenue.
 */
export function parseEstimate(text) {
  const t = String(text || '').replace(/[*_`|]/g, ' ').replace(/[\u00a0\u202f]/g, ' ').replace(/(\d) (\d{3})(?!\d)/g, '$1$2')
    .replace(/± *\d+ *kcal/gi, ' '); // marge d'erreur, pas une valeur
  const num = (m) => (m ? Number(m[1].replace(',', '.')) : null);
  const N = '(\\d+(?:[.,]\\d+)?)';
  const k = t.match(new RegExp(`${N} *(?:kcal|calories)`, 'i')) || t.match(new RegExp(`(?:kcal|calories|énergie)[ :=~≈]*${N}`, 'i'));
  if (!k) return null;
  const names = { prot: 'prot[a-zé]*\\.?', carbs: 'glucides?', fat: 'lipides?', fiber: 'fibres?' };
  const any = Object.values(names).join('|');
  // « 54 g de protéines » ou « Protéines 54 g » : l'ordre du premier couple vaut pour tout le texte.
  const first = t.search(new RegExp(any, 'i')), firstG = t.search(/\d+(?:[.,]\d+)? *g\b/i);
  const nameFirst = first >= 0 && (firstG < 0 || first < firstG);
  const find = (name) => {
    const before = new RegExp(`${N} *g? *(?:de |d'|d’)?(?:${name})`, 'i'), after = new RegExp(`(?:${name})(?: *\\(g\\))?[ :=~≈]*${N}`, 'i');
    return num(nameFirst ? t.match(after) || t.match(before) : t.match(before) || t.match(after));
  };
  const out = { label: (t.match(/«\s*([^»\n]+?)\s*»/) || [])[1]?.trim() || '', kcal: Math.round(num(k)) };
  for (const [key, name] of Object.entries(names)) out[key] = find(name);
  // Forme courte « 520 kcal / 22 g » : le second nombre est toujours les protéines.
  if (out.prot == null) out.prot = num(t.match(new RegExp(`kcal *[/·] *~?${N} *g?(?! *(?:de |d'|d’)?(?:${any}))`, 'i')));
  return out;
}

/**
 * Valide un repas enregistré modifié (nom + aliments/grammes saisis en texte).
 * Renvoie { meal } au format stocké ({ id, name, items: [{ foodId, grams }] }) ou { error }.
 */
export function cleanSavedMeal(draft) {
  const name = String(draft?.name ?? '').trim().slice(0, 60);
  if (!name) return { error: 'Donne un nom à ce repas.' };
  const items = [];
  for (const i of draft.items || []) {
    if (!i.foodId) continue;
    const g = typeof i.grams === 'number' ? i.grams : parseNumber(i.grams);
    if (!(g > 0)) return { error: 'Chaque aliment doit avoir une quantité en grammes.' };
    items.push({ foodId: String(i.foodId), grams: Math.round(g * 10) / 10 });
  }
  if (!items.length) return { error: 'Ajoute au moins un aliment.' };
  return { meal: { id: draft.id, name, items } };
}

/* ---------- Suppressions annulables ---------- */
/** Retire l'élément `id` de state[key] ; renvoie { item, undo } (undo le remet à la même place, une seule fois), ou null. */
function removeFrom(state, key, id) {
  const i = state[key].findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [item] = state[key].splice(i, 1);
  let done = false;
  return { item, undo() { if (done) return; done = true; state[key].splice(Math.min(i, state[key].length), 0, item); } };
}

export const removeStockLine = (state, id) => removeFrom(state, 'stock', id);
export const removeSavedMeal = (state, id) => removeFrom(state, 'meals', id);

/** Supprime une saisie du journal et rend au stock ce qu'elle avait retiré. Renvoie { item, returned, undo } ou null. */
export function removeEntry(state, id) {
  const r = removeFrom(state, 'entries', id);
  if (!r) return null;
  const e = r.item, zone = e.zone || 'frigo';
  const returned = e.deducted > 0 && e.foodId ? e.deducted : 0;
  if (returned) addStock(state.stock, { foodId: e.foodId, grams: returned, zone });
  let done = false;
  return {
    item: e,
    returned,
    undo() {
      if (done) return;
      done = true;
      r.undo();
      const line = returned ? state.stock.find((x) => x.foodId === e.foodId && x.zone === zone) : null;
      if (!line) return;
      line.grams = round1(line.grams - returned);
      if (line.grams <= 0) state.stock.splice(state.stock.indexOf(line), 1);
    },
  };
}

export const removeBodyRow = (state, id) => removeFrom(state, 'body', id);

/** Corrige une mesure (null vide le champ). Refuse de vider les deux ; renvoie true si enregistré. */
export function editBody(body, id, { weight, waist }) {
  const b = body.find((x) => x.id === id);
  if (!b || (weight == null && waist == null)) return false;
  b.weight = weight;
  b.waist = waist;
  return true;
}

/** Vrai si une saisie rapide n'a ni glucides ni lipides : les totaux de ces deux macros sont alors incomplets. */
export function partialMacros(entries) {
  return entries.some((e) => !e.foodId && e.kcal > 0 && !e.carbs && !e.fat);
}

/* ---------- Visuel des aliments ---------- */

/** Adresse d'une photo Open Food Facts, ou '' (le champ vient du réseau ou d'un fichier importé). */
export const offImageURL = (u) => (typeof u === 'string' && /^https:\/\/images\.openfoodfacts\.org\/[\w./-]+$/.test(u) ? u : '');

const CATEGORY_WORDS = [
  ['oeuf', /\b(o|œ)e?ufs?\b|œuf/],
  ['boisson', /\b(volvic|coca|jus|eau|soda|sirop|caf[ée]|th[ée])\b/],
  ['plat', /galette|nugget|tenders|pan[ée]s|pizza|lasagne|sandwich|m[ée]ga\b/],
  ['patate', /frites|pommes? (de terre|rissol)|rissol[ée]es|potatoes/],
  ['feculent', /\bpains?\b|p[âa]tes|tortilla|\briz\b|semoule|c[ée]r[ée]ales|avoine/],
  ['laitier', /beurre|cr[èe]me|\blait\b|cheddar|fromage|emmental|yaourt|whey/],
  ['sauce', /ketchup|sauce|mayo|moutarde/],
  ['viande', /poulet|porc|viande|b(o|œ)e?uf|bœuf|veau|lardon|c[ôo]te|cuisse|escalope|aiguillette|jambon|dinde/],
];

/** Famille d'un aliment d'après son nom : sert à l'icône quand il n'y a pas de photo. */
export function foodCategory(name) {
  const n = String(name ?? '').toLowerCase();
  return CATEGORY_WORDS.find(([, re]) => re.test(n))?.[0] ?? 'autre';
}

export const usualGrams = (entries, food) => lastGrams(entries, food.id) ?? food.portions?.[0]?.grams ?? 100;

/** Filtres des listes d'aliments : chaque famille appartient à un seul filtre. */
export const FOOD_GROUPS = [
  { id: 'tous', label: 'Tous' },
  { id: 'viandes', label: 'Viandes', cats: ['viande'] },
  { id: 'feculents', label: 'Féculents', cats: ['feculent', 'patate'] },
  { id: 'laitiers', label: 'Œufs, laitiers', cats: ['laitier', 'oeuf'] },
  { id: 'plats', label: 'Plats', cats: ['plat'] },
  { id: 'autres', label: 'Autres', cats: ['boisson', 'sauce', 'autre'] },
];

export function filterGroup(foods, groupId) {
  const cats = FOOD_GROUPS.find((g) => g.id === groupId)?.cats;
  return cats ? foods.filter((f) => cats.includes(foodCategory(f.name))) : foods;
}

/** Produits scannés sans photo connue, les plus utiles d'abord : en stock, puis mangés récemment, puis le reste. */
export function photoQueue(state) {
  const rank = new Map([...pickerCategory('stock', state.entries, state.foods, state.stock), ...pickerCategory('recent', state.entries, state.foods, state.stock)]
    .map((f) => f.id).reverse().map((id, i) => [id, i + 1]));
  return state.foods.filter((f) => f.source === 'off' && f.barcode && f.image === undefined)
    .sort((a, b) => (rank.get(b.id) ?? 0) - (rank.get(a.id) ?? 0));
}
