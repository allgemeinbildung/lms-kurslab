import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { warteschlangeErstellen } from '../lib/gemeinsam.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = randomBytes(24).toString('hex'); // nur zur Laufzeit, nie in Dateien
let tmp, kind, basis;

const mitToken = (extra = {}) => ({ Authorization: `Bearer ${TOKEN}`, ...extra });
const holen = (pfad, init = {}) => fetch(basis + pfad, init);
const postJson = (pfad, daten, kopf = mitToken()) =>
  holen(pfad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...kopf }, body: JSON.stringify(daten) });

// Rohpfad und eigener Host-Kopf: fetch würde ../ zusammenfallen lassen und Host selbst setzen
function roh(pfad, kopf = {}) {
  const u = new URL(basis);
  return new Promise((ok, nein) => {
    const r = request({ host: u.hostname, port: u.port, path: pfad, method: 'GET', headers: kopf }, res => {
      const teile = [];
      res.on('data', d => teile.push(d));
      res.on('end', () => ok({ status: res.statusCode, text: Buffer.concat(teile).toString('utf8') }));
    });
    r.on('error', nein);
    r.end();
  });
}

async function mcp(nachricht, kopf = mitToken()) {
  const res = await holen('/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...kopf },
    body: JSON.stringify(nachricht),
  });
  const text = await res.text();
  if (res.status !== 200) return { status: res.status, text };
  const daten = (res.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text.split('\n').filter(z => z.startsWith('data: ')).map(z => JSON.parse(z.slice(6))).find(m => m.id === nachricht.id)
    : JSON.parse(text);
  return { status: res.status, daten };
}

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-http-'));
  kind = spawn(process.execPath, [join(WURZEL, 'bin', 'lms-kurslab-http.mjs'), '--port', '0', '--ausgabe', tmp], {
    stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, KURSLAB_TOKEN: TOKEN },
  });
  basis = await new Promise((ok, nein) => {
    let puffer = '';
    const uhr = setTimeout(() => nein(new Error(`Dienst startet nicht: ${puffer}`)), 20000);
    kind.stderr.on('data', d => {
      puffer += d;
      const m = /läuft auf (http:\/\/127\.0\.0\.1:\d+)/.exec(puffer);
      if (m) { clearTimeout(uhr); ok(m[1]); }
    });
    kind.on('exit', c => nein(new Error(`Dienst beendet (${c}): ${puffer}`)));
  });
  kind.stderr.removeAllListeners('data');
  kind.stderr.on('data', () => {});
});

