// Retrouve les photos des produits scannés avant que l'appli ne les garde.
import { photoQueue } from '../logic.js';
import { lookupBarcode } from '../off.js';
import { persist, state } from './store.js';
import { showPhoto } from './thumb.js';

// Limite officielle d'Open Food Facts : 15 produits par minute. Une première salve rapide (en gardant de la marge
// pour les scans), puis le rythme autorisé.
const BURST = 12, FAST = 300, SLOW = 4500, RETRY = 60000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let running = false;

export async function backfillPhotos() {
  if (running) return;
  running = true;
  let asked = 0, unsaved = 0, errors = 0;
  for (const food of photoQueue(state)) {
    let r = await lookupBarcode(food.barcode);
    if (r.status === 'error' && errors++ < 2) { await wait(RETRY); r = await lookupBarcode(food.barcode); }
    if (r.status === 'error') break; // hors ligne ou service saturé : au prochain retour dans l'appli
    const current = state.foods.find((f) => f.id === food.id);
    if (current) {
      current.image = r.food?.image ?? '';
      showPhoto(current);
      unsaved++;
    }
    if (unsaved >= 4) { unsaved = 0; await persist(); }
    await wait(++asked < BURST ? FAST : SLOW);
  }
  if (unsaved) await persist();
  running = false;
}
