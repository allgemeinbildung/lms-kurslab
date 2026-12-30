import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { BAUSTEINE, einheitPruefen, einheitSchreiben } from '../lib/einheit.mjs';
import { filmAngaben, untertitel } from '../lib/film.mjs';
import { filmplan, kapitelAus, sekunden, uhr } from '../lib/filmplan.mjs';
import { srgUrn, youtube } from '../lib/links.mjs';
import { pdfAbsaetze, pdfLesen, seitenwahl } from '../lib/pdf.mjs';
import { pruefen } from '../lib/pruefen.mjs';
import { werkstattStarten } from '../lib/werkstatt.mjs';

const PDF = join(dirname(fileURLToPath(import.meta.url)), '..', 'einheiten', 'alle-bausteine', 'medien', 'budget.pdf');
let tmp, w; const d = n => join(tmp, n), eigen = { lizenz: 'eigenes Material' };
const bauen = async (bausteine, ziel = 'scorm') => { writeFileSync(d('e.yaml'), stringify({ titel: 'T', kapitel: [{ titel: 'K', bausteine: [].concat(bausteine) }] })); return einheitSchreiben(d('e.yaml'), { ziel }); };
const teile = u => u.quelle.params.chapters[0].params.content.map(x => x.content);
before(() => { tmp = mkdtempSync(join(tmpdir(), 'kurslab-pdf-')); mkdirSync(d('a')); mkdirSync(d('b')); for (const n of ['text.pdf', 'a/x.pdf', 'b/x.pdf']) copyFileSync(PDF, d(n)); });
after(() => { w?.schliessen(); rmSync(tmp, { recursive: true, force: true }); });

test('Seitenwahl: Zahl, Bereich, Liste; Unklares in Klartext', () => {
  assert.equal(seitenwahl(undefined), null); assert.deepEqual(seitenwahl(2), [2]); assert.deepEqual(seitenwahl('2-4'), [2, 3, 4]); assert.deepEqual(seitenwahl('1, 3–4,3'), [1, 3, 4]); assert.deepEqual(seitenwahl([1, 3]), [1, 3]);
  for (const x of ['4-2', '0', 'zwei', '1-', '1-99999']) assert.throws(() => seitenwahl(x), /unklar/);
});

test('Text: Zeilen zusammen, Trennstriche weg, HTML entschärft', () => {
  assert.equal(pdfAbsaetze('Titel\nEin langer Satz über die Kranken-\nversicherung geht hier weiter und weiter.\n\n<b>Neu</b>'), '<p>Titel</p><p>Ein langer Satz über die Krankenversicherung geht hier weiter und weiter.</p><p>&lt;b&gt;Neu&lt;/b&gt;</p>');
});

test('pdf: gewählte Seiten als Bild, Text zum Aufklappen, Datei nur im SCORM', async () => {
  assert.equal((await pdfLesen(PDF)).seiten, 2);
  const b = { art: 'pdf', titel: 'Blatt', datei: 'text.pdf', auswahl: 2, herunterladen: true, ...eigen }, u = await bauen(b); assert.deepEqual(u.fehler, []);
  assert.deepEqual(teile(u).map(x => x.library), ['H5P.AdvancedText', 'H5P.Image', 'H5P.Accordion', 'H5P.AdvancedText']); assert.match(teile(u)[2].params.panels[0].content.params.text, /Zahltag/);
  assert.ok(existsSync(join(dirname(u.json), 'bilder', 'text-seite-2.jpg'))); const aus = await pdfLesen(u.dateien[0].von); assert.equal(aus.seiten, 1); assert.match(aus.texte[0], /Zahltag/); assert.ok(!aus.texte[0].includes('Mein Budget'));
  assert.deepEqual((await bauen({ ...b, herunterladen: 'ganz' })).dateien, [{ von: d('text.pdf'), name: 'text.pdf', auszug: null }]); assert.match(teile(u)[3].params.text, /href="\.\.\/\.\.\/dateien\/text\.pdf"/);
  const h = await bauen(b, 'h5p'); assert.equal(teile(h).length, 3); assert.deepEqual(h.dateien, []); assert.match(h.hinweise.join(), /keinen Download/);
  assert.match(teile(await bauen({ ...b, adresse: 'https://example.org/t.pdf' }, 'h5p'))[3].params.text, /href="https:\/\/example\.org\/t\.pdf"/);
  assert.equal(teile(await bauen({ ...b, lesetext: false, herunterladen: false })).length, 2);
  const zwei = await bauen([{ ...b, datei: 'a/x.pdf' }, { ...b, datei: 'b/x.pdf' }]); assert.deepEqual(zwei.dateien.map(x => x.name), ['x.pdf', 'x-2.pdf']); assert.equal(new Set(zwei.bilder.map(x => x.nach)).size, 2);
});

