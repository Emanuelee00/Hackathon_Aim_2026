import { useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { Popover } from '../funding/table/TableMenus.jsx';
import { TextCell } from '../prospection/SheetTable.jsx';
import { MonthPicker } from './ImpactSheets.jsx';
import { monthLabel, placeTotal, sourceFigure } from './impact.js';

const NONE = '';

// What a structure can give a total: a line of its indicator lists (its figure for the month), or the people
// of a one-line-per-person table present during the month.
function SourcePick({ total, structure, tables, onPick }) {
  const source = total.sources[structure.id];
  const value = source ? `${source.table}:${source.row || ''}` : NONE;
  return <select className="impact-source" value={value} aria-label={`${total.name} · ${structure.name}`} onChange={event => onPick(event.target.value)}>
    <option value={NONE}>— ne compte pas</option>
    {tables.map(table => (table.monthly
      ? <optgroup key={table.id} label={table.title}>{table.rows.filter(row => !row.kind && row.c0).map(row => <option key={row.id} value={`${table.id}:${row.id}`}>{row.c0}</option>)}</optgroup>
      : table.columns.some(column => column.kind === 'date') && <option key={table.id} value={`${table.id}:`}>Personnes présentes dans le mois ({table.title})</option>))}
  </select>;
}

function NewTotal({ onAdd }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="button button-dark button-small" onClick={() => setOpen(true)}><Icon name="plus" size={16} />Nouveau total</button>;
  return <form className="impact-new-column" onSubmit={event => { event.preventDefault(); const name = event.target.elements.name.value.trim(); if (name) onAdd(name); setOpen(false); }}>
    <input name="name" className="funding-cell" autoFocus placeholder="Ce que vous comptez (ex. Dames hébergées)" aria-label="Nom du nouveau total" maxLength={120} />
    <button className="button button-dark button-small">Ajouter</button><button type="button" className="button button-quiet button-small" onClick={() => setOpen(false)}>Annuler</button>
  </form>;
}

// « Totaux du lieu »: figures the team chooses to add up across the structures, month by month. For each total and
// each structure, the team picks the line that counts; the sum is the place's.
export default function PlaceTotals({ data, structures, month, onMonth, onChange }) {
  const { totals } = data;
  const update = (id, change) => onChange(totals.map(total => (total.id === id ? change(total) : total)));
  const pick = (total, structureId, value) => update(total.id, current => {
    const { [structureId]: _old, ...sources } = current.sources;
    if (value === NONE) return { ...current, sources };
    const [table, row] = value.split(':');
    return { ...current, sources: { ...sources, [structureId]: { table, row: row || null } } };
  });
  return <section className="panel impact-place">
    <div className="funding-tools"><h3>Totaux du lieu</h3><MonthPicker month={month} onChange={onMonth} /><span className="impact-tools"><NewTotal onAdd={name => onChange([...totals, { id: crypto.randomUUID(), name, sources: {} }])} /></span></div>
    {totals.length
      ? <table className="impact-place-table">
        <thead><tr><th scope="col">Total</th>{structures.map(structure => <th key={structure.id} scope="col">{structure.name}</th>)}<th scope="col">Tout le lieu · {monthLabel(month)}</th><th scope="col" aria-label="Supprimer" /></tr></thead>
        <tbody>{totals.map(total => <tr key={total.id}>
          <th scope="row"><TextCell value={total.name} label="Nom du total" onSave={name => name.trim() && update(total.id, current => ({ ...current, name: name.trim() }))} strong /></th>
          {structures.map(structure => {
            const figure = total.sources[structure.id] ? sourceFigure(total.sources[structure.id], data.tables[structure.id], month) : null;
            return <td key={structure.id}><SourcePick total={total} structure={structure} tables={data.tables[structure.id] || []} onPick={value => pick(total, structure.id, value)} />
              {total.sources[structure.id] && <span className="impact-figure">{figure ?? '—'}</span>}</td>;
          })}
          <td className="impact-sum">{placeTotal(total, data.tables, month)}</td>
          <td><Popover label={`Supprimer le total ${total.name}`} icon="trash" up danger>{close => <div className="funding-remove">
            <p><b>Supprimer « {total.name} » ?</b> Les tableaux des structures ne changent pas.</p>
            <div><button type="button" className="button button-small funding-remove-yes" onClick={() => { close(); onChange(totals.filter(other => other.id !== total.id)); }}>Oui, supprimer</button><button type="button" className="button button-quiet button-small" onClick={close}>Annuler</button></div>
          </div>}</Popover></td>
        </tr>)}</tbody>
      </table>
      : <p className="funding-muted">Aucun total pour l’instant.</p>}
    <p className="funding-hint">Créez un total (par exemple « Dames hébergées »), puis choisissez pour chaque structure la ligne qui le compte : un indicateur de son tableau (son chiffre du mois), ou pour HAS et JUST les personnes présentes dans le mois d’après les dates d’arrivée et de départ. « — » : la structure n’a rien écrit ce mois-là.</p>
  </section>;
}
