// The quotes and invoices issued (backend/features/equipe/quotes/history): read, keep, mark sent or paid, import the
// team's « Facturation » workbook, and what the page counts from them. kind: « devis » or « facture ».
import { toBody } from '../accounting/accounting.js';
import { forgetClients } from '../clients/clients.js';

async function call(path, options = {}) {
  const init = options.body && !(options.body instanceof FormData) ? { ...options, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : options;
  const response = await fetch(`/api/historique${path}`, init).catch(() => null);
  if (!response) throw new Error('Le serveur est injoignable. Réessayez dans un instant.');
  if (!response.ok) {
    const detail = await response.json().then(data => (typeof data.detail === 'string' ? data.detail : ''), () => '');
    throw new Error(detail || (response.status === 422 ? 'Le numéro doit être de la forme FA-2026-021, DE-2026-011 ou AV-2026-02.' : 'L’opération a échoué.'));
  }
  return response.status === 204 ? null : response.json();
}

export const loadHistory = kind => call(`/${kind}`);
export const saveEntry = (kind, entry) => { forgetClients(); return call(`/${kind}/${encodeURIComponent(entry.number)}`, { method: 'PUT', body: entry }); };
export const removeEntry = (kind, number) => call(`/${kind}/${encodeURIComponent(number)}`, { method: 'DELETE' });

// A document just downloaded, as the history keeps it (on its client's card); a payment already known stays.
export const keepDocument = (kind, doc, email = '') => saveEntry(kind, { ...toBody(kind, doc), email });

export function importHistory(file) {
  forgetClients();
  const body = new FormData();
  body.append('file', file);
  return call('/import', { method: 'POST', body });
}

export const isCredit = entry => entry.number.startsWith('AV');
export const amountOf = entry => Math.round(entry.lines.reduce((sum, line) => sum + line.quantity * line.unit_price * 100, 0)) / 100;
export const leftToPay = entry => (entry.paid || isCredit(entry) ? 0 : Math.round((amountOf(entry) - (entry.deposit || 0)) * 100) / 100);
export const yearsOf = entries => [...new Set(entries.map(entry => entry.date.slice(0, 4)))].sort().reverse();

// Invoiced, credited back, net, and still to collect.
export function summary(entries) {
  const sum = list => Math.round(list.reduce((total, entry) => total + amountOf(entry) * 100, 0)) / 100;
  const invoiced = sum(entries.filter(entry => !isCredit(entry)));
  const credits = sum(entries.filter(isCredit));
  const toCollect = Math.round(entries.reduce((total, entry) => total + leftToPay(entry) * 100, 0)) / 100;
  return { invoiced, credits, net: Math.round((invoiced - credits) * 100) / 100, toCollect };
}

// The year, a client or number typed, and « à encaisser » or « payées ».
export function filterEntries(entries, { year, query, status }) {
  const text = query.trim().toLocaleLowerCase('fr');
  return entries.filter(entry => (!year || entry.date.startsWith(year))
    && (!text || `${entry.number} ${entry.name} ${entry.nature}`.toLocaleLowerCase('fr').includes(text))
    && (status !== 'due' || leftToPay(entry) > 0)
    && (status !== 'paid' || (entry.paid && !isCredit(entry))));
}