test('Fehler in Klartext: Seite, Datei, Rechte, Dateiart', async () => {
  const f = async b => (await bauen(b)).fehler.map(x => x.text).join(), p = { art: 'pdf', titel: 'B', datei: 'text.pdf', ...eigen };
  assert.match(await f({ ...p, auswahl: 3 }), /Seite 3 gibt es nicht, das PDF hat 2/); assert.match(await f({ ...p, datei: 'weg.pdf' }), /fehlt/); assert.match(await f({ ...p, auswahl: '1-11' }), /gibt es nicht|zu viele/);
  writeFileSync(d('kein.pdf'), 'kein PDF'); assert.match(await f({ ...p, datei: 'kein.pdf' }), /kein lesbares PDF/);
  assert.match(await f({ ...p, lizenz: 'mit Erlaubnis' }), /urheber/); assert.match(await f({ ...p, lizenz: 'CC BY-NC 4.0', urheber: 'X' }), /lizenz/);
  writeFileSync(d('x.exe'), 'x'); assert.match(await f({ art: 'datei', titel: 'B', datei: 'x.exe', ...eigen }), /Dateiart geht nicht/); assert.match(await f({ art: 'datei', titel: 'B', datei: 'text.pdf', adresse: 'javascript:alert(1)', ...eigen }), /https-Adresse/);
});

test('Text aus dem PDF ist ein Zitat: Eszett und Du-Form stören dort nicht, daneben schon', () => {
  const q = t => ({ type: 'H5P.Column', title: 'T', language: 'de', license: 'CC BY-SA', licenseVersion: '4.0', authors: [{ name: 'X', role: 'Author' }], params: { content: [{ content: { library: 'H5P.Accordion', metadata: { title: t }, params: { panels: [{ title: 'x', content: { library: 'H5P.AdvancedText', params: { text: 'Du weißt es' } } }] } } }] } });
  assert.deepEqual(pruefen(q('Text aus dem PDF')).fehler, []); assert.ok(pruefen(q('Anderes')).fehler.some(f => f.regel === 'eszett'));
});

test('Werkstatt liefert die Datei aus, aber nur eingesetzte', { timeout: 60000 }, async () => {
  await bauen({ art: 'datei', titel: 'B', datei: 'text.pdf', ...eigen }); w = await werkstattStarten(d('e.yaml')); assert.equal((await w.bereit()).stand, 'aktuell');
  const r = await fetch(`${w.adresse}player/dateien/text.pdf`); assert.equal(r.status, 200); assert.equal((await r.arrayBuffer()).byteLength, readFileSync(PDF).length); assert.match(r.headers.get('content-disposition'), /attachment/);
  for (const n of ['kein.pdf', '..%2fe.yaml']) assert.equal((await fetch(`${w.adresse}player/dateien/${n}`)).status, 404);
});

