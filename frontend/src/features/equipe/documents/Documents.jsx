import { useState } from 'react';
import { PageIntro } from '../../../shared/components/Primitives.jsx';
import PdfEditor from './pdf/PdfEditor.jsx';
import Writer from './writer/Writer.jsx';
import './documents.css';

// « Documents » : modifier et signer un PDF, ou en écrire un. Les deux onglets restent ouverts en même temps (passer de l'un à
// l'autre ne perd rien). Chargé à part (React.lazy dans App.jsx) : pdf.js et pdf-lib ne pèsent que quand on vient ici.
const TABS = [['pdf', 'Modifier ou signer un PDF'], ['write', 'Écrire un document']];

export default function Documents() {
  const [tab, setTab] = useState('pdf');
  const [opened, setOpened] = useState(null);
  return <>
    <PageIntro eyebrow="ESPACE ÉQUIPE · DOCUMENTS" title="Documents" description="Écrire sur un PDF, le compléter, le signer, ranger ses pages ; ou écrire un document et l’obtenir en PDF. Les fichiers restent sur cet ordinateur." />
    <div className="doc-tabs" role="tablist">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`doc-tab${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>{label}</button>)}</div>
    <div hidden={tab !== 'pdf'}><PdfEditor opened={opened} /></div>
    <div hidden={tab !== 'write'}><Writer onOpen={file => { setOpened(file); setTab('pdf'); }} /></div>
  </>;
}
