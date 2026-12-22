import test from 'node:test';
import assert from 'node:assert/strict';
import { feasibleMeals, logicalDay, parseEstimate, shiftWeek } from '../js/logic.js';

test('logicalDay : la soirée continue après minuit, la nouvelle journée commence à 4 h', () => {
  assert.equal(logicalDay(new Date(2026, 11, 22, 23, 50)), '2026-12-22');
  assert.equal(logicalDay(new Date(2026, 11, 23, 0, 35)), '2026-12-22');
  assert.equal(logicalDay(new Date(2026, 11, 23, 3, 59)), '2026-12-22');
  assert.equal(logicalDay(new Date(2026, 11, 23, 4, 0)), '2026-12-23');
});

test('shiftWeek : semaine précédente ou suivante, jamais après aujourd\'hui', () => {
  assert.equal(shiftWeek('2026-12-21', -1, '2026-12-21'), '2026-12-14');
  assert.equal(shiftWeek('2026-12-09', 1, '2026-12-21'), '2026-12-16');
  assert.equal(shiftWeek('2026-12-18', 1, '2026-12-21'), '2026-12-21');
  assert.equal(shiftWeek('2027-01-02', -1, '2027-01-02'), '2026-12-26');
});

test('parseEstimate : liste à puces de Claude, première estimation retenue', () => {
  const txt = '**Saisie rapide « Couscous cantine »** (estimation, ±150 kcal) :\n\n- **800 kcal**\n- **Protéines 47 g**\n- **Glucides 40 g**\n- **Lipides 49 g**\n- **Fibres 5 g**\n\nS\'il n\'y avait que 2 merguez, retire 140 kcal, 8 g de protéines et 12 g de lipides.';
  assert.deepEqual(parseEstimate(txt), { label: 'Couscous cantine', kcal: 800, prot: 47, carbs: 40, fat: 49, fiber: 5 });
  // Texte copié depuis l'écran : puces et gras disparus.
  assert.deepEqual(parseEstimate('780 kcal\nProtéines 54 g\nGlucides 40 g\nLipides 43 g\nFibres 5 g'), { label: '', kcal: 780, prot: 54, carbs: 40, fat: 43, fiber: 5 });
});

test('parseEstimate : phrase, milliers, virgules, forme courte', () => {
  assert.deepEqual(parseEstimate('~1 100 kcal, 40,5 g de protéines, 120 g de glucides, 45 g de lipides, 6 g de fibres'), { label: '', kcal: 1100, prot: 40.5, carbs: 120, fat: 45, fiber: 6 });
  assert.deepEqual(parseEstimate('Kcal : 520 · Protéines : 22 g · Glucides : 30 g · Lipides : 31 g · Fibres : 0 g'), { label: '', kcal: 520, prot: 22, carbs: 30, fat: 31, fiber: 0 });
  assert.deepEqual(parseEstimate('Midi : églefin pané → ~520 kcal / 22 g'), { label: '', kcal: 520, prot: 22, carbs: null, fat: null, fiber: null });
  assert.deepEqual(parseEstimate('1\u202f800 kcal / 60 g'), { label: '', kcal: 1800, prot: 60, carbs: null, fat: null, fiber: null });
  assert.equal(parseEstimate('Bon appétit !'), null);
  assert.equal(parseEstimate(''), null);
});

test('feasibleMeals : tout en stock, dans les kcal restantes, protéines les plus proches d\'abord', () => {
  const foods = [{ id: 'a', per100: { kcal: 100, prot: 20 } }, { id: 'b', per100: { kcal: 200, prot: 5 } }];
  const stock = [{ foodId: 'a', grams: 300 }, { foodId: 'b', grams: 100 }];
  const meals = [
    { id: 'petit', items: [{ foodId: 'b', grams: 100 }] },
    { id: 'bon', items: [{ foodId: 'a', grams: 200 }, { foodId: 'b', grams: 50 }] },
    { id: 'manque', items: [{ foodId: 'b', grams: 150 }] },
    { id: 'double', items: [{ foodId: 'b', grams: 60 }, { foodId: 'b', grams: 60 }] },
    { id: 'supprime', items: [{ foodId: 'x', grams: 10 }] },
  ];
  assert.deepEqual(feasibleMeals(meals, foods, stock, 600, 40).map((m) => m.meal.id), ['bon', 'petit']);
  assert.deepEqual(feasibleMeals(meals, foods, stock, 250, 40).map((m) => m.meal.id), ['petit']);
  assert.deepEqual(feasibleMeals([], foods, stock, 600, 40), []);
});
