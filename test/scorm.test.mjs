import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js';
import { maximum, scormSchreiben } from '../lib/scorm.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');

test('maximum: DragText zählt Lücken in textField', () => {
  const k = { params: { library: 'H5P.DragText 1.10', params: { textField: 'Ein *Wort:Tipp* und *zwei* und *drei:T*.' } } };
  assert.equal(maximum(k), 3);
});

test('maximum: Blanks zählt Lücken über alle questions', () => {
  const k = { chapters: [{ library: 'H5P.Blanks 1.14', params: { questions: ['<p>*a* und *b/c*</p>', '<p>*d:tipp*</p>', 'ohne'] } }] };
  assert.equal(maximum(k), 3);
});

test('maximum: MultiChoice, TrueFalse, Summary; unbekannter Typ wirft', () => {
  const k = [
    { library: 'H5P.MultiChoice 1.16', params: { answers: [{ correct: true }, { correct: false }], behaviour: { type: 'single' } } },
    { library: 'H5P.MultiChoice 1.16', params: { answers: [{ correct: true }, { correct: true }], behaviour: { type: 'multi' } } },
    { library: 'H5P.TrueFalse 1.8', params: {} },
    { library: 'H5P.Summary 1.10', params: { summaries: [{}, {}] } },
  ];
  assert.equal(maximum(k), 1 + 2 + 1 + 2);
  assert.throws(() => maximum({ library: 'H5P.Essay 1.5', params: {} }), /Essay/);
});

async function eintraege(pfad) {
  const r = new ZipReader(new Uint8ArrayReader(readFileSync(pfad)));
  const karte = new Map();
  for (const e of await r.getEntries()) {
    if (e.directory) continue;
    karte.set(e.filename, Buffer.from(await e.getData(new Uint8ArrayWriter())));
  }
  await r.close();
  return karte;
}

test('scormSchreiben: Lizenztexte im Paket, Bestehen 60, nichts überschreiben', async () => {
  const { buildPackage } = await import('@missing-elements/h5p-author'), tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-test-'));
  try {
    const h5p = join(tmp, 'buch.h5p'), ziel = join(tmp, 'buch.scorm.zip'); await buildPackage(JSON.parse(readFileSync(join(WURZEL, 'test', 'fixtures', 'buch.json'), 'utf8')), h5p);
    const r = await scormSchreiben({ h5p, ziel, titel: 'Buch', bestehen: 60 }); assert.equal(r.passMark, 60); assert.ok(r.maximum > 0);
    const n = await eintraege(ziel); for (const d of ['imsmanifest.xml', 'index.html', 'zwischenstand.js', 'NOTICE.txt', 'frame-assets/LICENSE.txt', 'frame-assets/NOTICE.txt']) assert.ok(n.get(d)?.length, d);
    assert.match(n.get('frame-assets/LICENSE.txt').toString(), /GNU GENERAL PUBLIC LICENSE/); await assert.rejects(scormSchreiben({ h5p, ziel, bestehen: 60 }), /besteht schon/);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('scormSchreiben: Buch mit Essay baut ohne Zwischenstand, mit Hinweis', async () => {
  const { buildPackage } = await import('@missing-elements/h5p-author');
  const tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-test-'));
  try {
    const quelle = {
      type: 'H5P.InteractiveBook', title: 'Buch mit Essay', language: 'de',
      license: 'CC BY-SA', licenseVersion: '4.0', authors: [{ name: 'Test', role: 'Author' }],
      params: {
        chapters: [{
          library: 'H5P.Column', metadata: { title: 'Kapitel' },
          params: { content: [{ content: {
            library: 'H5P.Essay', metadata: { title: 'Kurzantwort' },
            params: {
              taskDescription: 'Erklären Sie in zwei Sätzen, wozu die Buch dient.',
              keywords: [{ keyword: 'Steuerhinterziehung', options: { points: 1 } }],
            },
          } }] },
        }],
      },
    };
    const h5p = join(tmp, 'buch.h5p');
    await buildPackage(quelle, h5p, { base: tmp, within: [tmp] });
    const ziel = join(tmp, 'buch.scorm.zip');
    const r = await scormSchreiben({ h5p, ziel, titel: 'Buch mit Essay', bestehen: 60 });
    assert.ok(existsSync(ziel));
    assert.equal(r.zwischenstand, false);
    assert.equal(r.maximum, null);
    assert.match(r.hinweis, /H5P\.Essay/);
    const n = await eintraege(ziel);
    assert.ok(!n.has('zwischenstand.js'));
    assert.match(n.get('index.html').toString('utf8'), /<h5p-player reporting/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