test('Film: Links, wie man sie kopiert', () => {
  const id = '2446c88f-b509-45cd-b64a-dff887f3e9c6', yt = 'https://www.youtube.com/watch?v=lxWjbf3eb74';
  for (const l of ['https://youtu.be/lxWjbf3eb74?si=abc', `${yt}&t=30s`, 'https://m.youtube.com/watch?v=lxWjbf3eb74', 'https://www.youtube.com/shorts/lxWjbf3eb74']) assert.equal(youtube(l), yt, l);
  assert.equal(srgUrn(`https://www.srf.ch/play/tv/dok/video/titel?urn=urn:srf:video:${id}`), `urn:srf:video:${id}`); assert.equal(srgUrn(`https://www.rts.ch/play/tv/x/video/y?id=${id}`), `urn:rts:video:${id}`);
  assert.equal(srgUrn('https://www.srf.ch/audio/rendez-vous/titel?id=c4eefed8-acb7'), 'urn:srf:audio:c4eefed8-acb7'); assert.equal(srgUrn('https://www.srf.ch/news/artikel'), ''); assert.equal(srgUrn('https://boese.example/srf.ch?urn=urn:srf:video:1'), null);
  const f = a => einheitPruefen({ titel: 'T', kapitel: [{ titel: 'K', bausteine: [{ art: 'video', titel: 'F', adresse: a }] }] }).fehler.map(x => x.text).join();
  assert.equal(f(yt), ''); assert.match(f('https://www.srf.ch/news/artikel'), /Teilen/); assert.match(f('https://www.youtube.com/@kanal'), /einzelnen Film/);
  assert.match(JSON.stringify(BAUSTEINE.video.bauen({ titel: 'F', adresse: `https://www.srf.ch/play/tv/a/video/b?urn=urn:srf:video:${id}` })), /play\/embed\?urn=urn:srf:video/);
});

test('Film nachschlagen: Titel, gesperrt, weg, Untertitel der SRG', async () => {
  const yt = 'https://youtu.be/lxWjbf3eb74', mit = (status, o) => async () => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status });
  const seite = '"lengthSeconds":"163" "shortDescription":"Text\\n0:00 A\\n1:10 \\"B\\"\\n2:00 C"', beide = async a => (a.includes('oembed') ? Response.json({ title: 'Franchise', author_name: 'AXA' }) : new Response(seite));
  const g = await filmAngaben(yt, { abruf: beide, transkript: async () => null }); assert.equal(g.titel, 'Franchise'); assert.equal(g.dauer, '2:43'); assert.deepEqual(g.kapitel.map(k => k.titel), ['A', '"B"', 'C']); assert.equal(g.plan.saetze, 3); assert.match(g.hinweis, /Transkript/);
  const ohne = await filmAngaben(yt, { abruf: async a => (a.includes('oembed') ? Response.json({ title: 'F' }) : new Response('', { status: 500 })), transkript: async () => { throw new Error('weg'); } }); assert.equal(ohne.plan, null); assert.equal(ohne.text, null); await assert.rejects(filmAngaben(yt, { abruf: mit(401, {}) }), /nicht einbetten/); await assert.rejects(filmAngaben(yt, { abruf: mit(400, {}) }), /gibt es auf YouTube nicht/);
  const vtt = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n<b>Guten Abend.</b>\n\n00:01:05.000 --> 00:01:07.000\nZweitens.\n', urn = 'urn:srf:video:abc-1';
  assert.equal(untertitel(vtt), '[0:01] Guten Abend.\n[1:05] Zweitens.');
  const abruf = async a => (a.endsWith('.vtt') ? new Response(vtt) : Response.json({ show: { title: 'Tagesschau' }, chapterList: [{ urn, title: 'Beitrag', duration: 65000, date: '2026-12-01T19:30:00', subtitleList: [{ format: 'VTT', url: 'https://x/u.vtt' }] }] }));
  const f = await filmAngaben(urn, { abruf }); assert.equal(f.dauer, '1:05'); assert.match(f.text, /Zweitens/); await assert.rejects(filmAngaben('https://example.org/film', { abruf }), /kein Link zu einem Film/);
});

test('Filmplan: Zeiten, Kapitel aus dem Beschrieb, Stopps und Sätze', () => {
  assert.equal(sekunden('3:52'), 232); assert.equal(sekunden('1:02:03'), 3723); for (const x of ['3.52', '3:7', 'x', -1, null]) assert.equal(sekunden(x), null); assert.equal(uhr(65), '1:05'); assert.equal(uhr(3723), '1:02:03');
  const k = kapitelAus('Intro\n00:00 A\n0:14 - B\n(0:36) C\n00:47 D\n01:05 E\n01:30 F\n02:00 G\n02:17 H\n02:46 I\n03:03 J'); assert.equal(k.length, 10); assert.equal(k[1].titel, 'B'); assert.deepEqual(kapitelAus('Um 3:00 Uhr\n5:00 X'), []);
  assert.deepEqual(filmplan(232, k), { stopps: [64, 136, 182], saetze: 4 }); assert.equal(filmplan(163).saetze, 3);
  for (let e = 30; e < 1800; e += 7) { const { stopps } = filmplan(e); [0, ...stopps].forEach((t, i, l) => assert.ok((l[i + 1] ?? e) - t <= 90 && (l[i + 1] ?? e) > t, `${e}: ${stopps}`)); }
});

