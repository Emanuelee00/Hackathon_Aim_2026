import { useRef } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';

// Les outils (on en choisit un, puis on clique sur la page), la taille du texte choisi, et ce qui touche au fichier entier.
const TOOLS = [
  { id: 'text', label: 'Texte', icon: 'text' },
  { id: 'date', label: 'Date du jour', icon: 'calendar' },
  { id: 'check', label: 'Coche', icon: 'check' },
  { id: 'cover', label: 'Masquer', icon: 'eraser' },
  { id: 'image', label: 'Image', icon: 'image' },
  { id: 'signature', label: 'Signature', icon: 'signature' },
];

export default function Toolbar({ tool, onChoose, signature, onNewSignature, chosen, onResize, busy, onSave, onAdd, onClose }) {
  const more = useRef(null);
  return <div className="pdf-toolbar" role="toolbar" aria-label="Outils">
    {TOOLS.map(item => <button key={item.id} type="button" className={`pdf-tool${tool === item.id ? ' active' : ''}`} aria-pressed={tool === item.id} onClick={() => onChoose(item.id)}><Icon name={item.icon} size={17} />{item.label}</button>)}
    {signature && <button type="button" className="text-link" onClick={onNewSignature}>Changer ma signature</button>}
    {chosen?.type === 'text' && <span className="pdf-size">Taille
      <button type="button" className="icon-button" aria-label="Texte plus petit" onClick={() => onResize(Math.max(6, chosen.size - 1))}>A−</button>
      <strong>{chosen.size}</strong>
      <button type="button" className="icon-button" aria-label="Texte plus grand" onClick={() => onResize(Math.min(72, chosen.size + 1))}>A+</button>
    </span>}
    <span className="pdf-toolbar-end">
      <button type="button" className="button button-quiet button-small" onClick={() => more.current.click()}><Icon name="plus" size={15} />Ajouter un fichier</button>
      <button type="button" className="button button-dark button-small" disabled={busy} onClick={onSave}><Icon name="download" size={15} />{busy ? 'Création…' : 'Télécharger le PDF'}</button>
      <button type="button" className="text-link" onClick={onClose}>Fermer</button>
    </span>
    <input ref={more} type="file" accept="application/pdf,image/*" multiple hidden onChange={event => { onAdd([...event.target.files]); event.target.value = ''; }} />
  </div>;
}
