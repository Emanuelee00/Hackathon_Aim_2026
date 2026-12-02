import { useEffect, useRef, useState } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';
import { Popover } from '../../funding/table/TableMenus.jsx';
import { euros, frDate } from '../accounting/accounting.js';
import { downloadDoc } from '../invoicing/documentsApi.js';
import { amountOf, filterEntries, importHistory, isCredit, leftToPay, loadHistory, removeEntry, saveEntry, summary, yearsOf } from './history.js';

const STATUSES = { '': 'Toutes', due: 'À encaisser', paid: 'Payées' };

function Totals({ entries }) {
  const { invoiced, credits, net, toCollect } = summary(entries);
  return <div className="history-totals">
    <div><small>Facturé</small><strong>{euros(invoiced)}</strong></div>
    <div><small>Avoirs</small><strong>− {euros(credits)}</strong></div>
    <div><small>Net</small><strong>{euros(net)}</strong></div>
    <div className={toCollect ? 'history-due' : ''}><small>À encaisser</small><strong>{euros(toCollect)}</strong></div>
  </div>;
}

function Row({ entry, onSave, onRemove, onError }) {
  const credit = isCredit(entry);
  const toggle = flag => onSave({ ...entry, [flag]: !entry[flag] });
  return <tr className={credit ? 'history-credit' : ''}>
    <td><strong>{entry.number}</strong><small>{frDate(entry.date)}</small></td>
    <td><strong>{entry.name}</strong><small>{entry.nature}</small></td>
    <td className="history-amount">{credit ? '− ' : ''}{euros(amountOf(entry))}{leftToPay(entry) > 0 && <small>reste {euros(leftToPay(entry))}</small>}</td>
    <td><label className="history-flag"><input type="checkbox" checked={!!entry.sent} onChange={() => toggle('sent')} />Envoyée</label>
      {!credit && <label className="history-flag"><input type="checkbox" checked={!!entry.paid} onChange={() => toggle('paid')} />Payée</label>}</td>
    <td className="history-actions">
      {!credit && <button type="button" className="funding-menu-button" aria-label={`Télécharger la facture ${entry.number} en PDF`} title="Télécharger en PDF" onClick={() => downloadDoc('facture', entry, 'pdf').catch(problem => onError(problem.message))}><Icon name="download" size={15} /></button>}
      <Popover label={`Retirer ${entry.number} de l’historique`} icon="trash" up danger>{close => <div className="funding-remove">
        <p><b>Retirer {entry.number} de l’historique ?</b> La facture n’est pas annulée pour autant (pour cela : un avoir).</p>
        <div><button type="button" className="button button-small funding-remove-yes" onClick={() => { close(); onRemove(entry); }}>Oui, retirer</button><button type="button" className="button button-quiet button-small" onClick={close}>Annuler</button></div>
      </div>}</Popover>
    </td>
  </tr>;
}

// « Historique des factures »: every invoice issued, with its payment; imported from the « Facturation » workbook or
// added when an invoice is downloaded.
export default function History() {
  const [entries, setEntries] = useState(null);
  const [filters, setFilters] = useState({ year: String(new Date().getFullYear()), query: '', status: '' });
  const [message, setMessage] = useState('');
  const fileInput = useRef(null);
  const reload = () => loadHistory().then(setEntries, problem => setMessage(problem.message));
  useEffect(() => { reload(); }, []);
  if (!entries) return <p className="doc-hint">{message || 'Chargement…'}</p>;
  const shown = filterEntries(entries, filters).reverse();
  const set = key => event => setFilters(current => ({ ...current, [key]: event.target.value }));
  const save = entry => { setEntries(current => current.map(item => (item.number === entry.number ? entry : item))); saveEntry(entry).catch(problem => { setMessage(problem.message); reload(); }); };
  const remove = entry => removeEntry(entry.number).then(reload, problem => setMessage(problem.message));
  const importFile = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    try {
      const { added, known, refused } = await importHistory(file);
      setMessage(`${added} facture${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}${known ? `, ${known} déjà dans l’historique` : ''}${refused.length ? ` ; illisibles : ${refused.join(', ')}` : ''}.`);
      reload();
    } catch (problem) { setMessage(problem.message); }
  };
  const years = yearsOf(entries);
  return <section className="history">
    <div className="history-tools">
      <select value={filters.year} onChange={set('year')} aria-label="Année"><option value="">Toutes les années</option>{[...new Set([filters.year, ...years])].filter(Boolean).map(year => <option key={year} value={year}>{year}</option>)}</select>
      <select value={filters.status} onChange={set('status')} aria-label="Paiement">{Object.entries(STATUSES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      <input type="search" value={filters.query} onChange={set('query')} placeholder="Client, numéro…" aria-label="Rechercher" />
      <span className="history-files"><input ref={fileInput} type="file" accept=".xlsx" hidden onChange={importFile} />
        <button type="button" className="button button-quiet button-small" onClick={() => fileInput.current.click()}><Icon name="file" size={16} />Importer depuis Excel</button>
        <a className="button button-quiet button-small" href="/api/factures/excel"><Icon name="download" size={16} />Exporter (Excel)</a></span>
    </div>
    {message && <p className="notice" role="status">{message}</p>}
    <Totals entries={filterEntries(entries, { ...filters, status: '' })} />
    {shown.length
      ? <table className="history-table"><thead><tr><th scope="col">N° · date</th><th scope="col">Client · prestation</th><th scope="col">Montant</th><th scope="col">Suivi</th><th scope="col" aria-label="Actions" /></tr></thead>
        <tbody>{shown.map(entry => <Row key={entry.number} entry={entry} onSave={save} onRemove={remove} onError={setMessage} />)}</tbody></table>
      : <p className="doc-hint">{entries.length ? 'Aucune facture pour ces filtres.' : 'L’historique est vide : importez le fichier « Facturation » (onglet « Factures »), ou téléchargez une facture puis acceptez de l’ajouter.'}</p>}
  </section>;
}
