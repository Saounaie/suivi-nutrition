import test from 'node:test';
import assert from 'node:assert/strict';
import { FOOD_GROUPS, filterGroup, foodCategory, mapOffProduct, offImageURL, photoQueue, usualGrams, validateState } from '../js/logic.js';

test('catégorie devinée d\'après le nom', () => {
  const cases = { '6 Oeufs frais plein air': 'oeuf', 'Filets de poulet': 'viande', 'Pommes frites': 'patate', 'Volvic Juicy Fraise': 'boisson',
    'Lait demi-écremé': 'laitier', 'Pâtes Torsades': 'feculent', 'Tomato ketchup': 'sauce', 'Nuggets de poulet x10': 'plat', 'Truc inconnu': 'autre', 'Eau de source': 'boisson', 'Veau': 'viande' };
  for (const [name, cat] of Object.entries(cases)) assert.equal(foodCategory(name), cat, name);
});

test('seules les images Open Food Facts en https sont gardées', () => {
  const ok = 'https://images.openfoodfacts.org/images/products/1/front.200.jpg';
  assert.equal(offImageURL(ok), ok);
  for (const bad of ['http://images.openfoodfacts.org/a.jpg', 'https://evil.example/a.jpg', 'https://images.openfoodfacts.org/a.jpg" onerror="x', null, 3]) assert.equal(offImageURL(bad), '');
});

test('le scan garde la photo du produit', () => {
  const url = 'https://images.openfoodfacts.org/images/products/1/front.200.jpg';
  const json = { product: { product_name: 'X', image_front_small_url: url, nutriments: { proteins_100g: 1 } } };
  assert.equal(mapOffProduct(json, '12345678').image, url);
});

test('la photo survit à un export puis import ; non cherchée reste distincte de « aucune »', () => {
  const url = 'https://images.openfoodfacts.org/images/products/1/front.200.jpg';
  const food = (id, extra) => ({ id, name: id, per100: {}, portions: [], ...extra });
  const [a, b, c] = validateState({ v: 1, foods: [food('a', { image: url }), food('b', { image: '' }), food('c')], entries: [] }).foods;
  assert.equal(a.image, url);
  assert.equal(b.image, '');
  assert.equal('image' in c, false);
});

test('les filtres couvrent chaque aliment exactement une fois', () => {
  const foods = ['Filets de poulet', '6 Oeufs', 'Frites', 'Pâtes', 'Lait', 'Pizza', 'Coca-Cola', 'Ketchup', 'Truc'].map((name) => ({ name }));
  assert.equal(filterGroup(foods, 'tous').length, foods.length);
  const parts = FOOD_GROUPS.filter((g) => g.id !== 'tous').flatMap((g) => filterGroup(foods, g.id));
  assert.equal(parts.length, foods.length);
  assert.equal(new Set(parts).size, foods.length);
  assert.deepEqual(filterGroup(foods, 'feculents').map((f) => f.name), ['Frites', 'Pâtes']);
});

test('quantité habituelle : la dernière, sinon la portion, sinon 100 g', () => {
  const food = { id: 'f', portions: [{ grams: 125 }] };
  assert.equal(usualGrams([{ foodId: 'f', date: '2026-12-01', grams: 80 }], food), 80);
  assert.equal(usualGrams([], food), 125);
  assert.equal(usualGrams([], { id: 'g', portions: [] }), 100);
});

test('photos à chercher : en stock d\'abord, puis les derniers mangés, puis le reste', () => {
  const food = (id, extra) => ({ id, name: id, name: String(id), source: 'off', barcode: '1234567' + id, ...extra });
  const state = {
    foods: [food('a'), food('b'), food('c'), food('d', { image: '' }), { id: 'e', name: 'e', source: 'manual', barcode: '99999999' }, food('f', { barcode: '' })],
    entries: [{ foodId: 'b', date: '2026-12-20' }], stock: [{ foodId: 'c', grams: 10 }],
  };
  assert.deepEqual(photoQueue(state).map((f) => f.id), ['c', 'b', 'a']);
});
