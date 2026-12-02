import { useEffect, useState } from 'react';
import { useStore } from '../../../app/store.jsx';
import Icon from '../../../shared/components/Icon.jsx';
import { PageIntro } from '../../../shared/components/Primitives.jsx';
import ImpactSheets from './ImpactSheets.jsx';
import ImpactTable from './ImpactTable.jsx';
import PlaceTotals from './PlaceTotals.jsx';
import { choiceCounts, currentMonth, loadImpact, saveTotals, useAutosave } from './impact.js';
import '../bilans/bilans.css';

const ALL = 'all';

// For each structure, how many figures are measured already, could be, or are not relevant (the « Choix » menu).
function Measured({ data }) {
  return <section className="panel bilan-totals impact-totals">
    <h3>Ce que chaque structure mesure</h3>
    <table>
      <thead><tr><th scope="col">Structure</th>{data.choices.map(choice => <th key={choice} scope="col">{choice}</th>)}</tr></thead>
      <tbody>{data.structures.map(structure => {
        const counts = choiceCounts(data.tables[structure.id] || [], data.choices);
        return <tr key={structure.id}><th scope="row">{structure.name}</th>{data.choices.map(choice => <td key={choice}>{counts[choice]}</td>)}</tr>;
      })}</tbody>
    </table>
  </section>;
}

// Every structure's sheet, one under the other, read only.
function AllStructures({ data, month }) {
  return <div className="impact-sheets">{data.structures.flatMap(structure => (data.tables[structure.id] || []).map(table =>
    <ImpactTable key={`${structure.id}-${table.id}`} table={{ ...table, title: `${structure.name} · ${table.title}` }} month={month} choices={data.choices} layoutKey={`marthe-impact-all-${structure.id}-${table.id}-v3`} />))}</div>;
}

// Team space › « Mesures d'impact »: each structure's sheet of the team's workbook, filled in from the associations'
// space; here all together, and in one Excel file. The team fills in Chez Marthe's, or another in a structure's place.
export default function TeamImpact() {
  const { notify } = useStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(ALL);
  const [month, setMonth] = useState(currentMonth);
  const { save, error: saveError } = useAutosave();
  useEffect(() => { loadImpact().then(setData, problem => setError(problem.message)); }, []);
  if (!data) return <PageIntro eyebrow="MESURER CE QUI COMPTE" title="Mesures d’impact" description={error || 'Chargement…'} />;
  const shown = data.structures.filter(structure => data.tables[structure.id]?.length);
  const structure = shown.find(item => item.id === open);
  const change = table => {
    setData(current => ({ ...current, tables: { ...current.tables, [open]: current.tables[open].map(item => (item.id === table.id ? table : item)) } }));
    save(open, table);
  };
  const changeTotals = totals => {
    setData(current => ({ ...current, totals }));
    saveTotals(totals).catch(problem => notify(problem.message));
  };
  return <>
    <PageIntro eyebrow="MESURER CE QUI COMPTE" title="Mesures d’impact" description="Le tableau « Mesures d’impact » de l’équipe : un onglet par structure, rempli par chacune depuis l’espace associations. Ici tous ensemble, et dans un seul fichier Excel comme celui de l’équipe.">
      <div className="funding-actions"><a className="button button-quiet button-small" href="/api/impact/excel"><Icon name="download" size={15} />Tout télécharger (Excel)</a></div>
    </PageIntro>
    {saveError && <p role="alert" className="notice">{saveError}</p>}
    <PlaceTotals data={data} structures={shown} month={month} onMonth={setMonth} onChange={changeTotals} />
    <Measured data={{ ...data, structures: shown }} />
    <div className="site-tabs" role="tablist" aria-label="Structure">{[{ id: ALL, name: 'Toutes les structures' }, ...shown].map(item => <button key={item.id} type="button" className="chip" role="tab" aria-pressed={open === item.id} onClick={() => setOpen(item.id)}>{item.name}</button>)}</div>
    {structure
      ? <ImpactSheets key={structure.id} structure={structure} choices={data.choices} tables={data.tables[structure.id]} month={month} onMonth={setMonth} onChange={change} notify={notify} />
      : <AllStructures data={{ ...data, structures: shown }} month={month} />}
  </>;
}
