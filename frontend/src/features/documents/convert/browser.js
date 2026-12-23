import { PDFDocument } from 'pdf-lib';
import { shrinkPhoto } from '../../../shared/lib/images.js';
import { imageToPdf } from '../pdf/file/load.js';
import { openPdf } from '../pdf/file/render.js';
import { textLines } from '../pdf/file/text.js';
import { imageSize } from '../pdf/usePdfDocument.js';

// Les conversions faites dans le navigateur : le fichier ne quitte pas l'ordinateur. Chacune renvoie une liste de fichiers
// { name, bytes } (un seul, ou plusieurs que l'appelant met dans un ZIP).

const bytesOf = async file => new Uint8Array(await file.arrayBuffer());
export const baseName = name => name.replace(/\.[^.]+$/, '');

function canvasBytes(canvas, type, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? blob.arrayBuffer().then(buffer => resolve(new Uint8Array(buffer))) : reject(new Error('L’image n’a pas pu être créée.'))), type, quality));
}

// Chaque page en image, à 150 points par pouce (lisible et imprimable sans être énorme).
export async function pdfToImages(file, format) {
  const doc = await openPdf(await bytesOf(file));
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const out = [];
  for (let number = 1; number <= doc.numPages; number += 1) {
    const page = await doc.getPage(number);
    const viewport = page.getViewport({ scale: 150 / 72 });
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, viewport }).promise;
    out.push({ name: `${baseName(file.name)} - page ${number}.${format}`, bytes: await canvasBytes(canvas, type, 0.9) });
  }
  return out;
}

export async function pdfToText(file) {
  const doc = await openPdf(await bytesOf(file));
  const pages = [];
  for (let index = 0; index < doc.numPages; index += 1) pages.push((await textLines(doc, index, 0)).map(line => line.text).join('\n'));
  if (!pages.join('').trim()) throw new Error(`« ${file.name} » n’a pas de texte à lire : c’est sans doute un document scanné (des images).`);
  return [{ name: `${baseName(file.name)}.txt`, bytes: new TextEncoder().encode(`${pages.join('\n\n')}\n`) }];
}

async function mergedPdf(parts, name) {
  const out = await PDFDocument.create();
  for (const bytes of parts) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    for (const page of await out.copyPages(doc, doc.getPageIndices())) out.addPage(page);
  }
  return [{ name, bytes: await out.save() }];
}

export async function mergePdfs(files) {
  return mergedPdf(await Promise.all(files.map(bytesOf)), files.length > 1 ? 'PDF réunis.pdf' : files[0].name);
}

export async function splitPdf(file) {
  const doc = await PDFDocument.load(await bytesOf(file), { ignoreEncryption: true });
  const out = [];
  for (const index of doc.getPageIndices()) {
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(doc, [index]);
    single.addPage(page);
    out.push({ name: `${baseName(file.name)} - page ${index + 1}.pdf`, bytes: await single.save() });
  }
  return out;
}

// Les photos, dans l'ordre choisi, chacune sur une page A4 (couchée si la photo l'est), en un seul PDF.
export async function imagesToPdf(files) {
  const pages = [];
  for (const file of files) {
    const jpeg = await shrinkPhoto(file, 2400);
    const { width, height } = await imageSize(jpeg);
    pages.push(await imageToPdf(jpeg, width, height));
  }
  return mergedPdf(pages, files.length > 1 ? 'Photos.pdf' : `${baseName(files[0].name)}.pdf`);
}

export async function imageTo(file, format) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => { const one = new Image(); one.onload = () => resolve(one); one.onerror = () => reject(new Error(`« ${file.name} » n’a pas pu être lue.`)); one.src = url; });
    const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
    const context = canvas.getContext('2d');
    if (format === 'jpg') { context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(image, 0, 0);
    return [{ name: `${baseName(file.name)}.${format}`, bytes: await canvasBytes(canvas, { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[format], 0.9) }];
  } finally {
    URL.revokeObjectURL(url);
  }
}
