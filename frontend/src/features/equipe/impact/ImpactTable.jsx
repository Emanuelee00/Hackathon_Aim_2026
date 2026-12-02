import { useEffect, useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { rowColors } from '../funding/funding.js';
import { Edge, Heading, Popover, Swatches } from '../funding/table/TableMenus.jsx';
import { totalWidth } from '../funding/table/tableMath.js';
import useTableLayout, { PANEL_CHROME } from '../funding/table/useTableLayout.js';
import { ChoiceCell, DateCell, TextCell } from '../prospection/SheetTable.jsx';
import { MONTH_KEY, addColumn, fromMonthView, insertRow, monthView, removeColumn, sortRows } from './impact.js';
// The cells come from « Financeurs potentiels », with their styles.
import '../prospection/prospection.css';

// A table of the « Mesures d'impact » workbook, as in the structure's sheet: parts as title lines, the « Choix » menu
// where the file offers it. The same tools as the funding table (columns to drag, widen, colour; a frame to widen);
// it fits the page's width. Without onChange it is read only.

function Cell({ column, row, choices, first, onSave }) {
  const value = row[column.key] || '';
  const label = `${column.label.split('\n')[0]} · ${row.c0 || 'ligne'}`;
  if (!onSave) return <span className={`sheet-text impact-read${first ? ' sheet-strong' : ''}`} title={value || undefined}>{value || <span className="sheet-empty">—</span>}</span>;
  if (!first && (row.kind === 'choices' || column.kind === 'choice')) return <ChoiceCell value={value} label={label} options={choices} onSave={onSave} />;
  if (column.kind === 'date') return <DateCell value={value} label={label} onSave={onSave} />;
  return <TextCell value={value} label={label} onSave={onSave} strong={first} />;
}

function RowActions({ row, onSave, onRemove, onInsert }) {
  const name = row.c0 || 'cette ligne';
  return <div className="funding-row-actions">
    <button type="button" className="funding-menu-button" aria-label={`Ajouter une ligne sous ${name}`} title="Ajouter une ligne en dessous" onClick={() => onInsert(row.id)}><Icon name="plus" size={15} /></button>
    {row.kind !== 'part' && <Popover label={`Couleur de la ligne ${name}`} icon="palette" up>{close => <Swatches value={row.color} onPick={color => { onSave({ ...row, color }); close(); }} />}</Popover>}
    <Popover label={`Supprimer la ligne ${name}`} icon="trash" up danger>{close => <div className="funding-remove">
      <p><b>Supprimer « {name} » ?</b> La ligne sera effacée du tableau.</p>
      <div><button type="button" className="button button-small funding-remove-yes" onClick={() => { close(); onRemove(row); }}>Oui, supprimer</button><button type="button" className="button button-quiet button-small" onClick={close}>Annuler</button></div>
    </div>}</Popover>
  </div>;
}

function Row({ row, table, choices, layout, isNew, onSave, onRemove, onInsert }) {
  const save = onSave && (key => value => onSave({ ...row, [key]: value }));
  const actions = save && <RowActions row={row} onSave={onSave} onRemove={onRemove} onInsert={onInsert} />;
  if (row.kind === 'part') {
    return <tr className="impact-part" data-row={row.id}><td colSpan={layout.order.length - 1}>{save ? <TextCell value={row.c0 || ''} label="Titre de la partie" onSave={save('c0')} strong /> : <strong>{row.c0}</strong>}</td><td className="funding-actions-cell">{actions}</td></tr>;
  }
  const columns = Object.fromEntries(table.columns.map(column => [column.key, column]));
  const background = key => rowColors[row.color]?.value || rowColors[layout.colors[key]]?.value;
  const classes = [row.kind === 'choices' && 'impact-choices', isNew && 'impact-new'].filter(Boolean).join(' ');
  return <tr className={classes || undefined} data-row={row.id}>{layout.order.map(key => <td key={key} className={key === 'card' ? 'funding-actions-cell' : ''} style={{ background: background(key) }}>
    {key === 'card' ? row.kind !== 'choices' && actions
      : <Cell column={columns[key]} row={row} choices={choices} first={key === table.columns[0].key} onSave={save && save(key)} />}
  </td>)}</tr>;
}

// « Ajouter une colonne »: a name, then the column comes before « Commentaire libre ».
function NewColumn({ table, onChange }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="button button-quiet button-small" onClick={() => setOpen(true)}><Icon name="plus" size={16} />Ajouter une colonne</button>;
  return <form className="impact-new-column" onSubmit={event => { event.preventDefault(); const label = event.target.elements.label.value.trim(); if (label) onChange(addColumn(table, label)); setOpen(false); }}>
    <input name="label" className="funding-cell" autoFocus placeholder="Nom de la colonne (ex. Juin)" aria-label="Nom de la nouvelle colonne" maxLength={120} />
    <button className="button button-dark button-small">Ajouter</button><button type="button" className="button button-quiet button-small" onClick={() => setOpen(false)}>Annuler</button>
  </form>;
}

function Table({ table, choices, onChange, layoutKey }) {
  const [dragging, setDragging] = useState(null);
  const [target, setTarget] = useState(null);
  // The line just added: the page scrolls to it, so it is seen even at the bottom of a long table.
  const [added, setAdded] = useState(null);
  const slot = useRef(null);
  const { columns } = table;
  const parts = table.rows.some(row => row.kind === 'part');
  const tableLayout = useTableLayout(slot, {
    storageKey: `${layoutKey}-${columnKeys(table)}`, columns: [...columns.map(column => [column.key, column.label.split('\n')[0], column.width]), ['card', '', onChange ? 120 : 12]],
    fixed: ['card', ...columns.filter(column => column.kind === 'date').map(column => column.key)], sortable: parts ? [] : columns.map(column => column.key),
  });
  // « Supprimer la colonne » in each heading's menu, except the first column's.
  const layout = { ...tableLayout, removeColumn: key => onChange && key !== columns[0].key && key !== MONTH_KEY && (() => onChange(removeColumn(table, key))) };
  useEffect(() => {
    if (added) slot.current.querySelector(`[data-row="${added}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [added]);
  // How far left the panel may go: up to the page's content, never under the side menu.
  const leftLimit = () => (slot.current.closest('.app-content')?.getBoundingClientRect().left ?? 0) + 12 - slot.current.getBoundingClientRect().left;
  const drag = { dragging, target, setDragging, setTarget, end: () => { setDragging(null); setTarget(null); } };
  const labels = Object.fromEntries(columns.map(column => [column.key, column.label]));
  // The line of menus under the headings stays first; the others sort like a listing.
  const [fixedRows, sortable] = [table.rows.filter(row => row.kind === 'choices'), table.rows.filter(row => row.kind !== 'choices')];
  const visible = parts ? table.rows : [...fixedRows, ...sortRows(sortable, layout.sort)];
  const setRows = rows => onChange({ ...table, rows });
  const save = row => setRows(table.rows.map(item => (item.id === row.id ? row : item)));
  const insert = afterId => { const next = insertRow(table, afterId); onChange(next.table); setAdded(next.id); };
  const tools = onChange && <span className="impact-tools"><button type="button" className="button button-dark button-small" onClick={() => insert()}><Icon name="plus" size={16} />Ajouter une ligne</button><NewColumn table={table} onChange={onChange} /></span>;
  const total = totalWidth(layout.widths);
  return <div className="funding-table-slot" ref={slot}><section className="panel funding-table-panel impact-panel" style={{ width: layout.chosen ? total + PANEL_CHROME : undefined, minWidth: total + PANEL_CHROME, marginLeft: layout.offset }}>
    <div className="funding-tools"><h3>{table.title}</h3><span className="funding-muted">{table.rows.filter(row => !row.kind).length} lignes</span>
      {tools}
    </div>
    <table className="funding-table sheet-table impact-table" style={{ width: total }}>
      <colgroup>{layout.order.map(key => <col key={key} style={{ width: layout.widths[key] }} />)}</colgroup>
      <thead><tr>{layout.order.map(key => <Heading key={key} column={key} label={labels[key]?.split('\n')[0]} layout={layout} drag={drag} />)}</tr></thead>
      <tbody>{visible.map(row => <Row key={row.id} row={row} table={table} choices={choices} layout={layout} isNew={row.id === added} onSave={onChange && save} onRemove={item => setRows(table.rows.filter(other => other.id !== item.id))} onInsert={insert} />)}</tbody>
    </table>
    {!table.rows.length && <p className="funding-muted funding-none">Aucune ligne pour l’instant.</p>}
    {tools && <div className="impact-bottom">{tools}</div>}
    <p className="funding-hint">{table.monthly && 'Les chiffres sont ceux du mois choisi au-dessus : changez de mois pour écrire ou relire les autres. '}{onChange ? 'Cliquez une cellule pour l’écrire, comme dans Excel (Entrée pour valider, Maj+Entrée pour aller à la ligne, Échap pour annuler) : tout est enregistré automatiquement. ' : 'Pour modifier, choisissez la structure au-dessus. '}Glissez un titre pour déplacer sa colonne, son bord pour l’élargir, les bords gauche et droit du cadre pour élargir ou rétrécir le tableau ; « ⋯ » colore ou supprime la colonne, « + » ajoute une ligne en dessous, la corbeille la supprime{parts ? '' : ' ; les flèches trient'}.{layout.custom && <> <button type="button" className="text-link" onClick={layout.reset}>Largeurs et ordre par défaut</button></>}</p>
    <Edge label="Bord gauche du tableau" value={total} step={-40} className="funding-table-edge left" onDrag={event => layout.startLeft(event, leftLimit())} onResize={width => layout.resizeFromLeft(width, leftLimit())} onReset={layout.reset} />
    <Edge label="Bord droit du tableau" value={total} step={40} className="funding-table-edge" onDrag={layout.startTable} onResize={layout.resizeTable} onReset={layout.reset} />
  </section></div>;
}

const columnKeys = table => table.columns.map(column => column.key).join('.');

// The layout (order, widths) is read once per table: a column added or removed starts a new one, saved apart.
// A monthly table shows the chosen month's figures in a column of their own.
export default function ImpactTable({ table, month, onChange, ...props }) {
  const view = monthView(table, month);
  const change = onChange && (next => onChange(fromMonthView(next, month)));
  return <Table key={columnKeys(view)} table={view} onChange={change} {...props} />;
}
