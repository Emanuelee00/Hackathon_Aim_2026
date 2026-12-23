import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// « Écrire un document » : le texte tapé devient un PDF A4 mis en page (titre, lieu et date, intertitres, listes, paragraphes).
// Une ligne « # … » est un intertitre, « - … » un point de liste, une ligne vide sépare les paragraphes.

const PAGE = [595.28, 841.89];
const MARGIN = 64;
const INK = rgb(0.1, 0.09, 0.16);
const VIOLET = rgb(0.4, 0.17, 0.5);
// L'en-tête de l'association (le même que sur les factures, backend/features/equipe/quotes/invoicing/models.py).
export const HEADER = ['Association Chez Marthe', '50, rue Saint Savournin · 13001 Marseille', 'contact.chezmarthe@gmail.com'];

// Coupe un texte en lignes qui tiennent dans `width` ; un mot trop long pour une ligne est coupé.
export function wrap(text, font, size, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const tried = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(tried, size) <= width) { line = tried; continue; }
    if (line) lines.push(line);
    line = word;
    while (font.widthOfTextAtSize(line, size) > width) {
      let cut = line.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut -= 1;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Le texte en blocs : intertitre, point de liste, paragraphe (lignes qui se suivent), espace (ligne vide).
export function blocks(text) {
  const out = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const last = out[out.length - 1];
    if (!line) { if (last && last.kind !== 'space') out.push({ kind: 'space' }); }
    else if (line.startsWith('# ')) out.push({ kind: 'heading', text: line.slice(2).trim() });
    else if (/^[-•*] /.test(line)) out.push({ kind: 'bullet', text: line.slice(2).trim() });
    else if (last?.kind === 'paragraph') last.text += ` ${line}`;
    else out.push({ kind: 'paragraph', text: line });
  }
  return out;
}

// Un caractère que la police du PDF ne connaît pas devient « ? » (même règle que pour « Modifier un PDF »).
const printable = (font, text) => [...text].map(char => { try { font.encodeText(char); return char; } catch { return '?'; } }).join('');

export async function writePdf({ title = '', place = '', text = '', header = false, logo = null }) {
  const doc = await PDFDocument.create();
  const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const width = PAGE[0] - 2 * MARGIN;
  let page = doc.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  // Une ligne de texte, sur une nouvelle page s'il n'y a plus la place.
  const line = (content, { size = 11, font = fonts.regular, x = MARGIN, gap = 1.45, color = INK, right = false } = {}) => {
    if (y - size * gap < MARGIN) { page = doc.addPage(PAGE); y = PAGE[1] - MARGIN; }
    y -= size * gap;
    const shown = printable(font, content);
    page.drawText(shown, { x: right ? PAGE[0] - MARGIN - font.widthOfTextAtSize(shown, size) : x, y, size, font, color });
  };
  if (header) {
    if (logo) { const image = await doc.embedPng(logo); const h = 44; page.drawImage(image, { x: MARGIN, y: y - h, width: (h * image.width) / image.height, height: h }); }
    HEADER.forEach((content, index) => line(content, { size: 9, gap: index ? 1.4 : 1.2, font: index ? fonts.regular : fonts.bold, right: true }));
    y -= 30;
  }
  if (place) line(place, { right: true });
  if (title) { y -= 14; wrap(printable(fonts.bold, title), fonts.bold, 18, width).forEach(part => line(part, { size: 18, font: fonts.bold, color: VIOLET, gap: 1.3 })); y -= 10; }
  for (const block of blocks(text)) {
    if (block.kind === 'space') { y -= 8; continue; }
    if (block.kind === 'heading') { y -= 6; wrap(printable(fonts.bold, block.text), fonts.bold, 13, width).forEach(part => line(part, { size: 13, font: fonts.bold, color: VIOLET })); continue; }
    const indent = block.kind === 'bullet' ? 16 : 0;
    wrap(printable(fonts.regular, block.text), fonts.regular, 11, width - indent).forEach((part, index) => {
      line(part, { x: MARGIN + indent });
      if (indent && !index) page.drawText('•', { x: MARGIN + 4, y, size: 11, font: fonts.regular, color: VIOLET });
    });
  }
  return doc.save();
}
