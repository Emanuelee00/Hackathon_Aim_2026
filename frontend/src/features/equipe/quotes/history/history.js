// The history of the invoices issued (backend/features/equipe/quotes/history): read, add, mark paid, import the team's
// « Facturation » workbook, and what the page counts from it.
import { toBody } from '../accounting/accounting.js';

async function call(path, options = {}) {
  const init = options.body && !(options.body instanceof FormData) ? { ...options, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : options;
  const response = await fetch(`/api/factures${path}`, init).catch(() => null);
  if (!response) throw new Error('Le serveur est injoignable. Réessayez dans un instant.');
  if (!response.ok) {
    const detail = await response.json().then(data => (typeof data.detail === 'string' ? data.detail : ''), () => '');
    throw new Error(detail || (response.status === 422 ? 'Le numéro doit être de la forme FA-2026-021 (ou AV-… pour un avoir).' : 'L’opération a échoué.'));
  }
  return response.status === 204 ? null : response.json();
}

export const loadHistory = () => call('');
export const saveEntry = entry => call(`/${encodeURIComponent(entry.number)}`, { method: 'PUT', body: entry });
export const removeEntry = number => call(`/${encodeURIComponent(number)}`, { method: 'DELETE' });

// An invoice just downloaded, as the history keeps it; its payment, if already known, stays as it was.
export const keepInvoice = (doc, email = '') => saveEntry({ ...toBody('facture', doc), email });

export function importHistory(file) {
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
