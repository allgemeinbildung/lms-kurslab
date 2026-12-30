import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bauen } from '../lib/bauen.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');

test('bauen: Quelle mit Fehlern wird abgelehnt, nichts geschrieben', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-abgelehnt-'));
  try {
    const ziel = join(tmp, 'x');
    const r = await bauen({ type: 'H5P.InteractiveBook', title: 'T', language: 'de', params: { chapters: [] } }, { ziel });
    assert.equal(r.status, 'abgelehnt');
    assert.ok(r.fehler.some(b => b.regel === 'metadaten'));
    assert.equal(existsSync(ziel), false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('Ende-zu-Ende: buch.json → h5p, verify, SCORM, Standalone', { timeout: 300000 }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-e2e-'));
  try {
    const r = await bauen(join(WURZEL, 'test', 'fixtures', 'buch.json'), { ziel: join(tmp, 'buch') });
    assert.equal(r.status, 'ok', JSON.stringify(r.verify ?? r.fehler));
    assert.equal(r.verify.status, 'pass');
    assert.ok(r.maximum > 0);
    for (const p of [r.h5p, r.scorm, join(r.standalone, 'index.html'), join(r.standalone, 'buch.h5p'), join(r.ziel, 'buch.verify', 'report.json')]) {
      assert.ok(existsSync(p), `fehlt: ${p}`);
    }
    // zweiter Lauf auf dasselbe Ziel: neuer Ordner, nichts überschrieben
    const zwei = await bauen(join(WURZEL, 'test', 'fixtures', 'buch.json'), { ziel: join(tmp, 'buch'), standalone: false });
    assert.equal(zwei.status, 'ok');
    assert.equal(zwei.ziel, join(tmp, 'buch') + '-2');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('bauen: h5p-author lehnt die Quelle ab (Bild fehlt) → Befund statt Absturz, kein leerer Ordner', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-medien-'));
  try {
    const ziel = join(tmp, 'bild');
    const quelle = {
      type: 'H5P.Image', title: 'Bild fehlt', language: 'de', license: 'CC BY-SA', licenseVersion: '4.0',
      authors: [{ name: 'Test', role: 'Author' }],
      params: { file: { path: 'gibt-es-nicht.png', copyright: { license: 'U' } }, alt: 'Ein Bild' },
    };
    const r = await bauen(quelle, { ziel, scorm: false, standalone: false });
    assert.equal(r.status, 'quelle-ungueltig');
    assert.ok(r.fehler.some(b => b.regel === 'h5p-author' && /gibt-es-nicht\.png/.test(b.text)));
    assert.equal(existsSync(ziel), false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
