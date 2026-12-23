import { useRef } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { ACCEPT } from './file/convert.js';

// Les outils (on en choisit un, puis on clique sur la page), la taille du texte choisi, et ce qui touche au fichier entier.
const TOOLS = [
  { id: 'text', label: 'Texte', icon: 'text' },
  { id: 'date', label: 'Date du jour', icon: 'calendar' },
  { id: 'check', label: 'Coche', icon: 'check' },
  { id: 'cover', label: 'Masquer', icon: 'eraser' },
  { id: 'image', label: 'Image', icon: 'image' },
  { id: 'signature', label: 'Ma signature', icon: 'signature' },
  { id: 'field', label: 'Faire signer', icon: 'users' },
];

// people : les personnes qui doivent signer ; person : celle pour qui on place les cadres ; canSend : il y a au moins un cadre.
export default function Toolbar({ tool, onChoose, signature, onNewSignature, chosen, onResize, people, person, onPerson, onPeople, canSend, onSend, busy, onSave, onAdd, onClose }) {
  const more = useRef(null);
  return <div className="pdf-toolbar" role="toolbar" aria-label="Outils">
    {TOOLS.map(item => <button key={item.id} type="button" className={`pdf-tool${tool === item.id ? ' active' : ''}`} aria-pressed={tool === item.id} onClick={() => onChoose(item.id)}><Icon name={item.icon} size={17} />{item.label}</button>)}
    {signature && <button type="button" className="text-link" onClick={onNewSignature}>Changer ma signature</button>}
    {people.length > 0 && <span className="pdf-person">Faire signer
      <select value={person} onChange={event => onPerson(Number(event.target.value))} aria-label="Personne pour qui placer la signature">{people.map((one, index) => <option key={index} value={index}>{one.name}</option>)}</select>
      <button type="button" className="text-link" onClick={onPeople}>Personnes…</button>
    </span>}
    {chosen?.type === 'text' && <span className="pdf-size">Taille
      <button type="button" className="icon-button" aria-label="Texte plus petit" onClick={() => onResize(Math.max(6, chosen.size - 1))}>A−</button>
      <strong>{chosen.size}</strong>
      <button type="button" className="icon-button" aria-label="Texte plus grand" onClick={() => onResize(Math.min(72, chosen.size + 1))}>A+</button>
    </span>}
    <span className="pdf-toolbar-end">
      <button type="button" className="button button-quiet button-small" onClick={() => more.current.click()}><Icon name="plus" size={15} />Ajouter un fichier</button>
      <button type="button" className={`button button-small ${canSend ? 'button-quiet' : 'button-dark'}`} disabled={busy} onClick={onSave}><Icon name="download" size={15} />{busy ? 'Création…' : 'Télécharger le PDF'}</button>
      {canSend && <button type="button" className="button button-dark button-small" disabled={busy} onClick={onSend}><Icon name="send" size={15} />Envoyer pour signature</button>}
      <button type="button" className="text-link" onClick={onClose}>Fermer</button>
    </span>
    <input ref={more} type="file" accept={ACCEPT} multiple hidden onChange={event => { onAdd([...event.target.files]); event.target.value = ''; }} />
  </div>;
}
