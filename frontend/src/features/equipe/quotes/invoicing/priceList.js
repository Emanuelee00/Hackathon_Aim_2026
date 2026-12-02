import { spaceById } from '../../../../shared/data/spaces.js';

// Les tarifs à cliquer. Au départ : ceux des espaces (shared/data/spaces.js), les mêmes que sur le site. L'équipe peut les changer, en ajouter
// ou en retirer depuis la page (« Modifier les tarifs ») : la liste est alors enregistrée sur le serveur (/api/modeles/tarifs).
const DURATIONS = { '2h': '2 heures', half: 'Demi-journée', day: 'Journée', weekly: 'Séance hebdomadaire' };
const OFFERED = [
  { id: 'chapelle', name: 'La Chapelle' },
  { id: 'salon-collectif', name: 'Salon collectif / Séminaire' },
  { id: 'reunion', name: 'Le Bureau' },
];

export const defaultGroups = [
  ...OFFERED.map(({ id, name }) => {
    const space = spaceById[id];
    const items = Object.entries(space.prices || {}).map(([key, price]) => ({ id: `${id}-${key}`, name: DURATIONS[key] || key, price }));
    if (space.soundFee) items.push({ id: `${id}-son`, name: 'Sonorisation (micro + enceinte)', price: space.soundFee });
    return { id, name, items };
  }),
  { id: 'atelier', name: 'L’Atelier', items: [{ id: 'atelier-echange', name: 'Échange de services', price: 0 }] },
  // Rates practised in the team's « Facturation » workbook (sheet « listes »), changeable in « Modifier les tarifs ».
  { id: 'locations', name: 'Locations (tarifs pratiqués)', items: [
    { id: 'loc-salle-jour', name: 'Location de salle (journée)', price: 150 },
    { id: 'loc-salle-demi', name: 'Location de salle (demi-journée)', price: 75 },
    { id: 'loc-salle-atelier', name: 'Location de salle (séance d’atelier)', price: 25 },
    { id: 'loc-chapelle-seance', name: 'Location de la chapelle (séance hebdomadaire)', price: 35 },
  ] },
  { id: 'repas', name: 'Repas et buvette', items: [
    { id: 'repas-petit-dej', name: 'Petit déjeuner (par personne)', price: 5 },
    { id: 'repas-dejeuner', name: 'Déjeuner (par personne)', price: 15 },
    { id: 'repas-complet', name: 'Repas : entrée, plat, dessert, café (par personne)', price: 45 },
    { id: 'buvette-biere', name: 'Bière', price: 3 },
    { id: 'buvette-mate', name: 'Mate', price: 3.5 },
    { id: 'buvette-vin', name: 'Vin', price: 3 },
    { id: 'buvette-20', name: 'Tenue d’une buvette pour 20 personnes', price: 200 },
    { id: 'buvette-50', name: 'Tenue d’une buvette pour 50 personnes', price: 400 },
    { id: 'buvette-100', name: 'Tenue d’une buvette pour 100 personnes', price: 800 },
  ] },
  { id: 'services', name: 'Animation et services', items: [
    { id: 'atelier-intelligence', name: 'Animation d’atelier en intelligence collective (heure)', price: 150 },
    { id: 'atelier-pedagogique', name: 'Animation d’atelier d’apports pédagogiques (heure)', price: 150 },
    { id: 'logistique', name: 'Logistique, accueil et mise en place', price: 600 },
    { id: 'chantier', name: 'Accueil chantier participatif', price: 680 },
    { id: 'regisseur', name: 'Prestation régisseur son', price: 50 },
  ] },
  { id: 'autres', name: 'Autres', items: [] },
];

// The team's saved list, with the groups added since it was saved.
export const withNewGroups = saved => [...saved, ...defaultGroups.filter(group => !saved.some(item => item.id === group.id))];

// Le texte de la ligne ajoutée au devis : « La Chapelle — Demi-journée » (pour un groupe qui n'est pas un espace, seulement le nom du tarif).
export const designationOf = (group, item) => (spaceById[group.id] ? `${group.name} — ${item.name}` : item.name);

export const newSlug = prefix => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
