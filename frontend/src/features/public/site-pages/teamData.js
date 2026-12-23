// L'équipe de Chez Marthe, dans l'ordre d'arrivée dans l'équipe (sans noms de famille), et les associations du lieu.
// Utilisé par « Notre équipe » (/equipe) et par la page d'accueil.
export const members = [
  { name: 'Véronique', role: 'Fondatrice et Coordinatrice générale', photo: '/foto/equipe/veronique.jpg', text: 'Quand les femmes ont un toit sur la tête et du lien social, elles peuvent faire rayonner leur lumière dans le monde. Le soin est politique !' },
  { name: 'Barbara', role: 'Pilotage financier', photo: '/foto/equipe/barbara.jpg', text: 'Tout devient possible quand les énergies d’un collectif se mettent au service d’un projet qui fait sens : l’accueil inconditionnel.' },
  { name: 'Caroline', role: 'Recherche de fonds et communication', photo: '/foto/equipe/caroline.jpg', text: 'Rien ne nous arrête quand nous décidons d’avancer unies. Chez Marthe, je suis heureuse de transformer mon énergie en tremplins.' },
  { name: 'Isadora', role: 'Partenariat stratégique et financier', photo: '/foto/equipe/isadora.jpg', text: 'Chez Marthe, bien plus qu’un toit : un lieu pour reprendre souffle, retrouver sa force et se reconstruire grâce à la sororité. Chaque quartier mérite son Chez Marthe.' },
  { name: 'Joria', role: 'Coordination opérationnelle', photo: '/foto/equipe/joria.jpg', text: 'Vivre n’est pas un privilège : c’est un droit, et il commence par un toit, par un lieu où l’on habite, travaille, crée et se soigne ensemble. Chez Marthe, ce droit à une adresse.' },
  { name: 'Flora', role: 'Référente programmation', photo: '/foto/equipe/flora.jpg', text: 'Ici, la fête et la culture ne sont pas réservées à celles qui en ont les clés : elle s’invente, elle se transmet, elle se partage.' },
  { name: 'Sarah', role: 'Animation de la communauté', photo: '/foto/equipe/sarah.jpg', text: 'Créer des rencontres et faire rayonner l’esprit de Chez Marthe, en ligne comme dans la vraie vie : pour que chacune se sente accueillie et que d’autres Chez Marthe voient le jour, de ville en ville.' },
];

// L'ancre de la carte d'une personne sur « Notre équipe » (/equipe#veronique) : les visages de l'accueil y mènent.
export const memberAnchor = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'membre';

// Les associations qui font vivre le lieu avec Chez Marthe. À compléter avec l'équipe (qui, quelles photos, quels liens).
export const hostedAssociations = [
  { name: 'Sista4good', role: 'Coworking', logo: '/foto/partenaires/sista4good.webp', url: 'https://www.sista4good.com/' },
  { name: 'Les Petites Cantines Marseille', role: 'Cantine solidaire', logo: '/foto/partenaires/petites-cantines.webp', url: 'https://marseille.lespetitescantines.org/' },
];
