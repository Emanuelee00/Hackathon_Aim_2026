// The client cards (backend/features/equipe/quotes/clients): each client with its quotes and invoices. A quote or an
// invoice kept in the history makes its client's card, or finds it by name.
import { useEffect, useState } from 'react';

async function call(path, options = {}) {
  const init = options.body ? { ...options, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : options;
  const response = await fetch(`/api/clients${path}`, init).catch(() => null);
  if (!response) throw new Error('Le serveur est injoignable. Réessayez dans un instant.');
  if (!response.ok) {
    const detail = await response.json().then(data => (typeof data.detail === 'string' ? data.detail : ''), () => '');
    throw new Error(detail || 'Vérifiez la fiche : le nom est obligatoire.');
  }
  return response.status === 204 ? null : response.json();
}

export const loadClients = () => call('');
export const saveClient = client => { forgetClients(); return call(`/${client.id}`, { method: 'PUT', body: client }); };
export const removeClient = id => { forgetClients(); return call(`/${id}`, { method: 'DELETE' }); };

// « La Régie de quartier » and « LA REGIE DE QUARTIER » are one client, as on the server.
export const plain = name => String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').split(/\s+/).filter(Boolean).join(' ');
export const findClient = (clients, name) => clients.find(client => plain(client.name) === plain(name));

// A client's quotes and invoices, the latest first; each invoice with the quote it follows, when there is one.
export function documentsOf(client, quotes, invoices) {
  const mine = entry => entry.client === client.id || (!entry.client && plain(entry.name) === plain(client.name));
  const latest = (a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number);
  return { quotes: quotes.filter(mine).sort(latest), invoices: invoices.filter(mine).sort(latest) };
}

// Read once per page: the cards give the clients suggested in the quote, invoice and e-mail fields.
let request = null;
export const forgetClients = () => { request = null; };
export function useKnownClients() {
  const [clients, setClients] = useState([]);
  useEffect(() => {
    request ||= loadClients().catch(() => { request = null; return []; });
    request.then(setClients);
  }, []);
  return clients;
}
