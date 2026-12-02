import { useState } from 'react';
import Icon from '../../shared/components/Icon.jsx';
import { spaces, spaceUrl } from '../../shared/lib/spaces.js';
import { Brand } from '../public/landing/shell/Brand.jsx';
import { signIn, signUp } from './api.js';

// Same rules as accounts/models.py: team accounts are created by the team, residents and associations request one.
const openSignUp = ['benevoles'];
const requestSignUp = ['residents', 'partenaires'];

// Left panel of the page: a photo of the place and a word for each audience.
const welcome = {
  residents: { photo: '/foto/sororite.webp', title: 'Votre espace, à votre rythme', text: 'Vos propositions d’activités, votre parcours et votre plan emploi, au même endroit.' },
  equipe: { photo: '/foto/panneaux.webp', title: 'Coordonner la vie du lieu', text: 'Les demandes, le calendrier, les espaces et les bilans de Chez Marthe.' },
  benevoles: { photo: '/foto/jardin.webp', title: 'Merci pour le coup de main', text: 'Choisissez les missions qui vous plaisent, l’équipe vous confirme la veille.' },
  partenaires: { photo: '/foto/cantine.webp', title: 'Un seul agenda pour tout le lieu', text: 'Vos créneaux, votre agenda synchronisé et vos réservations d’espaces.' },
};

// The eye on the right shows the password while it is typed, and hides it again.
function PasswordInput({ value, onChange, autoComplete }) {
  const [shown, setShown] = useState(false);
  return <span className="password-input">
    <input name="password" type={shown ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} required minLength={8} />
    <button type="button" className="password-toggle" aria-label={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={shown} title={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onClick={() => setShown(!shown)}><Icon name={shown ? 'eyeOff' : 'eye'} size={18} /></button>
  </span>;
}

function Fields({ spaceId, signingUp, form, change }) {
  const association = spaceId === 'partenaires';
  return <>
    {signingUp && <label className="field"><span>{association ? 'Nom de l’association' : 'Prénom'}</span><input name="name" value={form.name} onChange={change} autoComplete={association ? 'organization' : 'given-name'} required maxLength={120} /></label>}
    <label className="field"><span>Adresse e-mail</span><input name="email" type="email" value={form.email} onChange={change} autoComplete="email" required /></label>
    <label className="field"><span>Mot de passe</span><PasswordInput value={form.password} onChange={change} autoComplete={signingUp ? 'new-password' : 'current-password'} />{signingUp && <small>8 caractères minimum.</small>}</label>
  </>;
}

export default function SignIn({ spaceId, onSignedIn }) {
  const space = spaces.find(item => item.id === spaceId);
  const intro = welcome[spaceId];
  const [signingUp, setSigningUp] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(false);
  const requesting = requestSignUp.includes(spaceId);
  const change = ({ target }) => setForm(current => ({ ...current, [target.name]: target.value }));
  const submit = async formEvent => {
    formEvent.preventDefault();
    setBusy(true); setError('');
    try {
      const result = await (signingUp ? signUp : signIn)(spaceId, form);
      if (result.pending) { setRequested(true); setSigningUp(false); setBusy(false); setForm(current => ({ ...current, password: '' })); }
      else onSignedIn(result);
    }
    catch (failure) { setError(failure.message); setBusy(false); }
  };
  const switchMode = () => { setSigningUp(!signingUp); setError(''); setRequested(false); };

  return <div className="auth-page">
    <aside className="auth-intro" style={{ '--auth-photo': `url(${intro.photo})` }}>
      <Brand />
      <div>
        <p className="cover-kicker"><Icon name={space.icon} size={16} />Espace {space.label}</p>
        <h2>{intro.title}</h2>
        <p>{intro.text}</p>
      </div>
      <a className="auth-back" href={spaceUrl(null)}><Icon name="back" size={15} />Retour à l’accueil</a>
    </aside>
    <main className="auth-main">
      <form className="auth-card" onSubmit={submit}>
        <h1>{signingUp ? (requesting ? 'Demander un accès' : 'Créer mon compte') : 'Bon retour parmi nous'}</h1>
        <p className="auth-lead">{signingUp ? (requesting ? 'L’équipe de Chez Marthe valide chaque demande avant d’ouvrir l’accès.' : 'Quelques secondes suffisent.') : 'Connectez-vous pour retrouver votre espace.'}</p>
        {requested && <p role="status" className="auth-success">Votre demande est bien déposée. Vous pourrez vous connecter dès que l’équipe l’aura validée.</p>}
        <Fields spaceId={spaceId} signingUp={signingUp} form={form} change={change} />
        {error && <p role="alert" className="field-error">{error}</p>}
        <button className="button button-dark button-large" disabled={busy}>{busy ? 'Un instant…' : signingUp ? (requesting ? 'Déposer ma demande' : 'Créer mon compte') : 'Se connecter'}</button>
        {openSignUp.includes(spaceId) || requesting
          ? <p className="auth-note">{signingUp ? 'Vous avez déjà un compte ?' : 'Pas encore de compte ?'} <button type="button" className="text-link" onClick={switchMode}>{signingUp ? 'Se connecter' : requesting ? 'Déposer une demande' : 'En créer un'}</button></p>
          : <p className="auth-note">Les comptes de cet espace sont créés par l’équipe de Chez Marthe. Besoin d’un accès ? Écrivez-nous sur <a className="text-link" href="https://www.chezmarthe.org/" target="_blank" rel="noreferrer">chezmarthe.org</a>.</p>}
      </form>
    </main>
  </div>;
}
