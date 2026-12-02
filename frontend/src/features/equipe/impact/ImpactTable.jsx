import { useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import StickyScrollbar from '../../../shared/components/StickyScrollbar.jsx';
import { rowColors } from '../funding/funding.js';
import { Edge, Heading, Popover, Swatches } from '../funding/table/TableMenus.jsx';
import { totalWidth } from '../funding/table/tableMath.js';
import useTableLayout, { PANEL_CHROME } from '../funding/table/useTableLayout.js';
import { ChoiceCell, DateCell, TextCell } from '../prospection/SheetTable.jsx';
import { filterRows, sortRows } from './impact.js';
// The cells come from « Financeurs potentiels », with their styles.
import '../prospection/prospection.css';

// Un tableau de mesures d'impact, comme dans Excel et avec les outils du tableau des financements : cellules à cliquer,
// colonnes à glisser, élargir, trier, colorer, lignes colorées, cadre à élargir. Sans onChange, il se lit seulement
// (l'équipe, toutes les structures ensemble) et sa première colonne dit de quelle structure vient la ligne.

function Cell({ column, value, label, onSave }) {
  if (!onSave) return <span className="sheet-text impact-read" title={value || undefined}>{value || <span className="sheet-empty">—</span>}</span>;
  if (column.kind === 'date') return <DateCell value={value} label={label} onSave={onSave} />;
  if (column.kind === 'choice') return <ChoiceCell value={value} label={label} options={column.options} onSave={onSave} />;
  if (column.kind === 'number') return <input key={value} className="funding-cell impact-number" inputMode="decimal" defaultValue={value} aria-label={label} title={value || undefined}
    onBlur={event => { const next = event.target.value.trim(); if (next !== value) onSave(next); }} onKeyDown={event => { if (event.key === 'Enter') event.target.blur(); }} />;
  return <TextCell value={value} label={label} onSave={onSave} />;
}

function RowActions({ row, name, onSave, onRemove }) {
  return <div className="funding-row-actions">
    <Popover label={`Couleur de la ligne ${name}`} icon="palette" up>{close => <Swatches value={row.color} onPick={color => { onSave({ ...row, color }); close(); }} />}</Popover>
    <Popover label={`Supprimer la ligne ${name}`} icon="trash" up danger>{close => <div className="funding-remove">
      <p><b>Supprimer cette ligne ?</b> Elle sera effacée du tableau.</p>
      <div><button type="button" className="button button-small funding-remove-yes" onClick={() => { close(); onRemove(row); }}>Oui, supprimer</button><button type="button" className="button button-quiet button-small" onClick={close}>Annuler</button></div>
    </div>}</Popover>
  </div>;
}

function Row({ row, columns, layout, onSave, onRemove }) {
  const name = row.structure || row[columns[0].key] || 'sans titre';
  const background = key => rowColors[row.color]?.value || rowColors[layout.colors[key]]?.value;
  return <tr>{layout.order.map((key, index) => <td key={key} className={`${key === 'card' ? 'funding-actions-cell' : ''}${index === 0 ? ' sheet-sticky' : ''}`} style={{ background: background(key) }}>
    {key === 'card' ? onSave && <RowActions row={row} name={name} onSave={onSave} onRemove={onRemove} />
      : <Cell column={columns.find(column => column.key === key)} value={row[key] || ''} label={`${columns.find(column => column.key === key).label} · ${name}`} onSave={onSave && (value => onSave({ ...row, [key]: value }))} />}
  </td>)}</tr>;
}

export default function ImpactTable({ sheet, rows, onChange, layoutKey }) {
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(null);
  const [target, setTarget] = useState(null);
  const slot = useRef(null);
  const scroller = useRef(null);
  const columns = onChange ? sheet.columns : [{ key: 'structure', label: 'Structure', kind: 'text', width: 180 }, ...sheet.columns];
  // A table of a few columns fills the page and is widened from its borders, like the funders; a long one (the
  // questionnaire) keeps its widths and scrolls sideways, like « Financeurs potentiels ».
  const fit = columns.length <= 10;
  const layout = useTableLayout(slot, {
    storageKey: layoutKey, columns: [...columns.map(column => [column.key, column.label, column.width]), ['card', '', onChange ? 90 : 12]],
    fixed: ['card', ...columns.filter(column => column.kind === 'date').map(column => column.key)], sortable: columns.map(column => column.key), fit,
  });
  // How far left the panel may go: up to the page's content, never under the side menu.
  const leftLimit = () => (slot.current.closest('.app-content')?.getBoundingClientRect().left ?? 0) + 12 - slot.current.getBoundingClientRect().left;
  const drag = { dragging, target, setDragging, setTarget, end: () => { setDragging(null); setTarget(null); } };
  const kinds = Object.fromEntries(columns.map(column => [column.key, column.kind]));
  const visible = sortRows(filterRows(rows, query), layout.sort, kinds);
  const save = row => onChange(rows.map(item => (item.id === row.id ? row : item)));
  const remove = row => onChange(rows.filter(item => item.id !== row.id));
  const add = () => { setQuery(''); onChange([...rows, { id: crypto.randomUUID() }]); };
  const total = totalWidth(layout.widths);
  return <div className="funding-table-slot" ref={slot}><section className="panel funding-table-panel sheet-panel impact-panel" style={fit ? { width: layout.chosen ? total + PANEL_CHROME : undefined, minWidth: total + PANEL_CHROME, marginLeft: layout.offset } : undefined}>
    <div className="funding-tools"><h3>{sheet.title}</h3>
      <span className="funding-muted">{query.trim() ? `${visible.length} sur ${rows.length}` : `${rows.length} ligne${rows.length > 1 ? 's' : ''}`}</span>
      <label className="funding-search"><Icon name="search" size={16} /><span className="sr-only">Rechercher</span><input type="search" placeholder="Rechercher…" value={query} onChange={event => setQuery(event.target.value)} /></label>
      {onChange && <button type="button" className="button button-dark button-small" onClick={add}><Icon name="plus" size={16} />Ajouter une {sheet.item}</button>}
    </div>
    <div className="funding-table-scroll" ref={scroller}><table className="funding-table sheet-table" style={{ width: total }}>
      <colgroup>{layout.order.map(key => <col key={key} style={{ width: layout.widths[key] }} />)}</colgroup>
      <thead><tr>{layout.order.map((key, index) => <Heading key={key} column={key} label={columns.find(column => column.key === key)?.label} layout={layout} drag={drag} sticky={index === 0} />)}</tr></thead>
      <tbody>{visible.map(row => <Row key={row.id} row={row} columns={columns} layout={layout} onSave={onChange && save} onRemove={remove} />)}</tbody>
    </table></div>
    <StickyScrollbar target={scroller} />
    {!visible.length && <p className="funding-muted funding-none">{rows.length ? 'Aucune ligne ne correspond.' : 'Aucune ligne pour l’instant.'}</p>}
    <p className="funding-hint">{onChange ? 'Cliquez une cellule pour l’écrire, comme dans Excel (Entrée pour valider, Échap pour annuler) : tout est enregistré automatiquement. ' : 'Pour modifier, choisissez une structure au-dessus. '}Glissez un titre pour déplacer sa colonne, son bord pour l’élargir{fit ? ', les bords gauche et droit du cadre pour élargir ou rétrécir le tableau' : ' ; le tableau défile sur le côté, la première colonne reste visible'} ; les flèches trient, « ⋯ » colore la colonne. La disposition reste enregistrée.{layout.custom && <> <button type="button" className="text-link" onClick={layout.reset}>Largeurs et ordre par défaut</button></>}</p>
    {fit && <>
      <Edge label="Bord gauche du tableau" value={total} step={-40} className="funding-table-edge left" onDrag={event => layout.startLeft(event, leftLimit())} onResize={width => layout.resizeFromLeft(width, leftLimit())} onReset={layout.reset} />
      <Edge label="Bord droit du tableau" value={total} step={40} className="funding-table-edge" onDrag={layout.startTable} onResize={layout.resizeTable} onReset={layout.reset} />
    </>}
  </section></div>;
}
