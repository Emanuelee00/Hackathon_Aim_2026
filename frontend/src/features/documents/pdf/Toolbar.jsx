import { useRef } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { ACCEPT } from './file/convert.js';
import { DEFAULT_FONT, FAMILIES } from './file/text.js';

// Les outils (on en choisit un, puis on clique sur la page), la taille du texte choisi, et ce qui touche au fichier entier.
const TOOLS = [
  { id: 'edit', label: 'Modifier le texte', icon: 'edit' },
  { id: 'text', label: 'Texte', icon: 'text' },
  { id: 'date', label: 'Date du jour', icon: 'calendar' },
  { id: 'check', label: 'Coche', icon: 'check' },
  { id: 'cover', label: 'Masquer', icon: 'eraser' },
  { id: 'image', label: 'Image', icon: 'image' },
  { id: 'signature', label: 'Ma signature', icon: 'signature' },
  { id: 'field', label: 'Faire signer', icon: 'users' },
];

// Police (standard du PDF), gras, italique et couleur d'un texte choisi.
function TextStyle({ font, color, onStyle }) {
  const set = change => onStyle({ font: { ...font, ...change } });
  return <>
    <select value={font.family} onChange={event => set({ family: event.target.value })} aria-label="Police">{Object.entries(FAMILIES).map(([id, family]) => <option key={id} value={id}>{family.label}</option>)}</select>
    <button type="button" className={`icon-button${font.bold ? ' is-on' : ''}`} aria-pressed={font.bold} aria-label="Gras" title="Gras" onClick={() => set({ bold: !font.bold })}><b>G</b></button>
    <button type="button" className={`icon-button${font.italic ? ' is-on' : ''}`} aria-pressed={font.italic} aria-label="Italique" title="Italique" onClick={() => set({ italic: !font.italic })}><i>I</i></button>
    <input type="color" value={color} onChange={event => onStyle({ color: event.target.value })} aria-label="Couleur du texte" title="Couleur du texte" />
  </>;
}

// people : les personnes qui doivent signer ; person : celle pour qui on place les cadres ; canSend : il y a au moins un cadre.
export default function Toolbar({ tool, onChoose, signature, onNewSignature, chosen, onResize, onStyle, people, person, onPerson, onPeople, canSend, onSend, busy, onSave, onAdd, onClose }) {
  const more = useRef(null);
  return <div className="pdf-toolbar" role="toolbar" aria-label="Outils">
    {TOOLS.map(item => <button key={item.id} type="button" className={`pdf-tool${tool === item.id ? ' active' : ''}`} aria-pressed={tool === item.id} onClick={() => onChoose(item.id)}><Icon name={item.icon} size={17} />{item.label}</button>)}
    {signature && <button type="button" className="text-link" onClick={onNewSignature}>Changer ma signature</button>}
    {people.length > 0 && <span className="pdf-person">Faire signer
      <select value={person} onChange={event => onPerson(Number(event.target.value))} aria-label="Personne pour qui placer la signature">{people.map((one, index) => <option key={index} value={index}>{one.name}</option>)}</select>
      <button type="button" className="text-link" onClick={onPeople}>Personnes…</button>
    </span>}
    {chosen?.type === 'text' && <span className="pdf-size">Taille
      <button type="button" className="icon-button" aria-label="Texte plus petit" onClick={() => onResize(Math.max(4, Math.round(chosen.size - 1)))}>A−</button>
      <strong>{Math.round(chosen.size * 10) / 10}</strong>
      <button type="button" className="icon-button" aria-label="Texte plus grand" onClick={() => onResize(Math.min(96, Math.round(chosen.size + 1)))}>A+</button>
      <TextStyle font={chosen.font || DEFAULT_FONT} color={chosen.color || '#1a1729'} onStyle={onStyle} />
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
