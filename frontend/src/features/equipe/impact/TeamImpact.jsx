import { useEffect, useState } from 'react';
import { useStore } from '../../../app/store.jsx';
import Icon from '../../../shared/components/Icon.jsx';
import { PageIntro } from '../../../shared/components/Primitives.jsx';
import ImpactSheets from './ImpactSheets.jsx';
import ImpactTable from './ImpactTable.jsx';
import { combinedRows, loadImpact, totals, useAutosave } from './impact.js';
import '../bilans/bilans.css';

const ALL = 'all';
const figure = value => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

// The indicators of every structure added up, and the place's total.
function Totals({ sheet, structures, tables }) {
  const { columns, rows, all } = totals(sheet, structures, tables);
  return <section className="panel bilan-totals impact-totals">
    <h3>Indicateurs additionnés</h3>
    <div className="impact-totals-scroll"><table>
      <thead><tr><th scope="col">Structure</th>{columns.map(column => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.structure.id}><th scope="row">{row.structure.name}</th>{columns.map(column => <td key={column.key}>{figure(row.values[column.key])}</td>)}</tr>)}</tbody>
      <tfoot><tr><th scope="row">Tout le lieu</th>{columns.map(column => <td key={column.key}>{figure(all[column.key])}</td>)}</tr></tfoot>
    </table></div>
  </section>;
}

// Every structure's lines in one table per sheet, read only, each line saying whose it is.
function AllStructures({ data }) {
  const [tab, setTab] = useState(data.sheets[0].id);
  const sheet = data.sheets.find(item => item.id === tab);
  const rows = combinedRows(data.structures, data.tables, tab);
  return <>
    <div className="doc-tabs impact-tabs" role="tablist">{data.sheets.map(item => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={`doc-tab${tab === item.id ? ' active' : ''}`} onClick={() => setTab(item.id)}>
      {item.title}<small> {combinedRows(data.structures, data.tables, item.id).length}</small>
    </button>)}</div>
    <ImpactTable key={tab} sheet={sheet} rows={rows} layoutKey={`marthe-impact-all-${tab}-v1`} />
  </>;
}

// Espace équipe › « Mesures d'impact » : les tableaux de toutes les structures rassemblés, additionnés et exportés ensemble ;
// l'équipe remplit ceux de Chez Marthe, ou ceux d'une structure à sa place.
export default function TeamImpact() {
  const { notify } = useStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(ALL);
  const { save, error: saveError } = useAutosave();
  useEffect(() => { loadImpact().then(setData, problem => setError(problem.message)); }, []);
  if (!data) return <PageIntro eyebrow="MESURER CE QUI COMPTE" title="Mesures d’impact" description={error || 'Chargement…'} />;
  const structure = data.structures.find(item => item.id === open);
  const change = (sheetId, rows) => {
    setData(current => ({ ...current, tables: { ...current.tables, [open]: { ...current.tables[open], [sheetId]: rows } } }));
    save(open, sheetId, rows);
  };
  return <>
    <PageIntro eyebrow="MESURER CE QUI COMPTE" title="Mesures d’impact" description="Les tableaux de suivi de chaque structure du lieu (indicateurs, questionnaire de la semaine, passages, activités mesurées), remplis depuis l’espace associations : ici tous ensemble, additionnés, et dans un seul fichier Excel.">
      <div className="funding-actions"><a className="button button-quiet button-small" href="/api/impact/excel"><Icon name="download" size={15} />Tout télécharger (Excel)</a></div>
    </PageIntro>
    {saveError && <p role="alert" className="notice">{saveError}</p>}
    <Totals sheet={data.sheets.find(sheet => sheet.id === 'indicators')} structures={data.structures} tables={data.tables} />
    <div className="site-tabs" role="tablist" aria-label="Structure">{[{ id: ALL, name: 'Toutes les structures' }, ...data.structures].map(item => <button key={item.id} type="button" className="chip" role="tab" aria-pressed={open === item.id} onClick={() => setOpen(item.id)}>{item.name}</button>)}</div>
    {structure
      ? <ImpactSheets key={structure.id} structure={structure} sheets={data.sheets} tables={data.tables[structure.id]} onChange={change} notify={notify} />
      : <AllStructures data={data} />}
  </>;
}
