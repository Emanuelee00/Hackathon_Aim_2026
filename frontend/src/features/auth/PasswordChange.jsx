import { useState } from 'react';
import Modal from '../../shared/components/Modal.jsx';
import { changePassword } from './api.js';
import PasswordInput from './PasswordInput.jsx';

const empty = { password: '', new_password: '', again: '' };

// « Mot de passe », next to « Se déconnecter »: the account's own password, changed here. The other devices signed in
// with the old one are signed out.
export default function PasswordChange({ onClose }) {
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const change = ({ target }) => setForm(current => ({ ...current, [target.name]: target.value }));
  const submit = async event => {
    event.preventDefault();
    if (form.new_password !== form.again) { setError('Les deux nouveaux mots de passe ne sont pas identiques.'); return; }
    setBusy(true); setError('');
    try { await changePassword(form); setDone(true); setForm(empty); }
    catch (failure) { setError(failure.message); }
    setBusy(false);
  };
  return <Modal title="Changer mon mot de passe" subtitle="MON COMPTE" onClose={onClose}>
    {done
      ? <div className="password-change"><p role="status" className="auth-success">Votre nouveau mot de passe est enregistré. Il sert dès votre prochaine connexion ; les autres appareils connectés avec l’ancien sont déconnectés.</p><button type="button" className="button button-dark" onClick={onClose}>Fermer</button></div>
      : <form className="password-change" onSubmit={submit}>
        <label className="field"><span>Mot de passe actuel</span><PasswordInput value={form.password} onChange={change} autoComplete="current-password" /></label>
        <label className="field"><span>Nouveau mot de passe</span><PasswordInput name="new_password" value={form.new_password} onChange={change} autoComplete="new-password" /><small>8 caractères minimum.</small></label>
        <label className="field"><span>Nouveau mot de passe, encore une fois</span><PasswordInput name="again" value={form.again} onChange={change} autoComplete="new-password" /></label>
        {error && <p role="alert" className="field-error">{error}</p>}
        <button className="button button-dark" disabled={busy}>{busy ? 'Un instant…' : 'Enregistrer le nouveau mot de passe'}</button>
      </form>}
  </Modal>;
}
