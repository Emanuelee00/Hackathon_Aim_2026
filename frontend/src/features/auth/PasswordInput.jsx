import { useState } from 'react';
import Icon from '../../shared/components/Icon.jsx';

// The eye on the right shows the password while it is typed, and hides it again.
export default function PasswordInput({ name = 'password', value, onChange, autoComplete }) {
  const [shown, setShown] = useState(false);
  const label = shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe';
  return <span className="password-input">
    <input name={name} type={shown ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} required minLength={8} maxLength={128} />
    <button type="button" className="password-toggle" aria-label={label} aria-pressed={shown} title={label} onClick={() => setShown(!shown)}><Icon name={shown ? 'eyeOff' : 'eye'} size={18} /></button>
  </span>;
}
