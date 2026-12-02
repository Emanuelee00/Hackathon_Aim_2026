import { useEffect, useState } from 'react';
import { useStore } from '../../../app/store.jsx';
import ImpactSheets from './ImpactSheets.jsx';
import { loadImpact, useAutosave } from './impact.js';

// Espace associations › « Mesures d'impact » : les tableaux de la structure du compte connecté, et d'elle seule.
export default function PartnerImpact() {
  const { notify } = useStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const { save, error: saveError } = useAutosave();
  useEffect(() => { loadImpact().then(setData, problem => setError(problem.message)); }, []);
  if (error) return <div className="panel partner-panel"><p className="doc-error">{error}</p></div>;
  if (!data) return <div className="panel partner-panel"><p>Chargement…</p></div>;
  const structure = data.structures.find(item => item.id === data.mine);
  if (!structure) return <div className="panel partner-panel"><h3>Mesures d’impact</h3><p>Ce compte n’est relié à aucune structure du lieu. Écrivez à l’équipe de Chez Marthe pour qu’elle le relie à la vôtre.</p></div>;
  const change = table => {
    setData(current => ({ ...current, tables: { ...current.tables, [structure.id]: current.tables[structure.id].map(item => (item.id === table.id ? table : item)) } }));
    save(structure.id, table);
  };
  return <section className="impact-partner">
    <div className="panel partner-panel"><h2>Nos mesures d’impact</h2><p>{structure.name} · votre onglet du tableau « Mesures d’impact », à remplir ici comme dans Excel ou à importer depuis votre fichier. Dans « Choix », dites si chaque donnée est déjà mesurée. L’équipe de Chez Marthe rassemble les tableaux de toutes les structures. Aucun nom de personne.</p></div>
    {saveError && <p role="alert" className="notice">{saveError}</p>}
    <ImpactSheets structure={structure} choices={data.choices} tables={data.tables[structure.id]} onChange={change} notify={notify} />
  </section>;
}
