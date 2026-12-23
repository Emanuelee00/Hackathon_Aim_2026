import { useEffect, useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { readPdf } from '../pdf/file/load.js';
import { openPdf } from '../pdf/file/render.js';
import { PageCanvas } from '../pdf/page/PageView.jsx';
import SignaturePad from '../pdf/SignaturePad.jsx';
import { readSigning, sign, signingPdf } from './api.js';
import '../documents.css';

// /signer/<lien> : la personne invitée lit le document, signe dans ses cadres, donne son accord, puis envoie. Sans compte : le lien
// personnel reçu par e-mail suffit. Le serveur garde le moment, l'adresse IP et le navigateur pour le certificat.
const token = () => window.location.pathname.replace(/^\/signer\/|\/$/g, '');

function useWidth(box) {
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width) setWidth(Math.min(860, entry.contentRect.width)); });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [box]);
  return width;
}

function Pages({ file, fields, signature, onField }) {
  const box = useRef(null);
  const width = useWidth(box);
  return <div ref={box} className="pdf-pages sign-pages">{file.pages.map((page, index) => {
    const scale = width / page.width;
    return <div key={index} className="pdf-page" style={{ width }}>
      <PageCanvas page={{ ...page, index, turn: 0 }} viewer={file.viewer} width={width} />
      {fields.filter(field => field.page === index).map((field, at) => <button key={at} type="button" className={`sign-field${signature ? ' is-signed' : ''}`} onClick={onField}
        style={{ left: field.x * scale, top: field.y * scale, width: field.w * scale, height: field.h * scale }} aria-label={signature ? 'Changer ma signature' : 'Signer ici'}>
        {signature ? <img src={signature.src} alt="Ma signature" /> : <span><Icon name="signature" size={16} />Signer ici</span>}
      </button>)}
    </div>;
  })}</div>;
}

export default function SigningPage() {
  const [info, setInfo] = useState(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [signature, setSignature] = useState(null);
  const [padOpen, setPadOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const details = await readSigning(token());
        setInfo(details);
        if (details.status === 'cancelled') return;
        const response = await fetch(signingPdf(token()));
        if (!response.ok) throw new Error('Le document n’a pas pu être chargé. Rechargez la page.');
        const bytes = new Uint8Array(await response.arrayBuffer());
        const pdf = await readPdf(bytes, details.title);
        setFile({ pages: pdf.pages, viewer: openPdf(bytes) });
      } catch (failure) { setError(failure.message); }
    })();
  }, []);
  const send = async () => {
    setBusy(true); setError('');
    try { setInfo(await sign(token(), signature.src)); window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };

  if (!info) return <section className="sign-page"><p className={error ? 'doc-error' : 'funding-hint'} role={error ? 'alert' : undefined}>{error || 'Chargement du document…'}</p></section>;
  const others = info.signers.filter(signer => signer.name !== info.name);
  const waitingFor = others.filter(signer => !signer.signed).map(signer => signer.name);
  return <section className="sign-page">
    <header className="sign-head">
      <p className="kicker">DOCUMENT À SIGNER</p>
      <h1>{info.title}</h1>
      <p>Bonjour {info.name}, {info.by} (association Chez Marthe) vous demande de lire et de signer ce document.</p>
      {info.message && <blockquote>{info.message}</blockquote>}
    </header>
    {info.status === 'cancelled' && <p className="doc-error">Cette demande de signature a été annulée. Pour toute question, écrivez à l’équipe de Chez Marthe.</p>}
    {info.signed && <div className="panel sign-done"><Icon name="check" size={22} /><div>
      <h2>Merci, votre signature est enregistrée.</h2>
      <p>{info.status === 'done' ? 'Tout le monde a signé : le document signé vous a été envoyé par e-mail. Vous pouvez aussi le télécharger ici.' : `Quand ${waitingFor.join(', ')} aura signé, vous recevrez le document signé par e-mail.`}</p>
      {info.status === 'done' && <a className="button button-dark button-small" href={signingPdf(token())} download={`${info.title} (signé).pdf`}><Icon name="download" size={15} />Télécharger le document signé</a>}
    </div></div>}
    {!info.signed && info.status === 'waiting' && <div className="panel sign-steps">
      <ol>
        <li>Lisez le document en entier.</li>
        <li>Cliquez sur {info.fields.length > 1 ? `les ${info.fields.length} cadres « Signer ici »` : 'le cadre « Signer ici »'} pour dessiner ou écrire votre signature.</li>
        <li>Donnez votre accord, puis « Signer le document ».</li>
      </ol>
      {others.length > 0 && <p className="funding-hint">Signent aussi : {others.map(signer => `${signer.name}${signer.signed ? ' (a signé)' : ''}`).join(', ')}.</p>}
    </div>}
    {error && <p className="doc-error" role="alert">{error}</p>}
    {file && <Pages file={file} fields={info.signed || info.status !== 'waiting' ? [] : info.fields} signature={signature} onField={() => setPadOpen(true)} />}
    {!info.signed && info.status === 'waiting' && file && <div className="panel sign-confirm">
      <label className="site-check"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> {info.consent}</label>
      <button type="button" className="button button-dark" disabled={!signature || !consent || busy} onClick={send}><Icon name="signature" size={16} />{busy ? 'Envoi…' : 'Signer le document'}</button>
      {!signature && <p className="funding-hint">Signez d’abord dans le cadre prévu sur le document.</p>}
    </div>}
    <p className="sign-legal">Signature électronique simple (règlement eIDAS). Le moment de la signature, votre adresse IP et votre navigateur sont inscrits sur un certificat joint au document. <a href="/politique-de-confidentialite">Données personnelles</a></p>
    {padOpen && <SignaturePad onClose={() => setPadOpen(false)} onDone={next => { setSignature(next); setPadOpen(false); }} />}
  </section>;
}
