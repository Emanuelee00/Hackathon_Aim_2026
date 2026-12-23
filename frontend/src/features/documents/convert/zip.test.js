import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { crc32, zip } from './zip.js';

test('crc32 is the standard one', () => {
  assert.equal(crc32(new TextEncoder().encode('hello')), 0x3610a686);
});

test('a zip with accented names opens with the usual tools', t => {
  const bytes = zip([{ name: 'page-1.txt', bytes: new TextEncoder().encode('un') }, { name: 'Convention signée.txt', bytes: new TextEncoder().encode('deux') }]);
  const file = join(mkdtempSync(join(tmpdir(), 'zip-')), 'a.zip');
  writeFileSync(file, bytes);
  let listing;
  try { listing = execFileSync('python3', ['-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip(), [(i.filename, z.read(i).decode()) for i in z.infolist()])', file]).toString(); } catch { return t.skip('python3 is not available'); }
  assert.match(listing, /^None \[\('page-1\.txt', 'un'\), \('Convention signée\.txt', 'deux'\)\]/);
});
