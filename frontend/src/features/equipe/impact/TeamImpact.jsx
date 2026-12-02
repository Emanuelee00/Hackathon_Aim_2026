import { useEffect, useState } from 'react';
import { useStore } from '../../../app/store.jsx';
import Icon from '../../../shared/components/Icon.jsx';
import { PageIntro } from '../../../shared/components/Primitives.jsx';
import ImpactSheets from './ImpactSheets.jsx';
import ImpactTable from './ImpactTable.jsx';
import QuestionnaireWeek from './QuestionnaireWeek.jsx';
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

// Every structure's lines together, one table under the other, read only: each line says whose it is, and the
// questionnaire has a column of answers per structure.
function AllStructures({ data }) {
  return <div className="impact-sheets">{data.sheets.map(sheet => sheet.id === 'questionnaire'
    ? <QuestionnaireWeek key={sheet.id} sheet={sheet} structures={data.structures} tables={data.tables} layoutKey="marthe-impact-all-questionnaire-v2" />
    : <ImpactTable key={sheet.id} sheet={sheet} rows={combinedRows(data.structures, data.tables, sheet.id)} layoutKey={`marthe-impact-all-${sheet.id}-v2`} />)}</div>;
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
