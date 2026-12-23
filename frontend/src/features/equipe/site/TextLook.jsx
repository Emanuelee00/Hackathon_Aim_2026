import { useEffect, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { COLORS, FONTS, MAX_SIZE, MIN_SIZE, SIZES } from '../../public/landing/textStyle.js';

// « Aa » : l'aspect d'un texte de la page d'accueil, comme dans Word : police, taille en points, gras, italique, couleur.
// `chosen` est ce que l'équipe a réglé ; `shown` ce que la page affiche aujourd'hui (mesuré dans l'aperçu), pour partir de là.
export default function TextLook({ chosen = {}, shown = {}, shared, onChange }) {
  const look = { ...shown, ...chosen };
  const set = (key, value) => onChange({ ...chosen, [key]: value });
  const [size, setSize] = useState(look.size ?? '');
  useEffect(() => setSize(look.size ?? ''), [look.size]);
  const applySize = value => {
    const number = Math.round(Number(String(value).replace(',', '.')) * 2) / 2;
    if (Number.isFinite(number) && number >= MIN_SIZE && number <= MAX_SIZE) set('size', number); else setSize(look.size ?? '');
  };
  const step = direction => {
    const current = Number(look.size) || 12;
    const next = direction > 0 ? SIZES.find(value => value > current) ?? Math.min(MAX_SIZE, current + 8) : [...SIZES].reverse().find(value => value < current) ?? Math.max(MIN_SIZE, current - 1);
    set('size', next);
  };
  const changed = Object.keys(chosen).length > 0;
  return <div className="text-look" role="group" aria-label="Aspect du texte">
    <label className="text-look-font"><span>Police</span>
      <select value={look.font || 'raleway'} onChange={event => set('font', event.target.value)}>
        {Object.entries(FONTS).map(([id, font]) => <option key={id} value={id} style={{ fontFamily: font.css }}>{font.label}</option>)}
      </select>
    </label>
    <div className="text-look-size"><span id="text-look-size">Taille</span>
      <div className="text-look-stepper">
        <button type="button" aria-label="Plus petit" onClick={() => step(-1)}>−</button>
        <input aria-labelledby="text-look-size" inputMode="decimal" list="text-look-sizes" value={size} onChange={event => setSize(event.target.value)} onBlur={event => applySize(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applySize(event.currentTarget.value); } }} />
        <button type="button" aria-label="Plus grand" onClick={() => step(1)}>+</button>
      </div>
      <datalist id="text-look-sizes">{SIZES.map(value => <option key={value} value={value} />)}</datalist>
    </div>
    <div className="text-look-toggles">
      <button type="button" className="is-bold" aria-pressed={!!look.bold} title="Gras" onClick={() => set('bold', !look.bold)}>G</button>
      <button type="button" className="is-italic" aria-pressed={!!look.italic} title="Italique" onClick={() => set('italic', !look.italic)}>I</button>
    </div>
    <div className="text-look-colors" role="group" aria-label="Couleur">
      {COLORS.map(color => <button key={color.value} type="button" title={color.label} aria-label={color.label} aria-pressed={(look.color || '').toLowerCase() === color.value} style={{ '--swatch': color.value }} onClick={() => set('color', color.value)} />)}
      <label className="text-look-picker" title="Autre couleur"><input type="color" value={look.color || '#000000'} onChange={event => set('color', event.target.value)} /><span aria-hidden="true">+</span><span className="sr-only">Autre couleur</span></label>
    </div>
    {changed && <button type="button" className="text-link text-look-reset" onClick={() => onChange(null)}><Icon name="close" size={13} />Style d’origine</button>}
    {shared && <p className="text-look-note">Ce réglage vaut pour {shared}.</p>}
  </div>;
}
