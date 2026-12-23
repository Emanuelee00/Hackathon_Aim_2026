import { useEffect, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { cancel, listRequests, remind, requestPdf } from './api.js';
import { SentResult } from './SendModal.jsx';

// « Signatures » : les documents envoyés, qui a ouvert, qui a signé ; le PDF (signé quand tout le monde l'a fait) ; un nouveau
// lien pour celles qui n'ont pas encore signé ; annuler une demande.
const STATUS = { waiting: 'En attente', done: 'Signé par tout le monde', cancelled: 'Annulé' };
const when = moment => new Date(moment).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Signer({ signer }) {
  const state = signer.signed_at ? `signé le ${when(signer.signed_at)}` : signer.viewed_at ? `ouvert le ${when(signer.viewed_at)}, pas encore signé` : 'pas encore ouvert';
  return <li className={signer.signed_at ? 'is-signed' : ''}><Icon name={signer.signed_at ? 'check' : 'clock'} size={15} /><strong>{signer.name}</strong> <span>{signer.email} · {state}</span></li>;
}

export default function Requests({ refresh }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [sent, setSent] = useState({});
  const load = () => listRequests().then(setItems, failure => setError(failure.message));
  useEffect(() => { load(); }, [refresh]);
  const act = async (id, action) => {
    setError('');
    try {
      const result = await action(id);
      if (result.unsent) setSent(all => ({ ...all, [id]: result }));
      load();
    } catch (failure) { setError(failure.message); }
  };
  if (!items) return <p className="funding-hint">{error || 'Chargement…'}</p>;
  if (!items.length) return <div className="pdf-welcome"><Icon name="signature" size={30} /><h2>Aucun document envoyé</h2><p>Dans « Modifier ou signer un PDF », choisissez « Faire signer », placez les signatures, puis « Envoyer pour signature ».</p></div>;
  return <div className="sign-requests">
    {error && <p className="doc-error" role="alert">{error}</p>}
    {items.map(item => <article key={item.id} className="panel sign-request">
      <header>
        <div><h3>{item.title}</h3><p>Envoyé le {when(item.created_at)} par {item.by.name}</p></div>
        <span className={`sign-status is-${item.status}`}>{STATUS[item.status]}</span>
      </header>
      <ul className="sign-signers">{item.signers.map(signer => <Signer key={signer.email} signer={signer} />)}</ul>
      {sent[item.id] && <SentResult result={sent[item.id]} />}
      <div className="doc-actions">
        <a className="button button-quiet button-small" href={requestPdf(item.id)}><Icon name="download" size={15} />{item.status === 'done' ? 'PDF signé' : 'PDF envoyé'}</a>
        {item.status === 'waiting' && <>
          <button type="button" className="button button-quiet button-small" onClick={() => act(item.id, remind)}><Icon name="send" size={15} />Renvoyer le lien</button>
          <button type="button" className="text-link" onClick={() => { if (window.confirm(`Annuler la demande « ${item.title} » ? Les liens ne fonctionneront plus.`)) act(item.id, cancel); }}>Annuler la demande</button>
        </>}
      </div>
    </article>)}
  </div>;
}
