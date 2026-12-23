import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument, PDFName } from 'pdf-lib';
import { readPdf } from './load.js';
import { savePdf } from './save.js';
import { fontFromName, groupLines, pdfFontName, transform } from './text.js';

const run = (text, x, base, size = 12, font = { family: 'sans', bold: false, italic: false }) => ({ text, x, base, size, w: text.length * size * 0.5, top: base - size * 0.8, bottom: base + size * 0.2, font, mainLength: text.trim().length });

test('pieces on one baseline make one line, with a space where there is a gap; a far piece or another line stays apart', () => {
  const lines = groupLines([run('Convention', 50, 100), run('de', 113, 100), run('Prix : 30 €', 400, 100), run('Article 2', 50, 130)]);
  assert.deepEqual(lines.map(line => line.text), ['Convention de', 'Prix : 30 €', 'Article 2']);
  assert.equal(lines[0].x, 50);
  assert.ok(Math.abs(lines[0].w - (113 + 12 - 50)) < 0.001);
});

test('a line takes the font and size of its longest piece', () => {
  const bold = { family: 'serif', bold: true, italic: false };
  const [line] = groupLines([run('1.', 50, 100, 12), run('Objet de la convention', 64, 100, 14, bold)]);
  assert.equal(line.size, 14);
  assert.deepEqual(line.font, bold);
});

test('font names map to the nearest standard font', () => {
  assert.deepEqual(fontFromName('ABCDEF+TimesNewRomanPS-BoldItalicMT'), { family: 'serif', bold: true, italic: true });
  assert.deepEqual(fontFromName('XYZ+Calibri-Bold'), { family: 'sans', bold: true, italic: false });
  assert.deepEqual(fontFromName('DejaVuSans-Oblique sans-serif'), { family: 'sans', bold: false, italic: true });
  assert.deepEqual(fontFromName('CourierNewPSMT'), { family: 'mono', bold: false, italic: false });
  assert.equal(pdfFontName({ family: 'serif', bold: true, italic: false }), 'TimesRomanBold');
  assert.equal(pdfFontName(undefined), 'Helvetica');
  assert.deepEqual(transform([1, 0, 0, -1, 0, 842], [12, 0, 0, 12, 50, 742]), [12, 0, 0, -12, 50, 100]);
});

test('a rewritten line: its background covers the original, then the text in its font and colour', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]).drawText('Ancien texte', { x: 50, y: 742 });
  const source = await readPdf(await doc.save(), 'a.pdf');
  const items = [{ id: 'i', page: 'p', type: 'text', text: 'Nouveau texte', size: 12, x: 50, y: 88, font: { family: 'serif', bold: true, italic: false }, color: '#c0457a', cover: { x: 49, y: 89, w: 80, h: 15, color: '#ffffff' } }];
  const bytes = await savePdf({ sources: [source], pages: [{ key: 'p', source: source.id, index: 0, ...source.pages[0], turn: 0 }], items });
  const out = await PDFDocument.load(bytes);
  const fonts = out.context.enumerateIndirectObjects().map(([, object]) => object.get?.(PDFName.of('BaseFont'))?.decodeText?.() ?? String(object.get?.(PDFName.of('BaseFont')) ?? '')).filter(Boolean);
  assert.ok(fonts.includes('Times-Bold'), fonts.join()); // Helvetica too: the original page brings its own font
});
