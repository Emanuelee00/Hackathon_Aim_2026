import { edit } from '../../textStyle.js';
import { memberAnchor } from '../../../site-pages/teamData.js';

// L'équipe de l'association (chaque visage mène à sa carte sur « Notre équipe »), puis, en grand, les associations du lieu.
export default function TeamSection({ team }) {
  const e = (key, list) => edit('team', team.styles, key, list);
  return <section id="equipe-lieu" className="landing-team" aria-labelledby="equipe-lieu-titre">
    {team.kicker && <p className="kicker" {...e('kicker')}>{team.kicker}</p>}
    <h2 id="equipe-lieu-titre" {...e('title')}>{team.title}</h2>
    <p className="lt-intro" {...e('intro')}>{team.intro}</p>
    <ul className="lt-faces">{team.members.map((member, index) => <li key={`${member.name}-${index}`}>
      <a href={`/equipe#${memberAnchor(member.name)}`}>
        <span className="lt-photo"><img src={member.photo} alt="" loading="lazy" /></span>
        <strong {...e('name', { key: 'members', index })}>{member.name}</strong>
        <small {...e('role', { key: 'members', index })}>{member.role}</small>
      </a>
    </li>)}</ul>
    {team.buttonLabel && <a className="btn btn-primary lt-more" href="/equipe" {...e('buttonLabel')}>{team.buttonLabel}</a>}
    {team.associations?.length > 0 && <section className="lt-assos" aria-label={team.assocTitle || team.assocLabel || 'Les associations du lieu'}>
      {/* Ce texte était écrit avant une rangée de logos (« … : ») : il est maintenant le petit titre du bloc, sans les deux-points. */}
      {team.assocLabel && <p className="kicker" {...e('assocLabel')}>{team.assocLabel.replace(/\s*:\s*$/, '')}</p>}
      {team.assocTitle && <h3 id="assos-lieu-titre" {...e('assocTitle')}>{team.assocTitle}</h3>}
      <div className="assos-grid">{team.associations.map((assoc, index) => <a key={`${assoc.name}-${index}`} className="asso-card" href={assoc.url} target="_blank" rel="noopener noreferrer">
        <span className="asso-logo"><img src={assoc.logo} alt="" loading="lazy" /></span>
        <strong {...e('name', { key: 'associations', index })}>{assoc.name}</strong>
        {assoc.role && <small {...e('role', { key: 'associations', index })}>{assoc.role}</small>}
      </a>)}</div>
    </section>}
  </section>;
}