after(() => {
  kind?.kill();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

test('ohne Token startet der Dienst nicht', async () => {
  const env = { ...process.env };
  delete env.KURSLAB_TOKEN;
  const p = spawn(process.execPath, [join(WURZEL, 'bin', 'lms-kurslab-http.mjs'), '--port', '0'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let fehler = '';
  p.stderr.on('data', d => { fehler += d; });
  const code = await new Promise(ok => p.on('exit', ok));
  assert.equal(code, 2);
  assert.match(fehler, /KURSLAB_TOKEN/);
});

test('gesund ohne Token; alles andere ohne oder mit falschem Token 401', async () => {
  const g = await holen('/gesund');
  assert.equal(g.status, 200);
  assert.equal((await g.json()).status, 'läuft');
  assert.equal((await holen('/vorgaben')).status, 401);
  assert.equal((await holen('/vorgaben', { headers: { Authorization: 'Bearer falsch-falsch-falsch-falsch' } })).status, 401);
  assert.equal((await postJson('/pruefen', { quelle: {} }, {})).status, 401);
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, {})).status, 401);
  assert.equal((await holen('/ausgabe/x.h5p')).status, 401);
});

test('fremder Host-Kopf und fremde Herkunft werden abgelehnt', async () => {
  assert.equal((await roh('/gesund', { Host: 'boese.example' })).status, 403);
  const o = await holen('/vorgaben', { headers: mitToken({ Origin: 'https://boese.example' }) });
  assert.equal(o.status, 403);
});

test('vorgaben: Liste, Zweck, unbekannter Zweck', async () => {
  const liste = await (await holen('/vorgaben', { headers: mitToken() })).json();
  assert.ok(liste.zwecke.some(z => z.zweck === 'verstaendnis-pruefen'));
  const z = await (await holen('/vorgaben/zusammenfassen', { headers: mitToken() })).json();
  assert.match(z.text, /Allgemein/);
  assert.match(z.text, /Zusammenfassen/);
  assert.equal((await holen('/vorgaben/gibtsnicht', { headers: mitToken() })).status, 404);
});

test('pruefen mit bauprobe: Feld am falschen Ort und fehlende Datei kommen von h5p-author', async () => {
  const quelle = JSON.parse(readFileSync(join(WURZEL, 'test', 'fixtures', 'luecken.json'), 'utf8'));
  const gut = await (await postJson('/pruefen', { quelle, bauprobe: true })).json();
  assert.ok(!gut.fehler.some(f => f.regel === 'h5p-author'), JSON.stringify(gut.fehler));
  quelle.params.chapters[0].params.useSeparator = 'auto';
  quelle.params.chapters[0].params.content.push({ content: { library: 'H5P.Image', params: { file: { path: 'weg.png' }, alt: 'x' } } });
  const ohne = await (await postJson('/pruefen', { quelle })).json();
  assert.ok(!ohne.fehler.some(f => f.regel === 'h5p-author'), 'ohne bauprobe keine h5p-author-Befunde');
  const d = await (await postJson('/pruefen', { quelle, bauprobe: true })).json();
  assert.equal(d.ok, false);
  const pfade = d.fehler.filter(f => f.regel === 'h5p-author').map(f => f.pfad);
  assert.ok(pfade.includes('params.chapters[0].params.useSeparator'), JSON.stringify(pfade));
  assert.ok(pfade.some(p => p.endsWith('file.path')), JSON.stringify(pfade));
});

test('pruefen: fehlerhafte Quelle nennt den Befund; falsche Form 400/415', async () => {
  const quelle = {
    type: 'H5P.QuestionSet', title: 'Test', language: 'de', license: 'CC BY-SA', licenseVersion: '4.0',
    authors: [{ name: 'X', role: 'Author' }], params: { poolSize: 3, intro: 'Grossßartig' },
  };
  const r = await postJson('/pruefen', { quelle });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.ok, false);
  assert.ok(d.fehler.some(f => f.regel === 'poolsize'));
  assert.equal((await postJson('/pruefen', { pfad: 'buch.json' })).status, 400);
  assert.equal((await postJson('/pruefen', { quelle: [1] })).status, 400);
  const ohneArt = await holen('/pruefen', { method: 'POST', headers: mitToken({ 'Content-Type': 'text/plain' }), body: '{}' });
  assert.equal(ohneArt.status, 415);
});

test('Anfragekörper über der Grenze: 413', async () => {
  const gross = 'x'.repeat(3 * 1024 * 1024);
  const r = await postJson('/pruefen', { quelle: { title: gross } });
  assert.equal(r.status, 413);
});

test('Download ausserhalb des Ausgabeordners wird abgelehnt', async () => {
  for (const p of ['/ausgabe/..%2Fpackage.json', '/ausgabe/%2e%2e/package.json', '/ausgabe/../package.json', '/ausgabe/..%5Cpackage.json', '/ausgabe/C%3A%5CWindows%5Cwin.ini']) {
    const r = await roh(p, mitToken());
    assert.ok([400, 403, 404].includes(r.status), `${p} → ${r.status}`);
    assert.doesNotMatch(r.text, /"dependencies"/);
  }
  assert.equal((await roh('/ausgabe/gibtsnicht.h5p', mitToken())).status, 404);
});

test('mcp: initialize und tools/list, ohne «pfad»', async () => {
  const init = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
  assert.equal(init.status, 200);
  assert.equal(init.daten.result.serverInfo.name, 'lms-kurslab');
  const liste = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  const namen = liste.daten.result.tools.map(t => t.name).sort();
  assert.deepEqual(namen, ['kurslab_bauen', 'kurslab_pruefen', 'kurslab_vorgaben']);
  for (const t of liste.daten.result.tools) assert.ok(!('pfad' in (t.inputSchema.properties ?? {})), t.name);
  const ohneQuelle = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'kurslab_pruefen', arguments: { pfad: 'buch.json' } } });
  assert.equal(ohneQuelle.daten.result.isError, true);
});