test('interaktivfilm: Aufbau, Hinweise und Fehler', () => {
  const B = BAUSTEINE.interaktivfilm, b = { art: 'interaktivfilm', ...B.beispiel }, f = x => einheitPruefen({ titel: 'T', kapitel: [{ titel: 'K', bausteine: [{ ...b, ...x }] }] }).fehler.map(x => x.text).join('\n'); assert.equal(f({}), '');
  const s = b.stopps[0], hinweise = [], q = B.bauen({ ...b, vorspulen: false }, { hinweis: t => hinweise.push(t) }).content.params, i = q.interactiveVideo.assets.interactions;
  assert.deepEqual(i.map(x => [x.duration.from, x.pause]), [[70, false], [88, true], [230, true]]); assert.equal(i[1].adaptivity.wrong.seekTo, 47); assert.equal(i[2].action.library, 'H5P.Summary'); assert.equal(q.override.preventSkippingMode, 'forward'); assert.equal(q.interactiveVideo.assets.bookmarks[0].time, 47);
  assert.equal(hinweise.length, 2); assert.match(hinweise.join(), /hält der Film nicht an[\s\S]*üblich ist einer pro Minute, hier 4/);
  assert.match(f({ adresse: 'https://www.srf.ch/play/tv/a/video/b?urn=urn:srf:video:1' }), /SRF-Filme/); assert.match(f({ dauer: 'lang' }), /«dauer»/); assert.match(f({ stopps: [{ ...s, zeit: '4:00' }] }), /nach dem Schluss/); assert.match(f({ stopps: [s, { ...s, zeit: '1:35' }] }), /mindestens 20/);
  const e = x => B.bauen({ ...b, einblendungen: [{ zeit: '1:10', ...x }] }, { hinweis() {}, vollbild: () => ({ path: 'b.png' }) }).content.params.interactiveVideo.assets.interactions[0];
  assert.equal(e({ text: '**Franchise**<br>300 *pro Jahr*' }).action.params.text, '<p><strong>Franchise</strong><br>300 <em>pro Jahr</em></p>'); for (const x of [{ text: 'Wort '.repeat(32) }, { text: 'a' }, { tabelle: [['A', 'B'], ['1', '2']] }]) { const i = e(x); assert.ok(i.width <= 10 && i.height <= 16.9 && i.x <= 2, JSON.stringify(x)); }
  assert.match(e({ text: 'Mehr', link: 'https://example.org' }).action.params.text, /<a href="https:\/\/example\.org" target="_blank">Mehr<\/a>/); assert.match(e({ tabelle: [['A'], ['<b>']] }).action.params.text, /&lt;b>/); assert.equal(e({ text: 'a', anhalten: true }).pause, true); assert.equal(e({ bild: 'b.svg', alt: 'x' }).action.library, 'H5P.Image');
  assert.match(f({ einblendungen: [{ zeit: '1:00', text: 'x'.repeat(161) }] }), /161 Zeichen/); assert.match(f({ einblendungen: [{ zeit: '1:00', text: 'a', bild: 'b' }] }), /genau eines/); assert.match(f({ stopps: [{ zeit: '1:00', art: 'sprung', frage: 'x', wahl: [{ text: 'a', zeit: '0:10' }] }] }), /mindestens zweimal/);
  assert.match(f({ stopps: [{ ...s, zurueck: '1:40' }] }), /vor dem Stopp/); assert.match(f({ stopps: [{ zeit: '1:00', art: 'memory' }] }), /geht im Film nicht/); assert.match(f({ stopps: [{ zeit: '1:00', art: 'lueckentext', text: 'ohne' }] }), /keine Lücke/); assert.match(f({ einblendungen: [{ zeit: '1:00', text: 'x', link: 'http://x' }] }), /https-Adresse/);
});
