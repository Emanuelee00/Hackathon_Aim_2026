import Icon from '../../../../shared/components/Icon.jsx';
import { PageCanvas } from './PageView.jsx';

// La colonne des pages en petit : cliquer amène à la page ; monter, descendre, tourner d'un quart de tour, retirer.
export default function PageList({ pages, viewer, onChange, onBlank }) {
  const go = key => document.getElementById(`page-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return <ol className="pdf-thumbs" aria-label="Les pages">
    {pages.map((page, index) => <li key={page.key}>
      <button type="button" className="pdf-thumb" onClick={() => go(page.key)} aria-label={`Aller à la page ${index + 1}`}>
        <PageCanvas page={page} viewer={page.source && viewer(page.source)} width={92} />
        <span>{index + 1}</span>
      </button>
      <div className="pdf-thumb-actions">
        <button type="button" className="icon-button" aria-label={`Monter la page ${index + 1}`} title="Monter" disabled={index === 0} onClick={() => onChange(page.key, -1)}><Icon name="up" size={14} /></button>
        <button type="button" className="icon-button" aria-label={`Descendre la page ${index + 1}`} title="Descendre" disabled={index === pages.length - 1} onClick={() => onChange(page.key, 1)}><Icon name="down" size={14} /></button>
        <button type="button" className="icon-button" aria-label={`Tourner la page ${index + 1}`} title="Tourner d’un quart de tour" onClick={() => onChange(page.key, 'turn')}><Icon name="rotate" size={14} /></button>
        <button type="button" className="icon-button rental-delete" aria-label={`Retirer la page ${index + 1}`} title="Retirer cette page" onClick={() => onChange(page.key, 'remove')}><Icon name="trash" size={14} /></button>
      </div>
    </li>)}
    <li><button type="button" className="text-link pdf-add-blank" onClick={onBlank}><Icon name="plus" size={14} />Page blanche</button></li>
  </ol>;
}
