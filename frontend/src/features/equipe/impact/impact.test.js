import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerWeek, combinedRows, filterRows, mondayOf, numberOf, questionGroups, replacedRows, shiftWeek, sortRows, totals } from './impact.js';

const sheet = { id: 'indicators', columns: [{ key: 'week', kind: 'date' }, { key: 'people', kind: 'number' }, { key: 'notes', kind: 'text' }] };
const structures = [{ id: 'has', name: 'HAS' }, { id: 'just', name: 'JUST' }];
const tables = {
  has: { indicators: [{ id: '1', people: '1 200' }, { id: '2', people: '3,5' }, { id: '3', people: 'beaucoup' }] },
  just: { indicators: [{ id: '1', people: '10' }] },
};

test('a figure written like in French is a number, text is not', () => {
  assert.equal(numberOf('1 200'), 1200);
  assert.equal(numberOf('3,5'), 3.5);
  assert.equal(numberOf(''), null);
  assert.equal(numberOf('environ 20'), null);
});

test('the number columns add up for each structure and for the whole place', () => {
  const result = totals(sheet, structures, tables);
  assert.deepEqual(result.columns.map(column => column.key), ['people']);
  assert.deepEqual(result.rows.map(row => row.values.people), [1203.5, 10]);
  assert.equal(result.all.people, 1213.5);
});

test('the team sees every structure in one table, each line saying whose it is', () => {
  const rows = combinedRows(structures, tables, 'indicators');
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.at(-1), { id: 'just/1', people: '10', structure: 'JUST' });
  assert.deepEqual(filterRows(rows, 'just').map(row => row.id), ['just/1']);
});

test('numbers sort as numbers, empty cells last', () => {
  const rows = [{ id: 'a', people: '9' }, { id: 'b' }, { id: 'c', people: '10' }];
  const kinds = { people: 'number' };
  assert.deepEqual(sortRows(rows, { key: 'people', direction: 'asc' }, kinds).map(row => row.id), ['a', 'c', 'b']);
  assert.deepEqual(sortRows(rows, { key: 'people', direction: 'desc' }, kinds).map(row => row.id), ['c', 'a', 'b']);
});

test('an import says how many written lines it would replace', () => {
  assert.equal(replacedRows(tables.has, { indicators: [], lists: [] }), 3);
});

test('weeks start on Monday and move by seven days', () => {
  assert.equal(mondayOf(new Date(2026, 11, 2)), '2026-11-30');
  assert.equal(mondayOf(new Date(2026, 10, 30)), '2026-11-30');
  assert.equal(shiftWeek('2026-11-30', 1), '2026-12-07');
  assert.equal(shiftWeek('2026-11-30', -1), '2026-11-23');
});

test('questions are grouped by the part written before « · »', () => {
  const sheet = { columns: [{ key: 'week', label: 'Semaine du' }, { key: 'a', label: 'Coworking · Inscriptions' }, { key: 'b', label: 'Coworking · Actifs' }, { key: 'c', label: 'Récit libre' }] };
  assert.deepEqual(questionGroups(sheet).map(group => [group.title, group.questions.map(item => item.question)]), [['Coworking', ['Inscriptions', 'Actifs']], ['', ['Récit libre']]]);
});

test('an answer changes its week, or starts the week at the first answer', () => {
  const rows = [{ id: '1', week: '2026-11-30', a: 'x' }];
  assert.deepEqual(answerWeek(rows, '2026-11-30', 'a', 'y'), [{ id: '1', week: '2026-11-30', a: 'y' }]);
  const added = answerWeek(rows, '2026-12-07', 'a', 'z');
  assert.equal(added.length, 2);
  assert.equal(added[1].week, '2026-12-07');
  assert.equal(answerWeek(rows, '2026-12-07', 'a', ''), rows);
});
