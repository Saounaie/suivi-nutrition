import test from 'node:test';
import assert from 'node:assert/strict';
import { validateState, fmtKg, removeEntry, removeStockLine, removeSavedMeal } from '../js/logic.js';
import { budgetAfterProfile } from '../js/profile.js';

test('un poids au 0,05 survit au rechargement', () => {
  const s = validateState(JSON.parse(JSON.stringify({ v: 1, foods: [], entries: [], body: [{ id: 'a', date: '2026-12-20', weight: 79.45, waist: 88.25 }], settings: { goalWeight: 77.75 } })));
  assert.equal(s.body[0].weight, 79.45);
  assert.equal(s.body[0].waist, 88.25);
  assert.equal(s.settings.goalWeight, 77.75);
});

test('fmtKg garde deux décimales au maximum', () => {
  assert.equal(fmtKg(79.45), '79,45');
  assert.equal(fmtKg(80), '80');
  assert.equal(fmtKg(79.55 - 79.45), '0,1');
  assert.equal(fmtKg(null), '?');
});

const base = () => ({
  entries: [{ id: 'e1', foodId: 'f', grams: 100, deducted: 100, zone: 'congel' }, { id: 'e2', foodId: null }],
  stock: [{ id: 's1', foodId: 'f', grams: 50, zone: 'frigo', dlc: null }],
  meals: [{ id: 'm1' }, { id: 'm2' }],
});

test('removeEntry : rend le stock, puis Annuler remet tout à l\'identique', () => {
  const s = base(), before = structuredClone(s);
  const r = removeEntry(s, 'e1');
  assert.equal(r.returned, 100);
  assert.deepEqual(s.entries.map((e) => e.id), ['e2']);
  assert.equal(s.stock.find((x) => x.zone === 'congel').grams, 100);
  r.undo();
  r.undo();
  assert.deepEqual(s, before);
});

test('removeEntry : sans stock déduit, ne touche pas au stock', () => {
  const s = base(), r = removeEntry(s, 'e2');
  assert.equal(r.returned, 0);
  assert.equal(s.stock.length, 1);
  assert.equal(removeEntry(s, 'absent'), null);
});

test('removeStockLine et removeSavedMeal : annulables, à la même place', () => {
  const s = base(), before = structuredClone(s);
  const a = removeStockLine(s, 's1'), b = removeSavedMeal(s, 'm1');
  assert.equal(s.stock.length, 0);
  assert.deepEqual(s.meals.map((m) => m.id), ['m2']);
  a.undo(); b.undo(); b.undo();
  assert.deepEqual(s, before);
});

test('budgetAfterProfile : un profil existant ne remplace pas le budget choisi', () => {
  const settings = { kcal: 1900, prot: 110 }, est = { kcal: 1590, prot: 160 };
  assert.deepEqual(budgetAfterProfile(true, settings, est), { kcal: 1900, prot: 110 });
  assert.deepEqual(budgetAfterProfile(false, settings, est), { kcal: 1590, prot: 160 });
});
