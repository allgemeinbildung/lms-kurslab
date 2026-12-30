import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ZipReader, ZipWriter, Uint8ArrayReader, Uint8ArrayWriter, TextReader, TextWriter } from '@zip.js/zip.js';
import { verlinken } from '../lib/verlinken.mjs';

test('verlinken: Audio mit Webadresse verlässt das Paket, lokale Dateien bleiben', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-link-'));
  try {
    const datei = join(tmp, 'x.h5p'), url = 'https://example.org/a.mp3';
    const teil = (a, b) => ({ content: [{ params: { files: [{ path: a }] } }, { params: { files: [{ path: b }] } }] });
    const z = new ZipWriter(new Uint8ArrayWriter());
    await z.add('h5p.json', new TextReader('{}'));
    await z.add('content/content.json', new TextReader(JSON.stringify(teil('audios/a.mp3', 'audios/b.mp3'))));
    await z.add('content/audios/a.mp3', new TextReader('a'));
    await z.add('content/audios/b.mp3', new TextReader('b'));
    writeFileSync(datei, await z.close());
    assert.equal(await verlinken(datei, { params: teil(url, 'b.mp3') }), 1);
    const e = await new ZipReader(new Uint8ArrayReader(readFileSync(datei))).getEntries();
    assert.deepEqual(e.map(x => x.filename).sort(), ['content/audios/b.mp3', 'content/content.json', 'h5p.json']);
    const c = JSON.parse(await e.find(x => x.filename === 'content/content.json').getData(new TextWriter()));
    assert.deepEqual(c, teil(url, 'audios/b.mp3'));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
