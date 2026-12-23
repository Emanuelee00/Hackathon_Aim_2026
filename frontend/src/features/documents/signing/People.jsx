import { useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import Modal from '../../../shared/components/Modal.jsx';

// Les personnes qui doivent signer (nom et e-mail). Chacune reçoit son propre lien. `old` garde la place d'origine de chacune,
// pour que l'éditeur retrouve leurs cadres de signature (et retire ceux d'une personne retirée).
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const PERSON_COLORS = ['#7a3f99', '#c0457a', '#2f7d6b', '#b0641c', '#3a5fa8', '#8a6d1f'];

export function PeopleFields({ people, onChange }) {
  const set = (index, key, value) => onChange(people.map((person, at) => (at === index ? { ...person, [key]: value } : person)));
  return <div className="sign-people">
    {people.map((person, index) => <div key={index} className="sign-person">
      <span className="sign-dot" style={{ background: PERSON_COLORS[index % PERSON_COLORS.length] }} aria-hidden="true" />
      <label className="field"><span>Nom</span><input value={person.name} onChange={event => set(index, 'name', event.target.value)} placeholder="Marie Dupont" /></label>
      <label className="field"><span>E-mail</span><input type="email" value={person.email} onChange={event => set(index, 'email', event.target.value)} placeholder="marie@exemple.fr" /></label>
      <button type="button" className="icon-button rental-delete" aria-label={`Retirer ${person.name || 'cette personne'}`} disabled={people.length === 1} onClick={() => onChange(people.filter((_, at) => at !== index))}><Icon name="trash" size={15} /></button>
    </div>)}
    {people.length < 10 && <button type="button" className="text-link site-add" onClick={() => onChange([...people, { name: '', email: '', old: -1 }])}><Icon name="plus" size={15} />Ajouter une personne</button>}
  </div>;
}

export const peopleProblem = people => (people.some(person => !person.name.trim() || !EMAIL.test(person.email.trim())) ? 'Chaque personne a besoin d’un nom et d’une adresse e-mail valide.' : '');

export default function People({ people, onDone, onClose }) {
  const [draft, setDraft] = useState(() => (people.length ? people : [{ name: '', email: '' }]).map((person, index) => ({ ...person, old: index })));
  const [error, setError] = useState('');
  const done = () => {
    const problem = peopleProblem(draft);
    if (problem) return setError(problem);
    onDone(draft.map(person => ({ ...person, name: person.name.trim(), email: person.email.trim() })));
  };
  return <Modal title="Qui doit signer ?" subtitle="DOCUMENTS" onClose={onClose}>
    <p className="funding-hint">Ensuite, cliquez sur le document là où chaque personne doit signer (choisissez la personne dans la barre d’outils).</p>
    <PeopleFields people={draft} onChange={setDraft} />
    {error && <p className="doc-error" role="alert">{error}</p>}
    <div className="doc-actions"><button type="button" className="button button-dark" onClick={done}>C’est noté</button></div>
  </Modal>;
}
