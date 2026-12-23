import { PDFCheckBox, PDFDocument, PDFDropdown, PDFRadioGroup, PDFTextField, StandardFonts, degrees, rgb } from 'pdf-lib';
import { pdfFontName } from './text.js';

// Écrire le PDF final : les pages dans l'ordre choisi (tournées, venant d'un ou plusieurs fichiers, ou blanches), puis tout ce que
// l'équipe a posé dessus. Les positions sont en points, depuis le coin haut gauche de la page telle qu'on la voit (déjà tournée).

const INK = rgb(0.1, 0.09, 0.16);
// « #rrggbb » → couleur pdf-lib (l'encre par défaut si absente).
const color = (value, fallback = INK) => (/^#[0-9a-f]{6}$/i.test(value || '') ? rgb(...[1, 3, 5].map(at => parseInt(value.slice(at, at + 2), 16) / 255)) : fallback);
// Hauteur d'une ligne et place de la ligne de base, en taille de police : les mêmes que la zone de texte à l'écran (Arial, 1,25).
export const LINE = 1.25;
export const BASELINE = 0.97;

export const shownSize = page => ((page.rotate + page.turn) % 180 ? { width: page.height, height: page.width } : { width: page.width, height: page.height });

// Les champs remplis à l'écran passent dans le PDF, puis le formulaire est figé (il ne bouge plus une fois signé).
function fillForm(doc, values = {}) {
  const form = doc.getForm();
  for (const field of form.getFields()) {
    const value = values[field.getName()];
    if (value === undefined) continue;
    if (field instanceof PDFTextField) field.setText(String(value));
    else if (field instanceof PDFCheckBox) (value ? field.check() : field.uncheck());
    else if ((field instanceof PDFDropdown || field instanceof PDFRadioGroup) && value) field.select(value);
  }
  if (form.getFields().length) form.flatten();
}

// Un caractère que la police du PDF ne connaît pas (émoji, alphabet non latin) devient « ? » au lieu de tout bloquer.
function printable(font, text) {
  return [...text.replace(/\t/g, '    ')].map(char => { try { font.encodeText(char); return char; } catch { return '?'; } }).join('');
}

function drawItem(page, item, fonts, height) {
  // Un cadre « à faire signer » n'est pas dessiné : la signature de la personne y sera posée par le serveur (features/documents).
  if (item.type === 'field') return;
  const top = height - item.y;
  if (item.type === 'text') {
    const font = fonts[pdfFontName(item.font)];
    item.text.split('\n').forEach((line, index) => page.drawText(printable(font, line), { x: item.x, y: top - (BASELINE + LINE * index) * item.size, size: item.size, font, color: color(item.color) }));
  } else if (item.type === 'cover') {
    page.drawRectangle({ x: item.x, y: top - item.h, width: item.w, height: item.h, color: rgb(1, 1, 1) });
  } else if (item.type === 'check') {
    const at = (fx, fy) => ({ x: item.x + fx * item.w, y: top - fy * item.h });
    const thickness = Math.max(1, item.w / 9);
    page.drawLine({ start: at(0.12, 0.55), end: at(0.4, 0.85), thickness, color: INK });
    page.drawLine({ start: at(0.4, 0.85), end: at(0.9, 0.15), thickness, color: INK });
  } else if (item.image) {
    page.drawImage(item.image, { x: item.x, y: top - item.h, width: item.w, height: item.h });
  }
}

// Sous un texte réécrit : la ligne d'origine recouverte de la couleur du fond (voir text.js).
function drawCover(page, { cover }, height) {
  page.drawRectangle({ x: cover.x, y: height - cover.y - cover.h, width: cover.w, height: cover.h, color: color(cover.color, rgb(1, 1, 1)) });
}

// Une page d'origine dessinée tournée de `turn` degrés (sens des aiguilles d'une montre) sur une page à sa nouvelle taille.
function placePage(out, embedded, page) {
  const total = (page.rotate + page.turn) % 360;
  const { width, height } = shownSize(page);
  const target = out.addPage([width, height]);
  const at = { 0: [0, 0], 90: [0, page.width], 180: [page.width, page.height], 270: [page.height, 0] }[total];
  target.drawPage(embedded, { x: at[0], y: at[1], rotate: degrees(-total) });
  return target;
}

export async function savePdf({ sources, pages, items, values = {} }) {
  const out = await PDFDocument.create();
  // Seules les polices servant à un texte sont ajoutées au fichier.
  const fonts = {};
  for (const name of new Set(items.filter(item => item.type === 'text').map(item => pdfFontName(item.font)))) fonts[name] = await out.embedFont(StandardFonts[name]);
  const docs = {};
  for (const source of sources) {
    if (!pages.some(page => page.source === source.id)) continue;
    docs[source.id] = await PDFDocument.load(source.bytes, { ignoreEncryption: true });
    fillForm(docs[source.id], values[source.id]);
  }
  const images = {};
  for (const item of items) if (item.src && !images[item.src]) images[item.src] = await (item.src.startsWith('data:image/png') ? out.embedPng(item.src) : out.embedJpg(item.src));
  for (const page of pages) {
    const original = page.source && docs[page.source].getPage(page.index);
    const { width, height } = shownSize(page);
    // Une page sans contenu (vraiment vide) ne peut pas être recopiée : une page blanche de la même taille la remplace.
    let target;
    if (original?.node.Contents()) {
      const box = original.getCropBox();
      target = placePage(out, await out.embedPage(original, { left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height }), page);
    } else target = out.addPage([width, height]);
    const own = items.filter(one => one.page === page.key);
    // D'abord tous les fonds : une ligne réécrite ne doit pas en cacher une autre déjà réécrite juste au-dessus.
    for (const item of own) if (item.cover) drawCover(target, item, height);
    for (const item of own) drawItem(target, { ...item, image: images[item.src] }, fonts, height);
  }
  return out.save();
}