test('bauen: Buch → .h5p, .scorm.zip und Screenshot herunterladbar', { timeout: 300000 }, async () => {
  const quelle = JSON.parse(readFileSync(join(WURZEL, 'test', 'fixtures', 'buch.json'), 'utf8'));
  const r = await postJson('/bauen', { quelle, bestehen: 60 });
  const d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.equal(d.status, 'ok');
  assert.ok(!JSON.stringify(d).includes(tmp), 'Antwort nennt lokale Pfade');
  for (const feld of ['h5p', 'scorm', 'screenshot']) {
    assert.match(d[feld], /^\/ausgabe\//, feld);
    const datei = await holen(d[feld], { headers: mitToken() });
    assert.equal(datei.status, 200, `${feld}: ${d[feld]}`);
    const bytes = Buffer.from(await datei.arrayBuffer());
    if (feld === 'screenshot') assert.equal(bytes.subarray(0, 4).toString('hex'), '89504e47');
    else assert.equal(bytes.subarray(0, 2).toString(), 'PK', feld);
  }
  assert.equal((await holen(d.h5p)).status, 401);
});

test('bauen: abgelehnte Quelle 422, nichts abgelegt', async () => {
  const r = await postJson('/bauen', { quelle: { type: 'H5P.QuestionSet', title: 'Kaputt', params: { poolSize: 3 } } });
  assert.equal(r.status, 422);
  const d = await r.json();
  assert.equal(d.status, 'abgelehnt');
  assert.ok(d.fehler.length > 0);
  assert.ok(!readdirSync(tmp).some(n => n.startsWith('kaputt')), 'abgelehnte Quelle abgelegt');
});

test('bauen: Optionen zwischenstand und standalone; falscher Typ 400', { timeout: 300000 }, async () => {
  const quelle = JSON.parse(readFileSync(join(WURZEL, 'test', 'fixtures', 'luecken.json'), 'utf8'));
  const falsch = await postJson('/bauen', { quelle, zwischenstand: 'nein' });
  assert.equal(falsch.status, 400);
  const r = await postJson('/bauen', { quelle, zwischenstand: false, standalone: false });
  const d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.equal(d.maximum, null);
  assert.equal(d.standalone, null);
  assert.match(d.scorm, /^\/ausgabe\//);
});

test('mcp: kurslab_bauen über HTTP nennt Verweise statt Pfade', { timeout: 300000 }, async () => {
  const quelle = JSON.parse(readFileSync(join(WURZEL, 'test', 'fixtures', 'einzelfrage.json'), 'utf8'));
  const r = await mcp({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'kurslab_bauen', arguments: { quelle, standalone: false } } });
  const erg = r.daten.result;
  assert.ok(!erg.isError, erg.content[0].text);
  assert.equal(erg.structuredContent.status, 'ok');
  assert.match(erg.structuredContent.scorm, /^\/ausgabe\//);
  assert.match(erg.content[0].text, /SCORM: \/ausgabe\//);
  assert.ok(!JSON.stringify(erg).includes(tmp), 'Antwort nennt lokale Pfade');
  assert.equal((await holen(erg.structuredContent.h5p, { headers: mitToken() })).status, 200);
});

test('Warteschlange: der Reihe nach, voll, Zeitgrenze', async () => {
  const reihe = [];
  const ein = warteschlangeErstellen({ zeitgrenzeMs: 200, maxWartend: 2 });
  const warten = ms => new Promise(ok => setTimeout(ok, ms));
  const a = ein(async () => { reihe.push('a+'); await warten(50); reihe.push('a-'); return 'a'; });
  const b = ein(async () => { reihe.push('b+'); await warten(10); reihe.push('b-'); return 'b'; });
  await assert.rejects(ein(async () => 'c'), e => e.code === 'VOLL');
  assert.deepEqual(await Promise.all([a, b]), ['a', 'b']);
  assert.deepEqual(reihe, ['a+', 'a-', 'b+', 'b-']);
  await assert.rejects(ein(() => warten(400)), e => e.code === 'ZEIT');
});

test('typen: Liste, Doku, unbekannt und ungültig 404; Vorgaben mit Kopf', async () => {
  const liste = await (await holen('/typen', { headers: mitToken() })).json();
  assert.ok(liste.typen.includes('H5P.MultiChoice'));
  const doku = await (await holen('/typen/H5P.MultiChoice', { headers: mitToken() })).json();
  assert.match(doku.text, /## Example/);
  assert.equal((await holen('/typen/H5P.Gibtsnicht', { headers: mitToken() })).status, 404);
  assert.equal((await roh('/typen/..%2F..%2Fpackage', mitToken())).status, 404);
  const z = await (await holen('/vorgaben/allgemein', { headers: mitToken() })).json();
  assert.equal(z.kopf.metadaten.lizenz, 'CC BY-SA');
});
