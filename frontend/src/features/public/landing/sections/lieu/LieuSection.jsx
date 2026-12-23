import { edit } from '../../textStyle.js';
import PlaceMap from './PlaceMap.jsx';

export default function LieuSection({ place }) {
  const e = (key, list) => edit('place', place.styles, key, list);
  return <section id="le-lieu" className="landing-section landing-wrap place place-bg">
    <PlaceMap />
    <div>
      <p className="eyebrow" {...e('eyebrow')}>{place.eyebrow}</p>
      <h2 {...e('title')}>{place.title}</h2>
      <p {...e('text')}>{place.text}</p>
      {place.facts?.length > 0 && <ul className="place-facts">{place.facts.map((fact, index) => <li key={`${fact.value}-${fact.label}`}><strong {...e('value', { key: 'facts', index })}>{fact.value}</strong><span {...e('label', { key: 'facts', index })}>{fact.label}</span></li>)}</ul>}
      {place.pressLabel && <a className="place-press place-press-text" href="/on-parle-de-nous" {...e('pressLabel')}>{place.pressLabel}</a>}
    </div>
  </section>;
}
