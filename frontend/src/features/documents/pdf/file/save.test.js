import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { readPdf } from './load.js';
import { savePdf, shownSize } from './save.js';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function pdf(sizes, withField = false) {
  const doc = await PDFDocument.create();
  sizes.forEach(size => doc.addPage(size).drawText('Bonjour', { x: 20, y: 20 }));
  if (withField) doc.getForm().createTextField('nom').addToPage(doc.getPage(0), { x: 50, y: 50, width: 200, height: 20 });
  return doc.save();
}

test('pages keep their order, turned pages swap width and height, blank pages are added', async () => {
  const source = await readPdf(await pdf([[600, 800], [800, 600]]), 'a.pdf');
  const pages = [
    { key: 'b', source: source.id, index: 1, ...source.pages[1], turn: 0 },
    { key: 'a', source: source.id, index: 0, ...source.pages[0], turn: 90 },
    { key: 'c', source: null, index: 0, width: 595, height: 842, rotate: 0, turn: 0 },
  ];
  const out = await PDFDocument.load(await savePdf({ sources: [source], pages, items: [] }));
  const empty = await readPdf(await PDFDocument.create().then(doc => { doc.addPage([300, 300]); return doc.save(); }), 'vide.pdf');
  const blank = await PDFDocument.load(await savePdf({ sources: [empty], pages: [{ key: 'v', source: empty.id, index: 0, ...empty.pages[0], turn: 0 }], items: [] }));
  assert.equal(blank.getPageCount(), 1);
  assert.deepEqual(out.getPages().map(page => [Math.round(page.getWidth()), Math.round(page.getHeight())]), [[800, 600], [800, 600], [595, 842]]);
});

test('text, a signature image, a tick and a white cover are drawn; odd characters do not break the file', async () => {
  const source = await readPdf(await pdf([[595, 842]]), 'a.pdf');
  const page = { key: 'p', source: source.id, index: 0, ...source.pages[0], turn: 0 };
  const items = [
    { page: 'p', type: 'text', x: 40, y: 40, size: 12, text: 'Fait à Marseille, le 23 décembre\nSigné 🙂 Ж' },
    { page: 'p', type: 'signature', x: 300, y: 600, w: 160, h: 60, src: PIXEL },
    { page: 'p', type: 'check', x: 50, y: 200, w: 14, h: 14 },
    { page: 'p', type: 'cover', x: 50, y: 300, w: 100, h: 20 },
  ];
  const out = await PDFDocument.load(await savePdf({ sources: [source], pages: [page], items }));
  assert.equal(out.getPageCount(), 1);
});

test('a filled form field is written then flattened', async () => {
  const source = await readPdf(await pdf([[595, 842]], true), 'form.pdf');
  assert.deepEqual(source.fields, [{ name: 'nom', type: 'text', value: '' }]);
  const page = { key: 'p', source: source.id, index: 0, ...source.pages[0], turn: 0 };
  const out = await PDFDocument.load(await savePdf({ sources: [source], pages: [page], items: [], values: { [source.id]: { nom: 'Véronique' } } }));
  assert.equal(out.getForm().getFields().length, 0);
});

test('shown size follows the total rotation', () => {
  assert.deepEqual(shownSize({ width: 100, height: 200, rotate: 90, turn: 0 }), { width: 200, height: 100 });
  assert.deepEqual(shownSize({ width: 100, height: 200, rotate: 90, turn: 90 }), { width: 100, height: 200 });
});
