import { useEffect, useMemo, useState } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';
import { download } from '../../../../shared/lib/exports.js';
import { openPdf } from '../pdf/file/render.js';
import { PageCanvas } from '../pdf/page/PageView.jsx';
import { writePdf } from './layout.js';

// Écrire un document (lettre, attestation, compte rendu) : à droite, l'aperçu est le PDF lui-même, refait pendant qu'on écrit.
// Ensuite : le télécharger, ou l'ouvrir dans « Modifier un PDF » pour le signer.

const today = () => `Marseille, le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
const A4_PAGE = { index: 0, rotate: 0, turn: 0, width: 595.28, height: 841.89 };

function Preview({ bytes }) {
  const viewer = useMemo(() => bytes && openPdf(bytes), [bytes]);
  const [count, setCount] = useState(0);
  useEffect(() => { viewer?.then(doc => setCount(doc.numPages)); }, [viewer]);
  if (!viewer) return <div className="writer-preview" />;
  return <div className="writer-preview" aria-label="Aperçu du PDF">{Array.from({ length: count }, (_, index) => <PageCanvas key={`${index}-${count}`} page={{ ...A4_PAGE, index }} viewer={viewer} width={460} />)}</div>;
}

export default function Writer({ onOpen }) {
  const [draft, setDraft] = useState({ title: '', place: today(), header: true, text: '' });
  const [bytes, setBytes] = useState(null);
  const [logo, setLogo] = useState(null);
  const set = (key, value) => setDraft(all => ({ ...all, [key]: value }));
  useEffect(() => { fetch('/logo-chez-marthe.png').then(response => response.arrayBuffer()).then(data => setLogo(new Uint8Array(data))).catch(() => {}); }, []);
  // L'aperçu est refait un instant après la dernière touche (pas à chaque lettre).
  useEffect(() => {
    const timer = setTimeout(() => writePdf({ ...draft, logo }).then(setBytes), 350);
    return () => clearTimeout(timer);
  }, [draft, logo]);
  const name = `${draft.title.trim() || 'Document'}.pdf`;
  return <div className="writer">
    <div className="panel writer-fields">
      <label className="field"><span>Titre</span><input value={draft.title} onChange={event => set('title', event.target.value)} placeholder="Attestation de présence" /></label>
      <label className="field"><span>Lieu et date (en haut à droite ; vide : rien)</span><input value={draft.place} onChange={event => set('place', event.target.value)} /></label>
      <label className="site-check"><input type="checkbox" checked={draft.header} onChange={event => set('header', event.target.checked)} /> En-tête de l’association (logo et adresse)</label>
      <label className="field"><span>Texte</span><textarea rows={16} value={draft.text} onChange={event => set('text', event.target.value)} placeholder={'Écrivez ici.\n\n# Un intertitre commence par #\n- Une liste commence par un tiret\n\nUne ligne vide sépare les paragraphes.'} /></label>
      <div className="doc-actions">
        <button type="button" className="button button-dark" disabled={!bytes} onClick={() => download(name, bytes, 'application/pdf')}><Icon name="download" size={16} />Télécharger le PDF</button>
        <button type="button" className="button button-quiet" disabled={!bytes} onClick={() => onOpen({ bytes, name })}><Icon name="signature" size={16} />Ouvrir pour signer ou compléter</button>
      </div>
    </div>
    <Preview bytes={bytes} />
  </div>;
}
