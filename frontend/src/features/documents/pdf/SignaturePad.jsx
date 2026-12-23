import { useEffect, useRef, useState } from 'react';
import '@fontsource/instrument-serif/latin-400-italic.css';
import Modal from '../../../shared/components/Modal.jsx';
import { shrinkPhoto } from '../../../shared/lib/images.js';
import { imageSize } from './usePdfDocument.js';

// Sa signature : dessinée (souris, doigt, stylet), écrite au clavier ou prise d'une image. Elle devient une image PNG
// transparente, recadrée au plus près. « Retenir » la garde sur cet ordinateur seulement (jamais sur le serveur).
export const SIGNATURE_KEY = 'marthe-signature';
const INK = '#1a1729';

// Recadre le dessin sur ce qui est tracé (pixels non transparents), avec une petite marge.
function cropped(canvas) {
  const { width, height } = canvas;
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (pixels[(y * width + x) * 4 + 3] > 20) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  if (right < 0) return null;
  const pad = 8;
  const out = Object.assign(document.createElement('canvas'), { width: right - left + 2 * pad, height: bottom - top + 2 * pad });
  out.getContext('2d').drawImage(canvas, left - pad, top - pad, out.width, out.height, 0, 0, out.width, out.height);
  return { src: out.toDataURL('image/png'), ratio: out.width / out.height };
}

// Le tracé au pointeur, lissé (courbes entre les milieux des points).
function useDrawing(canvas) {
  useEffect(() => {
    const board = canvas.current;
    const context = board.getContext('2d');
    let points = null;
    const at = event => { const box = board.getBoundingClientRect(); return [(event.clientX - box.left) * (board.width / box.width), (event.clientY - box.top) * (board.height / box.height)]; };
    const down = event => { board.setPointerCapture(event.pointerId); points = [at(event)]; };
    const move = event => {
      if (!points) return;
      points.push(at(event));
      if (points.length < 3) return;
      const [a, b, c] = points.slice(-3);
      Object.assign(context, { strokeStyle: INK, lineWidth: 5, lineCap: 'round', lineJoin: 'round' });
      context.beginPath();
      context.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      context.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2);
      context.stroke();
    };
    const up = () => { points = null; };
    board.addEventListener('pointerdown', down);
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    return () => { board.removeEventListener('pointerdown', down); board.removeEventListener('pointermove', move); board.removeEventListener('pointerup', up); };
  }, [canvas]);
}

// Le nom écrit devient une image, dans une police manuscrite.
async function typed(name) {
  await document.fonts.load('italic 96px "Instrument Serif"');
  const canvas = Object.assign(document.createElement('canvas'), { width: 1400, height: 260 });
  const context = canvas.getContext('2d');
  Object.assign(context, { font: 'italic 120px "Instrument Serif", cursive', fillStyle: INK, textBaseline: 'middle' });
  context.fillText(name, 20, 130);
  return cropped(canvas);
}

export default function SignaturePad({ onDone, onClose }) {
  const [mode, setMode] = useState('draw');
  const [name, setName] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const board = useRef(null);
  const file = useRef(null);
  useDrawing(board);
  const finish = signature => {
    if (!signature) return setError(mode === 'draw' ? 'Signez dans le cadre avant de valider.' : 'Écrivez votre nom avant de valider.');
    try { if (remember) localStorage.setItem(SIGNATURE_KEY, JSON.stringify(signature)); } catch { /* la signature sert quand même cette fois */ }
    onDone(signature);
  };
  const pickImage = async event => {
    const [chosen] = event.target.files;
    if (!chosen) return;
    try { const src = await shrinkPhoto(chosen, 900, 'image/png'); const { width, height } = await imageSize(src); finish({ src, ratio: width / height }); } catch (problem) { setError(problem.message); }
  };
  return <Modal title="Ma signature" subtitle="DOCUMENTS" onClose={onClose}>
    <div className="doc-tabs" role="tablist">{[['draw', 'La dessiner'], ['type', 'L’écrire']].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={mode === id} className={`doc-tab${mode === id ? ' active' : ''}`} onClick={() => { setMode(id); setError(''); }}>{label}</button>)}
      <button type="button" className="doc-tab" onClick={() => file.current.click()}>Depuis une image</button>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pickImage} />
    </div>
    <canvas ref={board} width={1200} height={400} className="signature-board" hidden={mode !== 'draw'} aria-label="Cadre où signer" />
    {mode === 'type' && <label className="field"><span>Votre nom</span><input value={name} onChange={event => setName(event.target.value)} autoFocus /><strong className="signature-typed">{name || 'Prénom Nom'}</strong></label>}
    <label className="site-check"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /> Retenir ma signature sur cet ordinateur (pas sur un ordinateur partagé)</label>
    {error && <p className="doc-error" role="alert">{error}</p>}
    <div className="doc-actions">
      <button type="button" className="button button-dark" onClick={async () => finish(mode === 'draw' ? cropped(board.current) : name.trim() && await typed(name.trim()))}>Utiliser cette signature</button>
      {mode === 'draw' && <button type="button" className="button button-quiet" onClick={() => board.current.getContext('2d').clearRect(0, 0, 1200, 400)}>Effacer</button>}
    </div>
  </Modal>;
}
