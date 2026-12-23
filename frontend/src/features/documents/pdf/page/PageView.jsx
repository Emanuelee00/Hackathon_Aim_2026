import { useEffect, useRef, useState } from 'react';
import { drawPage } from '../file/render.js';
import { shownSize } from '../file/save.js';
import { sampleColors, textLines } from '../file/text.js';
import ItemBox from './ItemBox.jsx';

// Le dessin d'une page (vide si c'est une page blanche), tournée comme demandé.
export function PageCanvas({ page, viewer, width }) {
  const canvas = useRef(null);
  const { width: pageWidth, height: pageHeight } = shownSize(page);
  useEffect(() => {
    if (!viewer) return undefined;
    let cancel = () => {};
    let gone = false;
    viewer.then(doc => { if (!gone) cancel = drawPage(doc, page.index, (page.rotate + page.turn) % 360, canvas.current, width); });
    return () => { gone = true; cancel(); };
  }, [viewer, page.index, page.rotate, page.turn, width]);
  return <canvas ref={canvas} className="pdf-canvas" style={{ width, height: (width * pageHeight) / pageWidth }} />;
}

// Les lignes de texte de la page, lues seulement quand l'outil « Modifier le texte » est choisi (null : pas encore lues).
function useTextLines(viewer, page, active) {
  const [lines, setLines] = useState(null);
  useEffect(() => {
    if (!active || !viewer) return undefined;
    let gone = false;
    viewer.then(doc => textLines(doc, page.index, (page.rotate + page.turn) % 360)).then(found => { if (!gone) setLines(found); }, () => { if (!gone) setLines([]); });
    return () => { gone = true; };
  }, [active, viewer, page.index, page.rotate, page.turn]);
  return active ? lines : null;
}

// Une page en grand : avec un outil choisi, un clic y pose l'élément ; sans outil, un clic à côté désélectionne. Avec « Modifier
// le texte », chaque ligne du PDF devient un bouton : un clic la remplace par un texte modifiable (onEditLine).
export default function PageView({ page, viewer, width, items, people = [], tool, selected, onPlace, onEditLine, onSelect, onChange, onRemove }) {
  const scale = width / shownSize(page).width;
  const sheet = useRef(null);
  const editing = tool === 'edit';
  const lines = useTextLines(viewer, page, editing);
  const replaced = new Set(items.map(item => item.line).filter(Boolean));
  const editLine = line => {
    const canvas = sheet.current.querySelector('canvas');
    onEditLine(page.key, line, sampleColors(canvas, { x: line.x, y: line.top, w: line.w, h: line.h }, canvas.width / shownSize(page).width));
  };
  const pick = event => {
    if (event.target !== event.currentTarget) return;
    if (!tool) return onSelect(null);
    if (editing) return undefined;
    // Sans cela, le même clic retirerait aussitôt le curseur de la zone de texte qu'il vient de poser (qui, vide, s'effacerait).
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    onPlace(page.key, { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale });
  };
  return <div ref={sheet} className={`pdf-page${tool && !editing ? ' is-placing' : ''}`} id={`page-${page.key}`}>
    <PageCanvas page={page} viewer={viewer} width={width} />
    {items.filter(item => item.cover).map(({ id, cover }) => <div key={`cover-${id}`} className="pdf-cover" style={{ left: cover.x * scale, top: cover.y * scale, width: cover.w * scale, height: cover.h * scale, background: cover.color }} />)}
    <div className="pdf-layer" onPointerDown={pick}>
      {lines?.filter(line => !replaced.has(line.key)).map(line => <button key={line.key} type="button" className="pdf-line" title="Modifier cette ligne" aria-label={`Modifier : ${line.text}`}
        style={{ left: (line.x - 1) * scale, top: (line.top - 1) * scale, width: (line.w + 2) * scale, height: (line.h + 2) * scale }}
        onPointerDown={event => { event.preventDefault(); event.stopPropagation(); editLine(line); }} />)}
      {lines && !lines.length && <p className="pdf-no-text">Pas de texte modifiable sur cette page : c’est sans doute une image (document scanné). Utilisez « Masquer » puis « Texte ».</p>}
      {items.map(item => <ItemBox key={item.id} item={item} person={item.type === 'field' ? people[item.signer] : null} scale={scale} selected={selected === item.id} onSelect={() => onSelect(item.id)} onChange={change => onChange(item.id, change)} onRemove={() => onRemove(item.id)} />)}
    </div>
  </div>;
}
