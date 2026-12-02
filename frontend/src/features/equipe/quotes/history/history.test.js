import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientsOf, filterEntries, findClient, leftToPay, summary, yearsOf } from './history.js';

const line = (quantity, unit_price) => ({ designation: 'Location', quantity, unit_price });
const entries = [
  { number: 'FA-2026-001', date: '2026-03-04', name: 'Atelier Soleil', nature: 'Séminaire', lines: [line(1, 550), line(15, 15)], deposit: 0, paid: true },
  { number: 'FA-2026-002', date: '2026-03-09', name: 'Danse du lundi', nature: 'Chapelle', lines: [line(4, 35)], deposit: 40, paid: false },
  { number: 'AV-2026-01', date: '2026-03-10', name: 'Atelier Soleil', nature: 'Avoir', lines: [line(1, 550)], deposit: 0, paid: true },
  { number: 'FA-2025-030', date: '2025-12-20', name: 'Autre', nature: '', lines: [line(1, 100)], deposit: 0, paid: false },
];

test('the history counts what was invoiced, credited back and is left to collect', () => {
  assert.deepEqual(summary(entries), { invoiced: 1015, credits: 550, net: 465, toCollect: 200 });
  assert.equal(leftToPay(entries[1]), 100);
  assert.equal(leftToPay(entries[2]), 0);
});

test('the history filters by year, text and payment', () => {
  assert.deepEqual(yearsOf(entries), ['2026', '2025']);
  const numbers = filters => filterEntries(entries, { year: '', query: '', status: '', ...filters }).map(entry => entry.number);
  assert.deepEqual(numbers({ year: '2026', status: 'due' }), ['FA-2026-002']);
  assert.deepEqual(numbers({ query: 'soleil' }), ['FA-2026-001', 'AV-2026-01']);
  assert.deepEqual(numbers({ status: 'paid' }), ['FA-2026-001']);
});

test('the clients already invoiced come back with their latest address and an e-mail', () => {
  const withDetails = [
    { ...entries[0], address: '1 rue Ancienne', city: 'Marseille', postal_code: '13001', email: 'soleil@exemple.org' },
    { ...entries[2], address: '2 rue Nouvelle', city: 'Marseille', postal_code: '13002', email: '' },
    { ...entries[1], address: '', city: '', postal_code: '', email: 'danse@exemple.org' },
  ];
  const clients = clientsOf(withDetails);
  assert.deepEqual(clients.map(client => client.name), ['Atelier Soleil', 'Danse du lundi']);
  assert.equal(clients[0].address, '2 rue Nouvelle');
  assert.equal(clients[0].email, 'soleil@exemple.org');
  assert.equal(findClient(clients, ' atelier soleil ').city, 'Marseille');
});
