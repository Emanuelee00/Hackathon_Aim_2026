import { useEffect, useRef, useState } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';
import { Popover } from '../../funding/table/TableMenus.jsx';
import { euros, frDate } from '../accounting/accounting.js';
import { downloadDoc } from '../invoicing/documentsApi.js';
import { amountOf, filterEntries, importHistory, isCredit, leftToPay, loadHistory, removeEntry, saveEntry, summary, yearsOf } from './history.js';

const KINDS = { facture: 'Factures', devis: 'Devis' };
const STATUSES = { '': 'Toutes', due: 'À encaisser', paid: 'Payées' };

function Totals({ kind, entries }) {
  if (kind === 'devis') {
    const total = entries.reduce((sum, entry) => sum + amountOf(entry), 0);
    return <div className="history-totals"><div><small>Devis</small><strong>{entries.length}</strong></div><div><small>Montant total</small><strong>{euros(total)}</strong></div></div>;
  }
  const { invoiced, credits, net, toCollect } = summary(entries);
  return <div className="history-totals">
    <div><small>Facturé</small><strong>{euros(invoiced)}</strong></div>
    <div><small>Avoirs</small><strong>− {euros(credits)}</strong></div>
    <div><small>Net</small><strong>{euros(net)}</strong></div>
    <div className={toCollect ? 'history-due' : ''}><small>À encaisser</small><strong>{euros(toCollect)}</strong></div>
  </div>;
}

// One quote or invoice: sent, paid (an invoice), its PDF again, out of the history.
export function HistoryRow({ kind, entry, onSave, onRemove, onError }) {
  const credit = isCredit(entry);
  const toggle = flag => onSave({ ...entry, [flag]: !entry[flag] });
  const word = kind === 'devis' ? 'le devis' : 'la facture';
  return <tr className={credit ? 'history-credit' : ''}>
    <td><strong>{entry.number}</strong><small>{frDate(entry.date)}</small></td>
    <td><strong>{entry.name}</strong><small>{[entry.nature, entry.quote && `Devis n° ${entry.quote}`, !entry.lines.length && 'sans prestation écrite'].filter(Boolean).join(' · ')}</small></td>
    <td className="history-amount">{credit ? '− ' : ''}{euros(amountOf(entry))}{kind === 'facture' && leftToPay(entry) > 0 && <small>reste {euros(leftToPay(entry))}</small>}</td>
    <td><label className="history-flag"><input type="checkbox" checked={!!entry.sent} onChange={() => toggle('sent')} />{kind === 'devis' ? 'Envoyé' : 'Envoyée'}</label>
      {kind === 'facture' && !credit && <label className="history-flag"><input type="checkbox" checked={!!entry.paid} onChange={() => toggle('paid')} />Payée</label>}</td>
    <td className="history-actions">
      {!credit && entry.lines.length > 0 && <button type="button" className="funding-menu-button" aria-label={`Télécharger ${word} ${entry.number} en PDF`} title="Télécharger en PDF" onClick={() => downloadDoc(kind, entry, 'pdf').catch(problem => onError(problem.message))}><Icon name="download" size={15} /></button>}
      {onRemove && <Popover label={`Retirer ${entry.number} de l’historique`} icon="trash" up danger>{close => <div className="funding-remove">
        <p><b>Retirer {entry.number} de l’historique ?</b> Le document n’est pas annulé pour autant (pour une facture : un avoir).</p>
        <div><button type="button" className="button button-small funding-remove-yes" onClick={() => { close(); onRemove(entry); }}>Oui, retirer</button><button type="button" className="button button-quiet button-small" onClick={close}>Annuler</button></div>
      </div>}</Popover>}
    </td>
  </tr>;
}

export function HistoryTable({ kind, entries, onSave, onRemove, onError }) {
  return <table className="history-table"><thead><tr><th scope="col">N° · date</th><th scope="col">Client · prestation</th><th scope="col">Montant</th><th scope="col">Suivi</th><th scope="col" aria-label="Actions" /></tr></thead>
    <tbody>{entries.map(entry => <HistoryRow key={entry.number} kind={kind} entry={entry} onSave={onSave} onRemove={onRemove} onError={onError} />)}</tbody></table>;
}

