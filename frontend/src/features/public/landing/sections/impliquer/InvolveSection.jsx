import { edit } from '../../textStyle.js';

export default function InvolveSection({ involve }) {
  const e = (key, list) => edit('involve', involve.styles, key, list);
  return <section id="s-impliquer" className="block" aria-labelledby="impliquer-titre">
    <p className="kicker" {...e('kicker')}>{involve.kicker}</p>
    <h2 id="impliquer-titre" {...e('title')}>{involve.title}</h2>
    {involve.text && <p {...e('text')}>{involve.text}</p>}
    <div className="involve-grid">{involve.items.map((item, index) => <a key={`${item.title}-${index}`} className="home-involve" href={item.url || '#contact'} target={item.url?.startsWith('http') ? '_blank' : undefined} rel={item.url?.startsWith('http') ? 'noreferrer' : undefined} style={{ '--photo': `url("${item.photo}")` }}><strong {...e('title', { key: 'items', index })}>{item.title}</strong><span {...e('text', { key: 'items', index })}>{item.text}</span></a>)}</div>
  </section>;
}
