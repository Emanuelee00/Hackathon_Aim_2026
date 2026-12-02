import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addColumn, choiceCounts, insertRow, numberOf, removeColumn, replacedRows, sortRows } from './impact.js';

const CHOICES = ['On le mesure déjà', 'On ne le fait pas encore mais on pourrait', 'On ne le fait pas car pas pertinent'];
const indicators = {
  id: 't1', title: 'BENENOVA', columns: [{ key: 'c0', label: 'Indicateur', kind: 'text' }, { key: 'c1', label: 'Choix', kind: 'choice' }, { key: 'c2', label: 'Commentaire libre', kind: 'text' }],
  rows: [{ id: 'a', kind: 'part', c0: 'Votre activité', c1: CHOICES[0] }, { id: 'b', c0: 'Ouvertures', c1: CHOICES[0] }, { id: 'c', c0: 'Bénévoles', c1: CHOICES[1] }, { id: 'd', c0: 'Voisins' }],
};
const perPerson = {
  id: 't1', title: 'HAS', columns: [{ key: 'c0', label: 'Repère (sans nom)', kind: 'text' }, { key: 'c1', label: 'Date d’arrivée', kind: 'date' }, { key: 'c2', label: 'Cause de départ', kind: 'text' }],
  rows: [{ id: 'x', kind: 'choices', c0: 'Pour chaque dame hébergée', c1: CHOICES[0], c2: CHOICES[2] }, { id: 'y', c0: 'Dame A', c1: '2026-11-02', c2: CHOICES[2] }],
};

test('a figure written like in French is a number, text is not', () => {
  assert.equal(numberOf('1 200'), 1200);
  assert.equal(numberOf('3,5'), 3.5);
  assert.equal(numberOf(''), null);
  assert.equal(numberOf('Soirée sista'), null);
});

test('the « Choix » answers are counted, part titles and plain cells left out', () => {
  assert.deepEqual(choiceCounts([indicators, perPerson], CHOICES), { [CHOICES[0]]: 2, [CHOICES[1]]: 1, [CHOICES[2]]: 1 });
});

test('a new column goes before « Commentaire libre », with a free key', () => {
  const table = addColumn(indicators, 'Juin');
  assert.deepEqual(table.columns.map(column => column.label), ['Indicateur', 'Choix', 'Juin', 'Commentaire libre']);
  assert.equal(table.columns[2].key, 'c3');
  assert.deepEqual(addColumn(perPerson, 'Suivi').columns.at(-1).label, 'Suivi');
});

test('numbers sort as numbers, empty cells last', () => {
  const rows = [{ id: 'a', c1: '9' }, { id: 'b' }, { id: 'c', c1: '10' }];
  assert.deepEqual(sortRows(rows, { key: 'c1', direction: 'asc' }).map(row => row.id), ['a', 'c', 'b']);
  assert.deepEqual(sortRows(rows, { key: 'c1', direction: 'desc' }).map(row => row.id), ['c', 'a', 'b']);
});

test('an import says how many written lines it would replace', () => {
  assert.equal(replacedRows([indicators], [{ id: 't1', rows: [] }, { id: 't2', rows: [] }]), 4);
});

test('a removed column takes its cells with it, the first column stays', () => {
  const table = removeColumn(indicators, 'c2');
  assert.deepEqual(table.columns.map(column => column.key), ['c0', 'c1']);
  assert.ok(table.rows.every(row => !('c2' in row)));
  assert.equal(removeColumn(indicators, 'c0'), indicators);
});

test('a new line goes under the chosen one, or at the end', () => {
  const under = insertRow(indicators, 'b');
  assert.deepEqual(under.table.rows.map(row => row.id), ['a', 'b', under.id, 'c', 'd']);
  const end = insertRow(indicators);
  assert.equal(end.table.rows.at(-1).id, end.id);
});
