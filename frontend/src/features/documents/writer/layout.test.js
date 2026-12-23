import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { blocks, wrap, writePdf } from './layout.js';

test('blocks: headings, bullets, paragraphs joined, one space for several empty lines', () => {
  assert.deepEqual(blocks('# Objet\nPremière ligne\nsuite\n\n\n- un\n- deux'), [
    { kind: 'heading', text: 'Objet' },
    { kind: 'paragraph', text: 'Première ligne suite' },
    { kind: 'space' },
    { kind: 'bullet', text: 'un' },
    { kind: 'bullet', text: 'deux' },
  ]);
});

test('wrap keeps every line within the width, even a word longer than a line', async () => {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  const lines = wrap(`Une phrase assez longue pour passer à la ligne ${'x'.repeat(120)}`, font, 11, 200);
  assert.ok(lines.length > 2);
  assert.ok(lines.every(line => font.widthOfTextAtSize(line, 11) <= 200));
});

test('a long text goes on several pages; odd characters do not break the PDF', async () => {
  const text = Array.from({ length: 120 }, (_, index) => `- Point numéro ${index} 🙂`).join('\n');
  const doc = await PDFDocument.load(await writePdf({ title: 'Compte rendu', place: 'Marseille, le 23 décembre 2026', text, header: true }));
  assert.ok(doc.getPageCount() >= 2);
});
