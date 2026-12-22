import test from 'node:test';
import assert from 'node:assert/strict';
import { logicalDay, shiftWeek } from '../js/logic.js';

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
