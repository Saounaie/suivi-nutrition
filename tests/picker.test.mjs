import test from 'node:test';
import assert from 'node:assert/strict';
import { pickerCategory, nearestIndex } from '../js/logic.js';

const food = (id, name) => ({ id, name, brand: '', per100: { kcal: 100, prot: 10 } });
const foods = [food('a', 'Abricot'), food('b', 'Banane'), food('c', 'Carotte'), food('d', 'Dinde'), food('z', 'Zeste')];
const e = (foodId, date) => ({ foodId, date });
const today = '2026-12-05';

test('pickerCategory recent : tous les aliments utilisés, du plus récent au plus ancien, sans limite', () => {
  const entries = [e('a', '2026-11-01'), e('b', '2026-12-04'), e('c', '2026-12-04'), e('a', '2026-12-05'), e('gone', '2026-12-05'), e('d', '2025-01-01')];
  assert.deepEqual(pickerCategory('recent', entries, foods, [], today).map((f) => f.id), ['a', 'c', 'b', 'd']);
});

test('pickerCategory frequent : classés par nombre d\'utilisations sur 90 jours', () => {
  const entries = [e('b', '2026-12-01'), e('b', '2026-12-02'), e('c', '2026-12-03'), e('c', '2026-12-04'), e('c', '2026-12-05'), e('a', '2026-12-05'), e('d', '2026-01-01'), e('d', '2026-01-02')];
  assert.deepEqual(pickerCategory('frequent', entries, foods, [], today).map((f) => f.id), ['c', 'b', 'a']);
});

test('pickerCategory stock et all : ordre alphabétique, un aliment peut être dans plusieurs catégories', () => {
  const stock = [{ foodId: 'd', grams: 200 }, { foodId: 'b', grams: 50 }, { foodId: 'c', grams: 0 }];
  const entries = [e('d', today)];
  assert.deepEqual(pickerCategory('stock', entries, foods, stock, today).map((f) => f.id), ['b', 'd']);
  assert.deepEqual(pickerCategory('all', entries, foods, stock, today).map((f) => f.id), ['a', 'b', 'c', 'd', 'z']);
  assert.ok(pickerCategory('recent', entries, foods, stock, today).some((f) => f.id === 'd'));
});

test('nearestIndex : point le plus proche (graphique au toucher)', () => {
  const xs = [34, 80, 150, 332];
  assert.equal(nearestIndex([], 10), -1);
  assert.equal(nearestIndex(xs, 0), 0);
  assert.equal(nearestIndex(xs, 56), 0);
  assert.equal(nearestIndex(xs, 58), 1);
  assert.equal(nearestIndex(xs, 149), 2);
  assert.equal(nearestIndex(xs, 400), 3);
  assert.equal(nearestIndex([10], 999), 0);
});
