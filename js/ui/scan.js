// Scan de code-barres.
import { findByBarcode, normalizeBarcode } from '../logic.js';
import { lookupBarcode } from '../off.js';
import { startScanner } from '../scanner.js';
import { sheetQuantity } from './add.js';
import { $, esc, openSheet, setStopScan, stopScan, toast } from './dom.js';
import { sheetFood } from './foods.js';
import { sheetCourses } from './fridge.js';
import { state } from './store.js';

export function sheetScan(mode, meal, zone) {
  openSheet(`
    <header><h3>Scanner</h3><button class="icon-btn" data-action="close">Fermer</button></header>
    <video id="cam" playsinline muted style="width:100%;aspect-ratio:4/3;border-radius:14px;background:#000;object-fit:cover"></video>
    <div class="small muted" id="scan-msg">Place le code-barres au centre, à 15-20 cm.</div>
    <div class="row"><input type="text" inputmode="numeric" id="manual" placeholder="ou saisis le code" autocomplete="off"><button class="btn" id="manual-ok">OK</button></div>`);
  const msg = $('#scan-msg');
  const go = (code) => handleCode(code, mode, meal, zone);
  $('#manual-ok').addEventListener('click', () => { const c = normalizeBarcode($('#manual').value); if (c.length >= 8) go(c); else msg.textContent = 'Code trop court (8 à 13 chiffres).'; });
  startScanner($('#cam'), go).then((stop) => { setStopScan(stop); }).catch((e) => { msg.textContent = e.message; });
}

async function handleCode(raw, mode, meal, zone) {
  const code = normalizeBarcode(raw);
  if (stopScan) { stopScan(); setStopScan(null); }
  const local = findByBarcode(state.foods, code);
  const next = (food) => {
    if (mode === 'meal') sheetQuantity(food.id, meal);
    else if (mode === 'courses') sheetCourses(zone, food.id);
    else sheetFood(food.id);
  };
  if (local) { toast(`Déjà dans tes aliments : ${local.name}`, null); return next(local); }
  openSheet(`<header><h3>Recherche…</h3></header><div class="muted">Code ${esc(code)} · Open Food Facts</div>`);
  const r = await lookupBarcode(code);
  const ctxMeal = mode === 'meal' ? meal : null, ctxZone = mode === 'courses' ? zone : null;
  if (r.status === 'found') return sheetFood(null, ctxMeal, ctxZone, r.food);
  const why = r.status === 'error'
    ? "Open Food Facts n'a pas répondu (hors ligne ?). Tu peux saisir le produit à la main, il sera mémorisé avec son code-barres."
    : "Produit absent d'Open Food Facts. Saisis-le une fois : il sera mémorisé avec son code-barres.";
  sheetFood(null, ctxMeal, ctxZone, { barcode: code, notFound: why });
}
