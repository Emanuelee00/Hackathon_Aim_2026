import { spaceUrl } from '../../../shared/lib/spaces.js';
import { measured } from './textStyle.js';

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
    if (event.data.measure) setTimeout(() => window.parent.postMessage({ type: PREVIEW, measured: measure(event.data.measure) }, editor), 120);
    if ('focus' in event.data) show(event.data.focus);
  };
  // Un texte cliqué dans l'aperçu : l'éditeur ouvre son champ (« hero.title1 », « involve.items.2.title »).
  const pick = event => {
    const element = event.target.closest?.('[data-edit]');
    if (!element) return;
    event.preventDefault();
    event.stopPropagation();
    window.parent.postMessage({ type: PREVIEW, pick: element.dataset.edit }, editor);
  };
  // Les liens qui quittent la page ne s'ouvrent pas dans l'aperçu (on reste sur ce que l'on modifie).
  const stay = event => {
    const link = event.target.closest?.('a[href]');
    if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault();
  };
  const look = document.createElement('style');
  look.textContent = `[data-edit] { cursor: pointer; transition: outline-color .15s; outline: 2px dashed transparent; outline-offset: 3px; }
    [data-edit]:hover { outline-color: rgba(31, 94, 232, .85); }
    [data-edit].is-editing { outline: 3px solid #1f5ee8; outline-offset: 3px; }`;
  document.head.append(look);
  window.addEventListener('message', receive);
  document.addEventListener('click', stay, true);
  document.addEventListener('click', pick, true);
  window.parent.postMessage({ type: PREVIEW, ready: true }, editor);
  return () => { window.removeEventListener('message', receive); document.removeEventListener('click', stay, true); document.removeEventListener('click', pick, true); look.remove(); };
}

// Le style que la page donne à chaque texte d'une section (taille en points, couleur, police), pour les réglages de l'éditeur.
// Les textes d'une liste partagent un réglage : le premier élément le donne (« items.title »).
function measure(section) {
  const looks = {};
  for (const element of document.querySelectorAll(`[data-edit^="${section}."]`)) {
    const key = element.dataset.edit.split('.').slice(1).filter(part => !/^\d+$/.test(part)).join('.');
    if (!looks[key]) looks[key] = measured(getComputedStyle(element));
  }
  return looks;
}

// Le texte en cours de modification est entouré en bleu, et amené à l'écran.
function show(key) {
  document.querySelectorAll('.is-editing').forEach(element => element.classList.remove('is-editing'));
  if (!key) return;
  const [section, ...rest] = key.split('.');
  const path = rest.length === 2 ? `${section}.${rest[0]}.0.${rest[1]}` : key;
  const element = document.querySelector(`[data-edit="${key}"]`) || document.querySelector(`[data-edit="${path}"]`);
  if (!element) return;
  element.classList.add('is-editing');
  const box = element.getBoundingClientRect();
  if (box.top < 60 || box.bottom > window.innerHeight - 40) element.scrollIntoView({ block: 'center' });
}
