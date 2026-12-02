import { useEffect, useState } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';
import { Popover } from '../../funding/table/TableMenus.jsx';
import { euros } from '../accounting/accounting.js';
import { HistoryTable } from '../history/History.jsx';
import { amountOf, leftToPay, loadHistory, saveEntry } from '../history/history.js';
import { documentsOf, loadClients, plain, removeClient, saveClient } from './clients.js';

const FIELDS = [['name', 'Nom *', 'doc-wide'], ['address', 'Adresse', 'doc-wide'], ['postal_code', 'Code postal'], ['city', 'Ville'], ['email', 'Adresse e-mail'], ['phone', 'Téléphone']];

// A client's card: its details (saved when a field is left), its quotes and invoices, a new document for it.
function Card({ client, documents, onSave, onRemove, onNew, onEntry, onError }) {
  const [draft, setDraft] = useState(client);
  useEffect(() => setDraft(client), [client]);
  const leave = () => { if (JSON.stringify(draft) !== JSON.stringify(client) && draft.name.trim()) onSave(draft); };
  const { quotes, invoices } = documents;
  const due = invoices.reduce((sum, entry) => sum + leftToPay(entry), 0);
  return <section className="panel client-card">
    <div className="client-head"><h3>{client.name}</h3>
      <span className="client-new"><button type="button" className="button button-dark button-small" onClick={() => onNew('devis', draft)}><Icon name="plus" size={15} />Nouveau devis</button>
        <button type="button" className="button button-quiet button-small" onClick={() => onNew('facture', draft)}><Icon name="plus" size={15} />Nouvelle facture</button>
        <Popover label={`Supprimer la fiche ${client.name}`} icon="trash" up danger>{close => <div className="funding-remove">
          <p><b>Supprimer la fiche ?</b> Ses devis et factures restent dans l’historique.</p>
          <div><button type="button" className="button button-small funding-remove-yes" onClick={() => { close(); onRemove(client); }}>Oui, supprimer</button><button type="button" className="button button-quiet button-small" onClick={close}>Annuler</button></div>
        </div>}</Popover></span></div>
    <div className="client-fields">{FIELDS.map(([key, label, wide]) => <label key={key} className={`field ${wide || ''}`}><span>{label}</span>
      <input value={draft[key] || ''} onChange={event => setDraft(current => ({ ...current, [key]: event.target.value }))} onBlur={leave} /></label>)}
      <label className="field doc-wide"><span>Notes</span><textarea rows={2} value={draft.note || ''} onChange={event => setDraft(current => ({ ...current, note: event.target.value }))} onBlur={leave} /></label></div>
    <div className="history-totals">
      <div><small>Devis</small><strong>{quotes.length}</strong></div>
      <div><small>Facturé</small><strong>{euros(invoices.reduce((sum, entry) => sum + amountOf(entry) * (entry.number.startsWith('AV') ? -1 : 1), 0))}</strong></div>
      <div className={due ? 'history-due' : ''}><small>À encaisser</small><strong>{euros(due)}</strong></div>
    </div>
    <h4>Devis</h4>
    {quotes.length ? <HistoryTable kind="devis" entries={quotes} onSave={entry => onEntry('devis', entry)} onError={onError} /> : <p className="doc-hint">Aucun devis.</p>}
    <h4>Factures</h4>
    {invoices.length ? <HistoryTable kind="facture" entries={invoices} onSave={entry => onEntry('facture', entry)} onError={onError} /> : <p className="doc-hint">Aucune facture.</p>}
  </section>;
}

// « Clients »: a card per client, made when one of its quotes or invoices joins the history (or by hand).
export default function Clients({ onNew }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState('');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const reload = () => Promise.all([loadClients(), loadHistory('devis'), loadHistory('facture')])
    .then(([clients, quotes, invoices]) => setData({ clients, quotes, invoices }), problem => setMessage(problem.message));
  useEffect(() => { reload(); }, []);
  if (!data) return <p className="doc-hint">{message || 'Chargement…'}</p>;
  const shown = data.clients.filter(client => plain(`${client.name} ${client.city} ${client.email}`).includes(plain(query)));
  const client = data.clients.find(item => item.id === open);
  const fail = problem => { setMessage(problem.message); reload(); };
  const save = card => saveClient(card).then(reload, fail);
  const create = () => {
    const name = query.trim() || 'Nouveau client';
    const id = `${plain(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client'}-${Date.now().toString(36)}`;
    saveClient({ id, name, address: '', postal_code: '', city: '', email: '', phone: '', note: '' }).then(() => { setOpen(id); reload(); }, fail);
  };
  const entry = (kind, item) => saveEntry(kind, item).then(reload, fail);
  return <section className="clients">
    <aside className="client-list">
      <div className="client-search"><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher un client…" aria-label="Rechercher un client" />
        <button type="button" className="button button-quiet button-small" onClick={create}><Icon name="plus" size={15} />Fiche</button></div>
      {message && <p className="notice" role="status">{message}</p>}
      <ul>{shown.map(item => {
        const { quotes, invoices } = documentsOf(item, data.quotes, data.invoices);
        return <li key={item.id}><button type="button" aria-pressed={open === item.id} onClick={() => setOpen(item.id)}><strong>{item.name}</strong><small>{[item.city, `${quotes.length} devis`, `${invoices.length} facture${invoices.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</small></button></li>;
      })}</ul>
      {!data.clients.length && <p className="doc-hint">Aucune fiche : importez le fichier « Facturation » dans l’onglet Historique, elles se créent toutes seules.</p>}
    </aside>
    {client
      ? <Card client={client} documents={documentsOf(client, data.quotes, data.invoices)} onSave={save} onRemove={card => removeClient(card.id).then(() => { setOpen(''); reload(); }, fail)} onNew={onNew} onEntry={entry} onError={setMessage} />
      : <p className="doc-hint client-empty">Choisissez un client pour voir sa fiche, ses devis et ses factures.</p>}
  </section>;
}
