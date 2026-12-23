import { useEffect, useState } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';
import Modal from '../../../../shared/components/Modal.jsx';
import ClientList from '../clients/ClientList.jsx';
import { useKnownClients } from '../clients/clients.js';
import { draftMail, sendDoc } from './documentsApi.js';

// « Envoyer par e-mail » : le devis ou la facture part en PDF joint. L'objet et le texte sont ceux de la page Messages, à relire et
// à changer si on veut. L'e-mail part toujours de l'adresse du site (le service d'envoi n'accepte que celle de l'association) ;
// l'adresse des réponses, elle, peut être changée (par exemple la sienne).
export default function SendDocModal({ kind, doc, email, onSent, onClose }) {
  const clients = useKnownClients();
  const [to, setTo] = useState(email);
  const [mail, setMail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const word = kind === 'devis' ? 'le devis' : 'la facture';
  useEffect(() => {
    draftMail(kind, doc).then(setMail, failure => setError(failure.message));
  }, []);
  const set = (key, value) => setMail(current => ({ ...current, [key]: value }));
  const send = async event => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const answer = await sendDoc(kind, doc, to.trim(), null, { subject: mail.subject.trim(), message: mail.message.trim(), replyTo: mail.reply_to.trim() });
      onSent(answer.to);
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  return <Modal title={`Envoyer ${word} n° ${doc.number}`} subtitle="PAR E-MAIL, EN PDF" onClose={onClose} wide>
    {!mail ? <p className={error ? 'doc-error' : 'doc-note'} role={error ? 'alert' : undefined}>{error || 'Préparation de l’e-mail…'}</p>
      : <form className="send-doc" onSubmit={send}>
        {mail.ready === false && <p className="doc-error">L’envoi des e-mails n’est pas encore branché sur le serveur : l’e-mail ne pourra pas partir. Téléchargez le PDF et envoyez-le depuis votre messagerie.</p>}
        <label className="field"><span>À (adresse du client) *</span><input type="email" required list="send-doc-emails" value={to} onChange={event => setTo(event.target.value)} placeholder="client@exemple.org" autoFocus={!to} /><ClientList id="send-doc-emails" clients={clients} field="email" /></label>
        <label className="field"><span>Objet</span><input required value={mail.subject} onChange={event => set('subject', event.target.value)} /></label>
        <label className="field"><span>Message</span><textarea required rows={10} value={mail.message} onChange={event => set('message', event.target.value)} /></label>
        <p className="send-doc-attachment"><Icon name="file" size={16} />Pièce jointe : {kind === 'devis' ? 'Devis' : 'Facture'} {doc.number}.pdf</p>
        <div className="send-doc-addresses">
          <p><small>Envoyé depuis</small><strong>{mail.from}</strong></p>
          <label className="field"><span>Les réponses arrivent à</span><input type="email" required value={mail.reply_to} onChange={event => set('reply_to', event.target.value)} /></label>
        </div>
        <p className="doc-note">L’adresse d’envoi est celle du site : c’est la seule que le service d’e-mails accepte, et une autre adresse ferait passer l’e-mail pour un faux (spam). Pour recevoir la réponse ailleurs, changez « Les réponses arrivent à ». Le texte par défaut se règle dans la page Messages (« Factures et devis »).</p>
        {error && <p className="doc-error" role="alert">{error}</p>}
        <div className="doc-actions">
          <button className="button button-dark" disabled={busy}><Icon name="send" size={16} />{busy ? 'Envoi…' : `Envoyer ${word}`}</button>
          <button type="button" className="button button-quiet" onClick={onClose}>Annuler</button>
        </div>
      </form>}
  </Modal>;
}
