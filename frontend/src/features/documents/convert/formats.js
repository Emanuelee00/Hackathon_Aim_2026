import { imageTo, imagesToPdf, mergePdfs, pdfToImages, pdfToText, splitPdf } from './browser.js';

// Ce qu'un fichier peut devenir, selon son type. `here` : fait dans le navigateur (le fichier reste sur l'ordinateur) ; sinon le
// serveur s'en charge (`server` : le nom de la conversion côté serveur, `ext` : l'extension du résultat). `all` : une conversion
// qui prend tous les fichiers choisis ensemble ; les autres traitent chaque fichier à part.

export function kindOf(file) {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (file.type.startsWith('image/') && /\.(jpe?g|png|webp|gif|bmp)$/.test(name)) return 'image';
  if (/\.(docx?|odt|rtf|txt)$/.test(name)) return 'text';
  if (/\.(xlsx?|ods|csv)$/.test(name)) return 'sheet';
  if (/\.(pptx?|odp)$/.test(name)) return 'slides';
  return null;
}

export const KIND_LABELS = { pdf: 'PDF', image: 'image', text: 'document texte', sheet: 'tableur', slides: 'présentation' };

const office = (ext, label) => ({ id: ext, label, server: ext, ext });

export const CONVERSIONS = {
  pdf: [
    { id: 'docx', label: 'Word (.docx)', server: 'docx', ext: 'docx', hint: 'Texte, gras, tailles, couleurs et tableaux repris. La mise en page est proche, pas identique.' },
    { id: 'xlsx', label: 'Excel (.xlsx)', server: 'xlsx', ext: 'xlsx', hint: 'Les tableaux du PDF, une feuille par page ; les nombres restent des nombres.' },
    { id: 'png', label: 'Images PNG', here: file => pdfToImages(file, 'png'), hint: 'Une image par page.' },
    { id: 'jpg', label: 'Images JPEG', here: file => pdfToImages(file, 'jpg'), hint: 'Une image par page, plus légère que PNG.' },
    { id: 'txt', label: 'Texte brut (.txt)', here: pdfToText, hint: 'Seulement le texte, ligne par ligne.' },
    { id: 'merge', label: 'Réunir en un seul PDF', here: mergePdfs, all: true, hint: 'Les PDF choisis, à la suite, dans l’ordre de la liste.' },
    { id: 'split', label: 'Un PDF par page', here: splitPdf, hint: 'Chaque page devient un fichier.' },
    { id: 'leger', label: 'PDF plus léger', server: 'leger', ext: 'pdf', suffix: ' (léger)', hint: 'Photos réduites, pour l’envoyer par e-mail.' },
    { id: 'protege', label: 'Protéger par mot de passe', server: 'protege', ext: 'pdf', suffix: ' (protégé)', password: true, hint: 'Il faudra le mot de passe pour l’ouvrir.' },
    { id: 'ouvert', label: 'Retirer le mot de passe', server: 'ouvert', ext: 'pdf', suffix: ' (sans mot de passe)', password: true, hint: 'Avec le mot de passe actuel.' },
  ],
  image: [
    { id: 'pdf', label: 'PDF', here: imagesToPdf, all: true, hint: 'Toutes les photos dans un seul PDF, une par page A4.' },
    { id: 'jpg', label: 'JPEG', here: file => imageTo(file, 'jpg'), hint: 'Le format des photos, léger.' },
    { id: 'png', label: 'PNG', here: file => imageTo(file, 'png'), hint: 'Sans perte, garde la transparence.' },
    { id: 'webp', label: 'WebP', here: file => imageTo(file, 'webp'), hint: 'Très léger, pour le web.' },
  ],
  text: [office('pdf', 'PDF'), office('docx', 'Word (.docx)'), office('odt', 'LibreOffice (.odt)'), office('rtf', 'RTF'), office('txt', 'Texte brut (.txt)')],
  sheet: [office('pdf', 'PDF'), office('xlsx', 'Excel (.xlsx)'), office('ods', 'LibreOffice (.ods)'), office('csv', 'CSV')],
  slides: [office('pdf', 'PDF'), office('pptx', 'PowerPoint (.pptx)'), office('odp', 'LibreOffice (.odp)')],
};
