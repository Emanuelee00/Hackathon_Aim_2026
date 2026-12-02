import { useState } from 'react';
import Modal from '../../../../shared/components/Modal.jsx';
import { docTotals, euros } from '../accounting/accounting.js';
import ClientList from './ClientList.jsx';
import { keepInvoice, useKnownClients } from './history.js';

// Asked once an invoice is downloaded: should it join « Historique des factures »?
export default function AddToHistory({ doc, email = '', onClose }) {
  const [address, setAddress] = useState(email);
  const clients = useKnownClients();
  const [state, setState] = useState({ busy: false, error: '', done: false });
  const add = async () => {
    setState({ busy: true, error: '', done: false });
    try { await keepInvoice(doc, address.trim()); setState({ busy: false, error: '', done: true }); } catch (problem) { setState({ busy: false, error: problem.message, done: false }); }
  };
  return <Modal title={state.done ? 'Ajoutée à l’historique' : 'Ajouter à l’historique ?'} subtitle="FACTURE TÉLÉCHARGÉE" onClose={onClose}>
    {state.done
      ? <><p>La facture n° {doc.number} est dans « Historique des factures », à encaisser.</p><div className="advice-actions"><button type="button" className="button button-dark button-small" onClick={onClose}>Fermer</button></div></>
      : <>
        <p>Facture n° <b>{doc.number}</b> · {doc.name} · {euros(docTotals('facture', doc).total)}. Une fois dans l’historique, vous suivez son paiement et la retrouvez dans l’export pour la comptabilité.</p>
        <label className="field"><span>Adresse e-mail du client (facultatif)</span><input type="email" list="history-emails" value={address} onChange={event => setAddress(event.target.value)} placeholder="client@exemple.org" /><ClientList id="history-emails" clients={clients} field="email" /></label>
        {state.error && <p className="doc-error" role="alert">{state.error}</p>}
        <div className="advice-actions"><button type="button" className="button button-dark button-small" disabled={state.busy} onClick={add}>{state.busy ? 'Ajout…' : 'Oui, l’ajouter'}</button><button type="button" className="button button-quiet button-small" onClick={onClose}>Non, pas maintenant</button></div>
      </>}
  </Modal>;
}
