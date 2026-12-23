import { useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import Modal from '../../../shared/components/Modal.jsx';
import { peopleProblem } from './People.jsx';

// Envoyer pour signature : un titre, un mot pour les personnes, puis l'envoi. Si un e-mail n'a pas pu partir (pas de service
// d'envoi, adresse refusée), son lien personnel est montré ici pour le transmettre autrement (SMS, messagerie).
function Links({ unsent }) {
  const [copied, setCopied] = useState('');
  const copy = async link => { try { await navigator.clipboard.writeText(link); setCopied(link); } catch { setCopied(''); } };
  return <ul className="sign-links">{unsent.map(item => <li key={item.link}>
    <strong>{item.name}</strong><code>{item.link}</code>
    <button type="button" className="button button-quiet button-small" onClick={() => copy(item.link)}>{copied === item.link ? 'Copié' : 'Copier le lien'}</button>
  </li>)}</ul>;
}

export function SentResult({ result }) {
  return <>
    {result.unsent.length < result.signers.length && <p className="sign-ok"><Icon name="check" size={16} />E-mail envoyé à {result.signers.filter(signer => !result.unsent.some(item => item.name === signer.name)).map(signer => signer.name).join(', ')}.</p>}
    {result.unsent.length > 0 && <>
      <p className="doc-error">L’e-mail n’a pas pu partir pour {result.unsent.map(item => item.name).join(', ')}. Transmettez ce lien personnel à la bonne personne (il ne doit servir qu’à elle) :</p>
      <Links unsent={result.unsent} />
    </>}
  </>;
}

export default function SendModal({ title: initialTitle, people, onSend, onClose }) {
  const [title, setTitle] = useState(initialTitle);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const send = async () => {
    const problem = !title.trim() ? 'Donnez un titre au document.' : peopleProblem(people);
    if (problem) return setError(problem);
    setBusy(true); setError('');
    try { setResult(await onSend({ title: title.trim(), message: message.trim() })); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  return <Modal title={result ? 'Document envoyé' : 'Envoyer pour signature'} subtitle="DOCUMENTS" onClose={onClose}>
    {result ? <>
      <SentResult result={result} />
      <p className="funding-hint">Suivez les signatures dans l’onglet « Signatures ». Quand tout le monde a signé, chacun reçoit le PDF signé par e-mail, avec un certificat en dernière page.</p>
      <div className="doc-actions"><button type="button" className="button button-dark" onClick={onClose}>Fermer</button></div>
    </> : <>
      <label className="field"><span>Titre (dans l’e-mail et sur le certificat)</span><input value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label className="field"><span>Un mot pour les personnes (facultatif)</span><textarea rows={3} value={message} onChange={event => setMessage(event.target.value)} /></label>
      <p className="funding-hint">Chaque personne reçoit un lien personnel par e-mail :</p>
      <ul className="sign-recap">{people.map(person => <li key={person.email}><strong>{person.name}</strong> · {person.email}</li>)}</ul>
      {error && <p className="doc-error" role="alert">{error}</p>}
      <div className="doc-actions"><button type="button" className="button button-dark" disabled={busy} onClick={send}><Icon name="send" size={16} />{busy ? 'Envoi…' : 'Envoyer'}</button></div>
    </>}
  </Modal>;
}
