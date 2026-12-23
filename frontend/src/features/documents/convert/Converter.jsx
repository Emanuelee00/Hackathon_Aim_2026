import { useEffect, useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { download } from '../../../shared/lib/exports.js';
import { baseName } from './browser.js';
import { CONVERSIONS, KIND_LABELS, kindOf } from './formats.js';
import { officeReady, serverConvert } from './server.js';
import { zip } from './zip.js';

// « Convertir » : choisir un ou plusieurs fichiers du même type, puis ce qu'ils doivent devenir. Le résultat se télécharge (un ZIP
// s'il y a plusieurs fichiers) ; un PDF peut aussi s'ouvrir dans l'éditeur.
const TYPES = { pdf: 'application/pdf', zip: 'application/zip' };
const size = bytes => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`);

async function run(conversion, files, password) {
  if (conversion.here) {
    if (conversion.all) return conversion.here(files);
    return (await Promise.all(files.map(file => conversion.here(file)))).flat();
  }
  const out = [];
  for (const file of files) out.push({ name: `${baseName(file.name)}${conversion.suffix || ''}.${conversion.ext}`, bytes: await serverConvert(file, conversion.server, password) });
  return out;
}

export default function Converter({ onOpen }) {
  const input = useRef(null);
  const [files, setFiles] = useState([]);
  const [over, setOver] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [office, setOffice] = useState(true);
  useEffect(() => { officeReady().then(setOffice); }, []);
  const kind = files.length ? kindOf(files[0]) : null;
  const officeKind = ['text', 'sheet', 'slides'].includes(kind);
  const choose = list => {
    setError(''); setDone(null); setChosen(null);
    const kinds = new Set(list.map(kindOf));
    if (kinds.has(null)) return setError('Formats possibles : PDF, images, Word, LibreOffice, Excel, PowerPoint, RTF, texte ou CSV.');
    if (kinds.size > 1) return setError('Choisissez des fichiers du même type (par exemple seulement des PDF, ou seulement des photos).');
    setFiles(list);
  };
  const convert = async conversion => {
    if (conversion.password && !password) return setChosen(conversion.id);
    setBusy(conversion.id); setError(''); setDone(null);
    try {
      const results = await run(conversion, files, password);
      const single = results.length === 1 ? results[0] : null;
      const name = single ? single.name : `${files.length > 1 ? 'Fichiers convertis' : baseName(files[0].name)} (${conversion.label}).zip`;
      download(name, single ? single.bytes : zip(results), TYPES[single ? single.name.split('.').pop() : 'zip'] || 'application/octet-stream');
      setDone({ name, pdf: single?.name.endsWith('.pdf') ? single : null, count: results.length });
      setPassword(''); setChosen(null);
    } catch (problem) {
      setError(problem.message || 'La conversion a échoué.');
    } finally { setBusy(''); }
  };

  return <div className="convert">
    <div className={`pdf-welcome${over ? ' is-over' : ''}`} onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={event => { event.preventDefault(); setOver(false); choose([...event.dataTransfer.files]); }}>
      <Icon name="rotate" size={30} />
      <h2>{files.length ? `${files.length} ${KIND_LABELS[kind]}${files.length > 1 ? 's' : ''} à convertir` : 'Convertir un fichier'}</h2>
      {files.length ? <ul className="convert-files">{files.map(file => <li key={`${file.name}-${file.size}`}><strong>{file.name}</strong> · {size(file.size)}</li>)}</ul>
        : <p>{office ? 'PDF, photos, Word, LibreOffice, Excel, PowerPoint…' : 'PDF ou photos.'} Glissez un ou plusieurs fichiers ici, ou choisissez-les.</p>}
      <div className="doc-actions"><button type="button" className="button button-dark" onClick={() => input.current.click()}><Icon name="upload" size={16} />{files.length ? 'Choisir d’autres fichiers' : 'Choisir sur l’ordinateur'}</button></div>
      <input ref={input} type="file" multiple hidden onChange={event => { choose([...event.target.files]); event.target.value = ''; }} />
    </div>
    {error && <p className="doc-error" role="alert">{error}</p>}
    {done && <p className="sign-ok" role="status"><Icon name="check" size={16} />« {done.name} » est téléchargé{done.count > 1 ? ` (${done.count} fichiers)` : ''}.
      {done.pdf && <button type="button" className="text-link" onClick={() => onOpen({ bytes: done.pdf.bytes, name: done.pdf.name })}>L’ouvrir dans l’éditeur</button>}</p>}
    {officeKind && !office && <p className="doc-error" role="alert">Les fichiers Word, Excel et PowerPoint ne se convertissent pas sur ce serveur. Enregistrez-le en PDF depuis Word, Excel ou PowerPoint (Fichier › Enregistrer sous › PDF), puis convertissez ou ouvrez le PDF ici.</p>}
    {kind && !(officeKind && !office) && <>
      <h3 className="convert-title">Convertir en</h3>
      <div className="convert-grid">{CONVERSIONS[kind].filter(conversion => !conversion.all || conversion.id !== 'merge' || files.length > 1).map(conversion => <div key={conversion.id} className={`convert-card${chosen === conversion.id ? ' is-chosen' : ''}`}>
        <button type="button" disabled={Boolean(busy)} onClick={() => convert(conversion)}>
          <strong>{busy === conversion.id ? 'Conversion…' : conversion.label}</strong>
          {conversion.hint && <span>{conversion.hint}</span>}
          <em>{conversion.here ? 'Sur cet ordinateur' : 'Par le serveur'}</em>
        </button>
        {chosen === conversion.id && <form className="convert-password" onSubmit={event => { event.preventDefault(); convert(conversion); }}>
          <label className="field"><span>Mot de passe</span><input type="password" autoFocus value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" /></label>
          <button type="submit" className="button button-dark button-small" disabled={!password || Boolean(busy)}>Valider</button>
        </form>}
      </div>)}</div>
      <p className="funding-hint">« Sur cet ordinateur » : le fichier ne quitte pas l’ordinateur. « Par le serveur » : il est envoyé au serveur de Chez Marthe le temps de la conversion, puis effacé.</p>
    </>}
  </div>;
}
