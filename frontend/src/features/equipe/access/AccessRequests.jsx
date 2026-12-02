import { useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { EmptyState, PageIntro } from '../../../shared/components/Primitives.jsx';

const spaceLabels = { residents: 'Résidente', partenaires: 'Association' };
const formatDate = value => new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

const NEW = 'new';

// An association's structure: one of the list (the one its name suggests is chosen first), or a new one, named like it.
function StructureChoice({ request, structures, onChange }) {
  const [choice, setChoice] = useState(request.structure || NEW);
  const [name, setName] = useState(request.name);
  const pick = (nextChoice, nextName) => { setChoice(nextChoice); setName(nextName); onChange(nextChoice === NEW ? { newStructure: nextName.trim() } : { structure: nextChoice }); };
  return <div className="access-structure">
    <label className="field"><span>Structure de l’association</span>
      <select value={choice} onChange={event => pick(event.target.value, name)}>
        {structures.map(structure => <option key={structure.id} value={structure.id}>{structure.name}</option>)}
        <option value={NEW}>Nouvelle structure…</option>
      </select></label>
    {choice === NEW && <label className="field"><span>Nom de la nouvelle structure</span><input value={name} maxLength={120} onChange={event => pick(NEW, event.target.value)} /></label>}
    <small>{choice === NEW ? 'Elle aura les questions communes du bilan et un tableau « Mesures d’impact » à compléter.' : 'Son compte verra le bilan et les mesures d’impact de cette structure.'}</small>
  </div>;
}

export default function AccessRequests({ requests, structures, error, decide }) {
  // The structure chosen for each association request, sent with « Valider l’accès ».
  const [choices, setChoices] = useState({});
  const choiceOf = request => choices[request.id] || (request.structure ? { structure: request.structure } : { newStructure: request.name });
  const reject = request => { if (window.confirm(`Refuser la demande de ${request.name} ? Elle sera supprimée.`)) decide(request.id, false); };
  return <>
    <PageIntro eyebrow="COMPTES" title="Demandes d’accès" description="Les résidentes et les associations déposent une demande depuis leur espace. Vérifiez qui elles sont avant d’ouvrir l’accès : leur compte ne fonctionne qu’une fois validé. Pour une association, choisissez sa structure (ou créez-la) : c’est elle qui décide ce que son compte voit." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="question-list">{requests.map(request => <article key={request.id} className="panel question-card">
      <div className="question-head"><span className="eyebrow">{spaceLabels[request.role]} · {formatDate(request.created_at)}</span></div>
      <p className="question-summary"><strong>{request.name}</strong></p>
      <p className="question-from"><a href={`mailto:${request.email}`}>{request.email}</a></p>
      {request.role === 'partenaires' && <StructureChoice request={request} structures={structures} onChange={choice => setChoices(current => ({ ...current, [request.id]: choice }))} />}
      <div className="form-actions">
        <button className="button button-quiet button-small" onClick={() => reject(request)}>Refuser</button>
        <button className="button button-dark button-small" disabled={request.role === 'partenaires' && choiceOf(request).newStructure === ''} onClick={() => decide(request.id, true, request.role === 'partenaires' ? choiceOf(request) : undefined)}><Icon name="check" size={15} />Valider l’accès</button>
      </div>
    </article>)}
      {!requests.length && <EmptyState title="Aucune demande en attente" text="Les nouvelles demandes de résidentes et d’associations apparaîtront ici." />}</div>
  </>;
}