function importMessage(result) {
  const part = (count, one, many) => `${count} ${count > 1 ? many : one}`;
  const { facture = {}, devis = {} } = result;
  const refused = [...(facture.refused || []), ...(devis.refused || [])];
  return `${part(facture.added || 0, 'facture ajoutée', 'factures ajoutées')}, ${part(devis.added || 0, 'devis ajouté', 'devis ajoutés')}`
    + `${facture.known || devis.known ? ` (${(facture.known || 0) + (devis.known || 0)} déjà là)` : ''}${refused.length ? ` ; illisibles : ${refused.join(', ')}` : ''}. Les fiches clients sont à jour.`;
}

// « Historique »: every invoice and quote issued, with where it stands; imported from the « Facturation » workbook or
// added when a document is downloaded.
export default function History() {
  const [kind, setKind] = useState('facture');
  const [entries, setEntries] = useState(null);
  const [filters, setFilters] = useState({ year: String(new Date().getFullYear()), query: '', status: '' });
  const [message, setMessage] = useState('');
  const fileInput = useRef(null);
  const reload = () => loadHistory(kind).then(setEntries, problem => setMessage(problem.message));
  useEffect(() => { setEntries(null); reload(); }, [kind]);
  const set = key => event => setFilters(current => ({ ...current, [key]: event.target.value }));
  const save = entry => { setEntries(current => current.map(item => (item.number === entry.number ? entry : item))); saveEntry(kind, entry).catch(problem => { setMessage(problem.message); reload(); }); };
  const remove = entry => removeEntry(kind, entry.number).then(reload, problem => setMessage(problem.message));
  const importFile = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    try { setMessage(importMessage(await importHistory(file))); reload(); } catch (problem) { setMessage(problem.message); }
  };
  const shown = entries ? filterEntries(entries, kind === 'devis' ? { ...filters, status: '' } : filters).reverse() : [];
  return <section className="history">
    <div className="history-tools">
      <div className="history-kinds" role="tablist" aria-label="Documents">{Object.entries(KINDS).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={kind === id} className={`chip${kind === id ? ' active' : ''}`} onClick={() => setKind(id)}>{label}</button>)}</div>
      <select value={filters.year} onChange={set('year')} aria-label="Année"><option value="">Toutes les années</option>{[...new Set([filters.year, ...yearsOf(entries || [])])].filter(Boolean).map(year => <option key={year} value={year}>{year}</option>)}</select>
      {kind === 'facture' && <select value={filters.status} onChange={set('status')} aria-label="Paiement">{Object.entries(STATUSES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>}
      <input type="search" value={filters.query} onChange={set('query')} placeholder="Client, numéro…" aria-label="Rechercher" />
      <span className="history-files"><input ref={fileInput} type="file" accept=".xlsx" hidden onChange={importFile} />
        <button type="button" className="button button-quiet button-small" onClick={() => fileInput.current.click()}><Icon name="file" size={16} />Importer depuis Excel</button>
        <a className="button button-quiet button-small" href="/api/historique/excel" title="Une nouvelle copie du fichier « Facturation » (onglets Factures et Devis), à réimporter si besoin"><Icon name="download" size={16} />Télécharger (Excel)</a></span>
    </div>
    {message && <p className="notice" role="status">{message}</p>}
    {!entries ? <p className="doc-hint">Chargement…</p> : <>
      <Totals kind={kind} entries={filterEntries(entries, { ...filters, status: '' })} />
      {shown.length
        ? <HistoryTable kind={kind} entries={shown} onSave={save} onRemove={remove} onError={setMessage} />
        : <p className="doc-hint">{entries.length ? 'Aucun document pour ces filtres.' : 'L’historique est vide : importez le fichier « Facturation » (onglets « Factures » et « Devis »), ou téléchargez un document puis acceptez de l’ajouter.'}</p>}
    </>}
  </section>;
}
