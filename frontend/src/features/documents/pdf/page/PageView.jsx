import { useEffect, useRef } from 'react';
import { drawPage } from '../file/render.js';
import { shownSize } from '../file/save.js';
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

// Une page en grand : avec un outil choisi, un clic y pose l'élément ; sans outil, un clic à côté désélectionne.
export default function PageView({ page, viewer, width, items, people = [], tool, selected, onPlace, onSelect, onChange, onRemove }) {
  const scale = width / shownSize(page).width;
  const pick = event => {
    if (event.target !== event.currentTarget) return;
    if (!tool) return onSelect(null);
    // Sans cela, le même clic retirerait aussitôt le curseur de la zone de texte qu'il vient de poser (qui, vide, s'effacerait).
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    onPlace(page.key, { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale });
  };
  return <div className={`pdf-page${tool ? ' is-placing' : ''}`} id={`page-${page.key}`}>
    <PageCanvas page={page} viewer={viewer} width={width} />
    <div className="pdf-layer" onPointerDown={pick}>
      {items.map(item => <ItemBox key={item.id} item={item} person={item.type === 'field' ? people[item.signer] : null} scale={scale} selected={selected === item.id} onSelect={() => onSelect(item.id)} onChange={change => onChange(item.id, change)} onRemove={() => onRemove(item.id)} />)}
    </div>
  </div>;
}
