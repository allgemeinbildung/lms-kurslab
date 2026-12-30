import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bilderZeichnen } from '../lib/bilder.mjs';
import { browserStarten } from '../lib/browser.mjs';
import { bilderSuchen, bildLaden } from '../lib/commons.mjs';
import { eigenesProfil, persoenlichSpeichern, profil, uebersetzen } from '../lib/einheit.mjs';
import { nodeFehler } from '../lib/system.mjs';

let tmp, b, p; const d = n => join(tmp, n);
before(async () => { tmp = mkdtempSync(join(tmpdir(), 'h5p-bilder-')); b = await browserStarten(); p = await b.newPage(); });
after(async () => { await b?.close(); eigenesProfil(null); if (tmp) rmSync(tmp, { recursive: true, force: true }); });

// Probebild: links rot, rechts blau; oben links durchsichtig
const probe = (w, h, typ) => p.evaluate(([w, h, typ]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const z = c.getContext('2d'); z.fillStyle = 'red'; z.fillRect(0, 0, w / 2, h); z.fillStyle = 'blue'; z.fillRect(w / 2, 0, w / 2, h); if (typ === 'image/png') z.clearRect(0, 0, w / 4, h / 4); return c.toDataURL(typ, 0.95).split(',')[1]; }, [w, h, typ]).then(t => Buffer.from(t, 'base64'));
const messen = (datei, punkte) => p.evaluate(async ([t, typ, punkte]) => { const i = new Image(); i.src = `data:${typ};base64,${t}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const z = c.getContext('2d'); z.drawImage(i, 0, 0); return { b: c.width, h: c.height, farben: punkte.map(([x, y]) => { const [r, g, bl] = z.getImageData(x * (c.width - 1), y * (c.height - 1), 1, 1).data; return r > 200 && g > 200 && bl > 200 ? 'weiss' : r > 180 && bl < 90 ? 'rot' : bl > 180 && r < 90 ? 'blau' : `${r},${g},${bl}`; }) }; }, [readFileSync(datei).toString('base64'), datei.endsWith('png') ? 'image/png' : 'image/jpeg', punkte]);
// EXIF-Block mit einer einzigen Angabe: Drehung
const gedreht = (jpg, o) => { const t = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]), e = Buffer.concat([Buffer.from('Exif\0\0'), t]), k = Buffer.from([0xff, 0xe1, 0, e.length + 2]); return Buffer.concat([jpg.subarray(0, 2), k, e, jpg.subarray(2)]); };

test('Ausschnitt, Kopie, Drehung nach EXIF, durchsichtig wird weiss', async () => {
  writeFileSync(d('quer.jpg'), await probe(2400, 800, 'image/jpeg')); writeFileSync(d('dreh.jpg'), gedreht(await probe(400, 200, 'image/jpeg'), 6)); writeFileSync(d('klar.png'), await probe(400, 400, 'image/png'));
  await bilderZeichnen([{ art: 'ausschnitt', von: d('quer.jpg'), nach: d('l.jpg'), mitte: [0, 0.5] }, { art: 'ausschnitt', von: d('quer.jpg'), nach: d('r.jpg'), mitte: [1, 0.5] },
    { art: 'kopie', von: d('quer.jpg'), nach: d('k.jpg') }, { art: 'kopie', von: d('dreh.jpg'), nach: d('dreh2.jpg') }, { art: 'kopie', von: d('klar.png'), nach: d('klar2.jpg') }]);
  assert.deepEqual(await messen(d('l.jpg'), [[0.1, 0.5], [0.9, 0.5]]), { b: 600, h: 600, farben: ['rot', 'rot'] });
  assert.deepEqual((await messen(d('r.jpg'), [[0.1, 0.5]])).farben, ['blau']);
  assert.deepEqual(await messen(d('k.jpg'), [[0.1, 0.5], [0.9, 0.5]]), { b: 1200, h: 400, farben: ['rot', 'blau'] });
  // Drehung 6: Aus links wird oben
  assert.deepEqual(await messen(d('dreh2.jpg'), [[0.5, 0.1], [0.5, 0.9]]), { b: 200, h: 400, farben: ['rot', 'blau'] });
  assert.deepEqual((await messen(d('klar2.jpg'), [[0.1, 0.1], [0.1, 0.9]])).farben, ['weiss', 'rot']);
});

test('Textkarte: Rahmen in der Farbe, auch mit sehr langem Text; Fehler in Klartext', async () => {
  await bilderZeichnen([{ art: 'textkarte', satz: 'Ein Dorf', farbe: '#0000ff', nach: d('t.jpg') }, { art: 'textkarte', satz: 'Kostenbeteiligungsabrechnung '.repeat(40), farbe: '#0000ff', nach: d('t2.jpg') }]);
  assert.deepEqual(await messen(d('t.jpg'), [[0.005, 0.5], [0.5, 0.1]]), { b: 600, h: 600, farben: ['blau', 'weiss'] });
  writeFileSync(d('kaputt.jpg'), 'kein Bild'); await assert.rejects(bilderZeichnen([{ art: 'kopie', von: d('kaputt.jpg'), nach: d('x.jpg') }]), /kaputt\.jpg: Das Bild lässt sich nicht lesen/);
  await assert.rejects(bilderZeichnen([{ art: 'kopie', von: d('quer.jpg'), nach: d('x.gif') }]), /jpg oder png/);
});

test('Commons: nur freie Lizenzen, Nachweis daneben, nichts überschreiben', async () => {
  const seite = (n, l) => ({ index: n, title: `File:B${n}.jpg`, imageinfo: [{ url: 'https://x/b.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:B', width: 10, height: 10, extmetadata: { LicenseShortName: { value: l }, Artist: { value: '<a href="#">Anna &amp; Co</a>' } } }] });
  let gebremst = true; const abruf = async a => {
    if (a === 'https://x/b.jpg') return new Response('bild', { headers: { 'content-type': 'image/jpeg' } });
    if (gebremst) { gebremst = false; return new Response('', { status: 503, headers: { 'retry-after': '0.01' } }); }
    return Response.json({ query: { pages: /titles=File%3ANC/.test(a) ? { 1: seite(1, 'CC BY-NC 4.0') } : { 2: seite(2, 'CC BY 4.0'), 1: seite(1, 'CC BY-SA 3.0'), 3: seite(3, 'CC BY-NC 4.0') } } });
  };
  assert.deepEqual((await bilderSuchen('x', 5, { abruf })).map(x => x.titel), ['File:B1.jpg', 'File:B2.jpg']);
  const r = await bildLaden('B1.jpg', d('medien/b'), { abruf }); assert.ok(r.datei.endsWith('b.jpg') && existsSync(r.datei)); assert.equal(JSON.parse(readFileSync(`${r.datei}.json`, 'utf8')).urheber, 'Anna & Co');
  await assert.rejects(bildLaden('B1.jpg', d('medien/b'), { abruf }), /besteht schon/); await assert.rejects(bildLaden('NC.jpg', d('medien/c'), { abruf }), /nicht zugelassen/);
  const e = l => ({ titel: 'T', kapitel: [{ titel: 'K', bausteine: [{ art: 'bild', bild: 'quer.jpg', alt: 'a', lizenz: l, urheber: 'X' }] }] });
  assert.throws(() => uebersetzen(e('CC BY-NC 4.0'), { basis: tmp }), /nicht zugelassen/); assert.ok(uebersetzen(e('CC BY 4.0'), { basis: tmp }));
});

test('persönliches Profil: Autor pro Person, Hinweis ohne Namen, Fehler in Klartext', () => {
  const e = { titel: 'T', kapitel: [{ titel: 'K', bausteine: [{ art: 'text', html: 'x' }] }] };
  eigenesProfil(null); let u = uebersetzen(e); assert.equal(u.quelle.authors[0].name, 'Ohne Angabe'); assert.match(u.hinweise.join(), /profil\.yaml/);
  eigenesProfil(tmp); persoenlichSpeichern({ autor: 'Vera Muster' }); persoenlichSpeichern({ farbe: '#112233' });
  u = uebersetzen(e); assert.equal(u.quelle.authors[0].name, 'Vera Muster'); assert.equal(u.profil.farbe, '#112233'); assert.deepEqual(u.hinweise, []);
  assert.throws(() => persoenlichSpeichern({ farbe: 'rot' }), /#002f6c/); writeFileSync(d('profil.yaml'), 'bestehen: 10'); assert.throws(() => profil('standard'), /«bestehen» gibt es nicht/);
});

test('eigenes Profil und Rezept im Arbeitsordner, mit eigenem Kartenrücken', () => {
  mkdirSync(d('w/profile'), { recursive: true }); writeFileSync(d('w/profile/serie.yaml'), 'autor: Redaktion\nkartenruecken: rueck.png\n'); writeFileSync(d('w/profile/rueck.png'), 'x'); writeFileSync(d('w/b.jpg'), 'x'); eigenesProfil(d('w'));
  const karte = { bild: 'b.jpg', name: 'N', satz: 'S', lizenz: 'CC0', urheber: 'X' }, u = uebersetzen({ titel: 'T', profil: 'serie', kapitel: [{ titel: 'K', bausteine: [{ art: 'memory', karten: [karte] }] }] }, { basis: d('w') });
  assert.equal(u.quelle.authors[0].name, 'Redaktion'); assert.ok(u.bilder.some(b => b.von === d('w/profile/rueck.png'))); eigenesProfil(null); assert.throws(() => profil('serie'), /gibt es/);
});

test('zu altes Node wird in Klartext gemeldet', () => { assert.match(nodeFehler('20.11.0'), /Node 22 oder neuer/); assert.equal(nodeFehler('22.0.0'), null); });
