import { useEffect, useRef } from 'react';
import Icon from '../../../../shared/components/Icon.jsx';
import { LINE } from '../file/save.js';
import { FAMILIES, cssFont } from '../file/text.js';

// Une chose posée sur la page : texte (écrit sur place), signature, image, coche ou rectangle blanc. On l'attrape pour la
// déplacer, le coin en bas à droite l'agrandit. Les mesures sont en points du PDF ; `scale` les met à la taille de l'écran.

const measure = document.createElement('canvas').getContext('2d');

// Largeur de la zone de texte : celle de sa plus longue ligne, mesurée dans la police choisie (Arial à l'écran, Helvetica au PDF…).
function textWidth(text, size, font) {
  measure.font = cssFont(font, size);
  return Math.max(size * 2, ...text.split('\n').map(line => measure.measureText(line).width)) + size * 0.4;
}

// Suit le pointeur à partir d'un appui : `apply` reçoit le déplacement en points depuis le début.
function follow(event, scale, apply) {
  event.preventDefault();
  event.stopPropagation();
  const target = event.currentTarget;
  const start = { x: event.clientX, y: event.clientY };
  target.setPointerCapture(event.pointerId);
  const move = next => apply((next.clientX - start.x) / scale, (next.clientY - start.y) / scale);
  const stop = () => ['pointermove', 'pointerup', 'pointercancel'].forEach((name, index) => target.removeEventListener(name, index ? stop : move));
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', stop);
  target.addEventListener('pointercancel', stop);
}

// La coche suit le même tracé que dans le PDF (save.js). Un cadre à faire signer montre le nom de la personne, dans sa couleur.
function Mark({ item, person }) {
  if (item.type === 'field') return <span className="pdf-field-label" style={{ color: person?.color }}>Signature<br />{person?.name || '?'}</span>;
  if (item.type === 'check') return <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path d="M0.12 0.55 L0.4 0.85 L0.9 0.15" fill="none" stroke="currentColor" strokeWidth={0.11} /></svg>;
  if (item.src) return <img src={item.src} alt="" draggable={false} />;
  return null;
}

export default function ItemBox({ item, person, scale, selected, onSelect, onChange, onRemove }) {
  const text = useRef(null);
  useEffect(() => { if (item.fresh) { text.current?.focus(); onChange({ fresh: false }); } }, []);
  const move = event => { onSelect(); const { x, y } = item; follow(event, scale, (dx, dy) => onChange({ x: Math.round(x + dx), y: Math.round(y + dy) })); };
  const resize = event => {
    const { w, h } = item;
    follow(event, scale, (dx, dy) => {
      const width = Math.max(8, w + dx);
      onChange(item.ratio ? { w: width, h: width / item.ratio } : { w: width, h: Math.max(6, h + dy) });
    });
  };
  const isText = item.type === 'text';
  const box = isText ? { width: textWidth(item.text, item.size, item.font) * scale, height: (item.text.split('\n').length * LINE * item.size) * scale } : { width: item.w * scale, height: item.h * scale };
  return <div className={`pdf-item pdf-item-${item.type}${selected ? ' is-selected' : ''}`} style={{ left: item.x * scale, top: item.y * scale, ...box, '--person': person?.color }}
    onPointerDown={isText ? event => { event.stopPropagation(); onSelect(); } : move}>
    {isText ? <textarea ref={text} value={item.text} spellCheck={false} aria-label="Texte posé sur la page" style={{ fontSize: item.size * scale, lineHeight: LINE, fontFamily: FAMILIES[item.font?.family || 'sans'].css, fontWeight: item.font?.bold ? 700 : 400, fontStyle: item.font?.italic ? 'italic' : 'normal', color: item.color }}
      onChange={event => onChange({ text: event.target.value })} onBlur={() => { if (!item.text.trim() && !item.cover) onRemove(); }} /> : <Mark item={item} person={person} />}
    {selected && isText && <button type="button" className="pdf-item-grip" aria-label="Déplacer le texte" title="Attraper pour déplacer" onPointerDown={move}><Icon name="grip" size={14} /></button>}
    {selected && !isText && <span className="pdf-item-resize" aria-hidden="true" onPointerDown={event => { event.stopPropagation(); resize(event); }} />}
    {selected && <button type="button" className="pdf-item-remove" aria-label={item.cover ? 'Remettre le texte d’origine' : 'Retirer'} title={item.cover ? 'Remettre le texte d’origine' : 'Retirer'} onPointerDown={event => event.stopPropagation()} onClick={onRemove}><Icon name="close" size={13} /></button>}
  </div>;
}
