import { useState } from 'react';
import { PageIntro } from '../../shared/components/Primitives.jsx';
import Converter from './convert/Converter.jsx';
import PdfEditor from './pdf/PdfEditor.jsx';
import Requests from './signing/Requests.jsx';
import Writer from './writer/Writer.jsx';
import './documents.css';

// « Documents » : modifier et signer un PDF, ou en écrire un. Les deux onglets restent ouverts en même temps (passer de l'un à
// l'autre ne perd rien). Chargé à part (React.lazy dans App.jsx) : pdf.js et pdf-lib ne pèsent que quand on vient ici.
const TABS = [['pdf', 'Modifier ou signer un PDF'], ['write', 'Écrire un document'], ['convert', 'Convertir'], ['signatures', 'Signatures']];

export default function Documents({ sender = '' }) {
  const [tab, setTab] = useState('pdf');
  const [opened, setOpened] = useState(null);
  const [sent, setSent] = useState(0);
  return <>
    <PageIntro eyebrow="ESPACE ÉQUIPE · DOCUMENTS" title="Documents" description="Modifier le texte d’un PDF, le compléter, le signer, ranger ses pages ; écrire un document ; convertir d’un format à l’autre ; faire signer d’autres personnes par un lien personnel." />
    <div className="doc-tabs" role="tablist">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`doc-tab${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>{label}</button>)}</div>
    <div hidden={tab !== 'pdf'}><PdfEditor opened={opened} sender={sender} onSent={() => setSent(count => count + 1)} /></div>
    {tab === 'signatures' && <Requests refresh={sent} />}
    <div hidden={tab !== 'convert'}><Converter onOpen={file => { setOpened(file); setTab('pdf'); }} /></div>
    <div hidden={tab !== 'write'}><Writer onOpen={file => { setOpened(file); setTab('pdf'); }} /></div>
  </>;
}
