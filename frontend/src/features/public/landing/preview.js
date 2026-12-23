import { spaceUrl } from '../../../shared/lib/spaces.js';

// L'aperçu de « Site » : l'éditeur de l'équipe montre la vraie page d'accueil dans un cadre (/?apercu) et lui envoie le brouillon
// à chaque changement. Rien n'est enregistré : la page affiche seulement ce qu'elle reçoit, et n'accepte que l'espace équipe.
export const PREVIEW = 'marthe-site-apercu';

// Où se trouve chaque section sur la page, pour y amener l'aperçu quand l'équipe change d'onglet.
const SECTION_PLACES = { hero: '.home-hero', place: '#le-lieu', team: '#equipe-lieu', pillars: '.landing-band', events: '#evenements', spaces: '#espaces', partners: '#partenaires', involve: '#s-impliquer', contact: '#contact' };

export const inPreview = () => typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(window.location.search).has('apercu');

// Côté page : reçoit le contenu (et la section à montrer) de l'éditeur ; dit à l'éditeur qu'elle est prête. Renvoie de quoi arrêter.
export function listenPreview(onContent) {
  const editor = new URL(spaceUrl('equipe')).origin;
  const receive = event => {
    if (event.origin !== editor || event.source !== window.parent || event.data?.type !== PREVIEW) return;
    if (event.data.content) onContent(event.data.content);
    if (event.data.section) setTimeout(() => document.querySelector(SECTION_PLACES[event.data.section])?.scrollIntoView({ block: 'start' }), 80);
  };
  // Les liens qui quittent la page ne s'ouvrent pas dans l'aperçu (on reste sur ce que l'on modifie).
  const stay = event => {
    const link = event.target.closest?.('a[href]');
    if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault();
  };
  window.addEventListener('message', receive);
  document.addEventListener('click', stay, true);
  window.parent.postMessage({ type: PREVIEW, ready: true }, editor);
  return () => { window.removeEventListener('message', receive); document.removeEventListener('click', stay, true); };
}
