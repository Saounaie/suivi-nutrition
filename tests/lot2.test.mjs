import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { partialMacros, editBody, removeBodyRow } from '../js/logic.js';

test('partialMacros : saisie rapide sans glucides ni lipides', () => {
  assert.equal(partialMacros([{ foodId: null, kcal: 500, carbs: 0, fat: 0 }]), true);
  assert.equal(partialMacros([{ foodId: null, kcal: 500, carbs: 60, fat: 0 }]), false);
  assert.equal(partialMacros([{ foodId: 'f', kcal: 100, carbs: 0, fat: 0 }, { foodId: null, kcal: 0 }]), false);
});

test('editBody : corrige ou vide un champ, refuse de tout vider', () => {
  const body = [{ id: 'a', date: '2026-12-20', weight: 79.5, waist: 88 }];
  assert.equal(editBody(body, 'a', { weight: 79.45, waist: null }), true);
  assert.deepEqual(body[0], { id: 'a', date: '2026-12-20', weight: 79.45, waist: null });
  assert.equal(editBody(body, 'a', { weight: null, waist: null }), false);
  assert.equal(body[0].weight, 79.45);
  assert.equal(editBody(body, 'absent', { weight: 80, waist: null }), false);
});

test('removeBodyRow : annulable', () => {
  const s = { body: [{ id: 'a' }, { id: 'b' }] };
  const r = removeBodyRow(s, 'a');
  assert.equal(s.body.length, 1);
  r.undo();
  assert.deepEqual(s.body.map((b) => b.id), ['a', 'b']);
});

/** Tous les modules chargés par js/app.js, avec leurs imports { fichier: [{ from, names }] }. */
function moduleGraph() {
  const graph = {}, todo = ['js/app.js'];
  while (todo.length) {
    const f = todo.pop();
    if (graph[f]) continue;
    graph[f] = [...readFileSync(f, 'utf8').matchAll(/^import \{([^}]*)\} from '(\.[^']+)';/gm)]
      .map((m) => ({ from: posix.join(posix.dirname(f), m[2]), names: m[1].split(',').map((n) => n.trim()).filter(Boolean) }));
    todo.push(...graph[f].map((i) => i.from));
  }
  return graph;
}

test('modules : chaque nom importé est bien exporté', () => {
  const graph = moduleGraph();
  assert.ok(Object.keys(graph).length > 15);
  for (const [f, imports] of Object.entries(graph)) for (const { from, names } of imports) {
    const src = readFileSync(from, 'utf8');
    for (const n of names) assert.match(src, new RegExp(`export (async )?(function|const|let) ${n.replace('$', '\\$')}(?![\\w$])`), `${f} importe ${n} de ${from}`);
  }
});

test('sw.js : tous les fichiers de l\'appli sont précachés, à la même version que version.js', () => {
  const sw = readFileSync('sw.js', 'utf8');
  for (const f of [...Object.keys(moduleGraph()), 'css/style.css', 'vendor/zxing-library-0.21.3.min.js']) assert.ok(sw.includes(`'${f}'`), f);
  assert.equal(sw.match(/const VERSION = '(v\d+)'/)[1], readFileSync('js/version.js', 'utf8').match(/APP_VERSION = '(v\d+)'/)[1]);
});
