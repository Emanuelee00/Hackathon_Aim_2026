import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentsOf, findClient, plain } from './clients.js';

test('a client is found whatever its accents, case and spaces', () => {
  assert.equal(plain('  La Régie   de QUARTIER '), 'la regie de quartier');
  const clients = [{ id: 'regie', name: 'La Régie de quartier' }];
  assert.equal(findClient(clients, 'LA REGIE DE QUARTIER').id, 'regie');
  assert.equal(findClient(clients, 'Autre'), undefined);
});

test('a client card gathers its quotes and invoices, the latest first', () => {
  const client = { id: 'soleil', name: 'Atelier Soleil' };
  const quotes = [{ number: 'DE-2026-001', date: '2026-03-02', client: 'soleil' }, { number: 'DE-2026-002', date: '2026-03-03', client: 'autre', name: 'Autre' }];
  const invoices = [
    { number: 'FA-2026-001', date: '2026-03-04', client: 'soleil', quote: 'DE-2026-001' },
    { number: 'FA-2026-005', date: '2026-05-01', client: '', name: 'ATELIER SOLEIL' },
  ];
  const mine = documentsOf(client, quotes, invoices);
  assert.deepEqual(mine.quotes.map(entry => entry.number), ['DE-2026-001']);
  assert.deepEqual(mine.invoices.map(entry => entry.number), ['FA-2026-005', 'FA-2026-001']);
});
