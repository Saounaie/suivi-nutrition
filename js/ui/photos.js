// Retrouve peu à peu les photos des produits scannés avant que l'appli ne les garde.
import { lookupBarcode } from '../off.js';
import { persist, state } from './store.js';

const PER_LAUNCH = 40, PAUSE = 4500; // limite officielle : 15 produits par minute

export async function backfillPhotos() {
  const todo = state.foods.filter((f) => f.source === 'off' && f.barcode && f.image === undefined).slice(0, PER_LAUNCH);
  let found = 0;
  for (const food of todo) {
    const r = await lookupBarcode(food.barcode);
    if (r.status === 'error') break; // hors ligne ou limite atteinte : au prochain lancement
    const current = state.foods.find((f) => f.id === food.id);
    if (current) { current.image = r.food?.image ?? ''; found++; }
    await new Promise((done) => setTimeout(done, PAUSE));
    if (found === 5) { found = 0; await persist(); }
  }
  if (found) await persist();
}
