import { useEffect, useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { download } from '../../../shared/lib/exports.js';
import { shrinkPhoto } from '../../../shared/lib/images.js';
import { readPdf } from './file/load.js';
import { BASELINE, savePdf } from './file/save.js';
import FormFields from './FormFields.jsx';
import PageList from './page/PageList.jsx';
import PageView from './page/PageView.jsx';
import SignaturePad, { SIGNATURE_KEY } from './SignaturePad.jsx';
import Toolbar from './Toolbar.jsx';
import usePdfDocument, { imageSize } from './usePdfDocument.js';
import { ACCEPT, OFFICE } from './file/convert.js';
import People from '../signing/People.jsx';
import SendModal from '../signing/SendModal.jsx';
import useSigning from '../signing/useSigning.js';

// « Modifier un PDF » : ouvrir un ou plusieurs PDF (ou des photos), écrire dessus, cocher, masquer, signer, ranger les pages,
// remplir le formulaire, puis télécharger le PDF. Tout se passe dans le navigateur : le fichier ne part pas sur le serveur.

const HINTS = { edit: 'Cliquez sur une ligne du PDF pour la réécrire : même taille, même style. La croix remet le texte d’origine.', field: 'Cliquez sur la page là où cette personne doit signer (le cadre s’agrandit par son coin).', cover: 'Cliquez sur la page : un rectangle blanc cache ce qui est dessous (on peut écrire par-dessus ensuite).', signature: 'Cliquez sur la page à l’endroit où signer.', image: 'Cliquez sur la page à l’endroit où poser l’image.' };

// Ce qu'un clic pose sur la page, centré sur le clic (le texte commence au clic).
function newItem(tool, page, { x, y }, stamp) {
  const id = crypto.randomUUID();
  if (tool === 'text' || tool === 'date') return { id, page, type: 'text', size: 12, x, y: y - 9, text: tool === 'date' ? new Date().toLocaleDateString('fr-FR') : '', fresh: tool === 'text' };
  if (tool === 'check') return { id, page, type: 'check', w: 14, h: 14, ratio: 1, x: x - 7, y: y - 7 };
  if (tool === 'cover') return { id, page, type: 'cover', w: 120, h: 18, x, y: y - 9 };
  if (tool === 'field') return { id, page, type: 'field', signer: stamp.signer, w: 150, h: 50, x: x - 75, y: y - 25 };
  const w = tool === 'signature' ? 150 : 180;
  return { id, page, type: tool, src: stamp.src, ratio: stamp.ratio, w, h: w / stamp.ratio, x: x - w / 2, y: y - w / stamp.ratio / 2 };
}

function savedSignature() {
  try { return JSON.parse(localStorage.getItem(SIGNATURE_KEY)) || null; } catch { return null; }
}

function Welcome({ onFiles, onBlank }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return <div className={`pdf-welcome${over ? ' is-over' : ''}`} onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={event => { event.preventDefault(); setOver(false); onFiles([...event.dataTransfer.files]); }}>
    <Icon name="upload" size={34} />
    <h2>Ouvrir un PDF, des photos ou un document</h2>
    <p>Glissez les fichiers ici ou choisissez-les. Plusieurs fichiers sont mis à la suite, dans un seul PDF. Un PDF ou une photo reste sur cet ordinateur ; un fichier Word, LibreOffice, Excel ou PowerPoint passe par le serveur pour devenir un PDF.</p>
    <div className="doc-actions">
      <button type="button" className="button button-dark" onClick={() => input.current.click()}><Icon name="upload" size={16} />Choisir sur l’ordinateur</button>
      <button type="button" className="button button-quiet" onClick={onBlank}><Icon name="filePlus" size={16} />Commencer sur une page blanche</button>
    </div>
    <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={event => { onFiles([...event.target.files]); event.target.value = ''; }} />
  </div>;
}

export default function PdfEditor({ opened, sender, onSent }) {
  const doc = usePdfDocument();
  const signing = useSigning(doc, sender, onSent);
  const [tool, setTool] = useState(null);
  const [selected, setSelected] = useState(null);
  const [signature, setSignature] = useState(savedSignature);
  const [stamp, setStamp] = useState(null);
  const [padOpen, setPadOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [width, setWidth] = useState(760);
  const column = useRef(null);
  const imageInput = useRef(null);
  // Retirer la dernière page qui reste ferme le document (retour à l'accueil), après confirmation.
  const changePage = (key, change) => {
    if (change !== 'remove' || doc.pages.length > 1) return doc.changePage(key, change);
    if (window.confirm('C’est la dernière page : la retirer ferme le document. Continuer ?')) { doc.reset(); setSelected(null); setTool(null); }
  };
  const [converting, setConverting] = useState(false);
  const open = async files => {
    setError(''); setConverting(files.some(file => OFFICE.test(file.name)));
    try { await doc.addFiles(files); } catch (problem) { setError(problem.message || 'Ce fichier n’a pas pu être ouvert (PDF protégé ou abîmé ?).'); } finally { setConverting(false); }
  };

  // Un document venu de « Écrire un document » : il remplace le PDF ouvert si on le veut, sinon il s'ajoute à la suite.
  useEffect(() => {
    if (!opened) return;
    if (doc.pages.length && window.confirm('Un PDF est déjà ouvert. Le fermer pour ouvrir ce document ?\n(Annuler : le document est ajouté à la suite.)')) doc.reset();
    readPdf(opened.bytes, opened.name).then(doc.addSource);
  }, [opened]);
  useEffect(() => {
    if (!column.current) return undefined;
    // Onglet caché : largeur 0, on garde la précédente.
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width > 0) setWidth(Math.min(860, Math.floor(entry.contentRect.width))); });
    observer.observe(column.current);
    return () => observer.disconnect();
  }, [doc.pages.length > 0]);
  useEffect(() => {
    const key = event => {
      if (event.key === 'Escape') setTool(null);
      if (selected && (event.key === 'Delete' || event.key === 'Backspace') && !['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName)) { doc.removeItem(selected); setSelected(null); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [selected]);

  const choose = id => {
    if (id === tool) return setTool(null);
    if (id === 'signature' && !signature) return setPadOpen(true);
    if (id === 'field' && !signing.people.length) return signing.setEditing(true);
    if (id === 'image') return imageInput.current.click();
    setTool(id);
  };
  const pickImage = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    const src = await shrinkPhoto(file, 1600, file.type === 'image/png' ? 'image/png' : 'image/jpeg');
    const { width: w, height: h } = await imageSize(src);
    setStamp({ src, ratio: w / h });
    setTool('image');
  };
  // « Modifier le texte » : la ligne d'origine est recouverte de la couleur du fond, et réécrite à l'identique, modifiable.
  const editLine = (page, line, { ink, paper }) => {
    const size = Math.round(line.size * 10) / 10;
    const item = { id: crypto.randomUUID(), page, type: 'text', text: line.text, size, x: line.x, y: line.base - BASELINE * size, font: line.font, color: ink, line: line.key, fresh: true,
      cover: { x: line.x - 1, y: line.top - 1, w: line.w + 2, h: line.h + 2, color: paper } };
    doc.addItem(item);
    setSelected(item.id);
  };
  const place = (page, point) => {
    const item = newItem(tool, page, point, { signature, image: stamp, field: { signer: signing.person } }[tool]);
    doc.addItem(item);
    setSelected(item.id);
    setTool(null);
  };
  const save = async () => {
    setBusy(true); setError('');
    try {
      const bytes = await savePdf(doc);
      download(`${(doc.sources[0]?.name || 'document').replace(/\.pdf$/i, '')} (modifié).pdf`, bytes, 'application/pdf');
    } catch (problem) { setError(`Le PDF n’a pas pu être créé : ${problem.message}`); } finally { setBusy(false); }
  };
  const chosen = doc.items.find(item => item.id === selected);

  const status = converting && <p className="funding-hint" role="status">Conversion en PDF… (quelques secondes)</p>;
  if (!doc.pages.length) return <><Welcome onFiles={open} onBlank={doc.addBlank} />{status}{error && <p className="doc-error" role="alert">{error}</p>}</>;
  return <div className="pdf-editor">
    <Toolbar tool={tool} onChoose={choose} signature={signature} onNewSignature={() => setPadOpen(true)} chosen={chosen} onResize={size => doc.updateItem(chosen.id, { size })} onStyle={change => doc.updateItem(chosen.id, change)}
      people={signing.people} person={signing.person} onPerson={index => { signing.setPerson(index); setTool('field'); }} onPeople={() => signing.setEditing(true)} canSend={signing.canSend} onSend={() => signing.setSending(true)}
      busy={busy} onSave={save} onAdd={open} onClose={() => { if (window.confirm('Fermer ce document ? Ce qui n’a pas été téléchargé sera perdu.')) { doc.reset(); setSelected(null); } }} />
    <input ref={imageInput} type="file" accept="image/*" hidden onChange={pickImage} />
    {tool && <p className="pdf-hint">{HINTS[tool] || 'Cliquez sur la page à l’endroit voulu.'} <kbd>Échap</kbd> pour annuler.</p>}
    {status}{error && <p className="doc-error" role="alert">{error}</p>}
    <FormFields sources={doc.sources} values={doc.values} onChange={doc.setValue} />
    <div className="pdf-body">
      <PageList pages={doc.pages} viewer={doc.viewer} onChange={changePage} onBlank={doc.addBlank} />
      <div className="pdf-pages" ref={column}>{doc.pages.map(page => <PageView key={page.key} page={page} viewer={page.source && doc.viewer(page.source)} width={width} items={doc.items.filter(item => item.page === page.key)} tool={tool} selected={selected}
        people={signing.people} onPlace={place} onEditLine={editLine} onSelect={setSelected} onChange={doc.updateItem} onRemove={id => { doc.removeItem(id); setSelected(null); }} />)}</div>
    </div>
    {signing.editing && <People people={signing.people} onClose={() => signing.setEditing(false)} onDone={next => { signing.applyPeople(next); setTool('field'); }} />}
    {signing.sending && <SendModal title={(doc.sources[0]?.name || '').replace(/\.pdf$/i, '')} people={signing.people} onSend={signing.send} onClose={() => signing.setSending(false)} />}
    {padOpen && <SignaturePad onClose={() => setPadOpen(false)} onDone={next => { setSignature(next); setPadOpen(false); setTool('signature'); }} />}
  </div>;
}
