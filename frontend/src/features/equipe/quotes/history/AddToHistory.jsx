import { useState } from 'react';
import Modal from '../../../../shared/components/Modal.jsx';
import { docTotals, euros } from '../accounting/accounting.js';
import ClientList from '../clients/ClientList.jsx';
import { useKnownClients } from '../clients/clients.js';
import { keepDocument } from './history.js';

// Asked once a quote or an invoice is downloaded: should it join the history, on its client's card?
export default function AddToHistory({ kind, doc, email = '', onClose }) {
  const [address, setAddress] = useState(email);
  const clients = useKnownClients();
  const [state, setState] = useState({ busy: false, error: '', done: false });
  const word = kind === 'devis' ? 'Le devis' : 'La facture';
  const add = async () => {
    setState({ busy: true, error: '', done: false });
    try { await keepDocument(kind, doc, address.trim()); setState({ busy: false, error: '', done: true }); } catch (problem) { setState({ busy: false, error: problem.message, done: false }); }
  };
  return <Modal title={state.done ? 'Ajouté à l’historique' : 'Ajouter à l’historique ?'} subtitle={kind === 'devis' ? 'DEVIS TÉLÉCHARGÉ' : 'FACTURE TÉLÉCHARGÉE'} onClose={onClose}>
    {state.done
      ? <><p>{word} n° {doc.number} est dans l’historique et sur la fiche de {doc.name}.</p><div className="advice-actions"><button type="button" className="button button-dark button-small" onClick={onClose}>Fermer</button></div></>
      : <>
        <p>{word} n° <b>{doc.number}</b> · {doc.name} · {euros(docTotals(kind, doc).total)}. Dans l’historique, vous suivez {kind === 'devis' ? 'son envoi' : 'son paiement'} et le retrouvez sur la fiche du client.</p>
        <label className="field"><span>Adresse e-mail du client (facultatif)</span><input type="email" list="history-emails" value={address} onChange={event => setAddress(event.target.value)} placeholder="client@exemple.org" /><ClientList id="history-emails" clients={clients} field="email" /></label>
        {state.error && <p className="doc-error" role="alert">{state.error}</p>}
        <div className="advice-actions"><button type="button" className="button button-dark button-small" disabled={state.busy} onClick={add}>{state.busy ? 'Ajout…' : 'Oui, l’ajouter'}</button><button type="button" className="button button-quiet button-small" onClick={onClose}>Non, pas maintenant</button></div>
      </>}
  </Modal>;
}
