import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { alsGeprueft, auffrischen, eigeneBibliothek, format, formate, istGeprueft, kontrast, layoutAufloesen, layouts, sammlungSchreiben, vorschlagVorbereiten } from '../lib/bibliothek.mjs';
import { browserStarten } from '../lib/browser.mjs';
import { formatPruefen } from '../lib/format-probe.mjs';
import { kursBefunde, zipLesen } from '../lib/kurs.mjs';
import { kursAnsehen, kursBauen } from '../lib/kurs-probe.mjs';

const AMPEL = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'formate', 'ampel');
let eigen;
before(() => { eigen = mkdtempSync(join(tmpdir(), 'lms-kurslab-bib-')); cpSync(AMPEL, join(eigen, 'formate', 'ampel'), { recursive: true }); eigeneBibliothek(eigen); });
after(() => { eigeneBibliothek(null); rmSync(eigen, { recursive: true, force: true }); });
const layout = (name, o, css) => { mkdirSync(join(eigen, 'layouts', name), { recursive: true }); writeFileSync(join(eigen, 'layouts', name, 'layout.yaml'), stringify({ name, zweck: 'x', ...o })); if (css) writeFileSync(join(eigen, 'layouts', name, 'layout.css'), css); };
const beispiel = () => readFileSync(join(AMPEL, 'beispiel.html'), 'utf8');
function kurs(t, inhalt, dazu = {}) {
  const o = mkdtempSync(join(tmpdir(), 'lms-kurslab-fk-')); t.after(() => rmSync(o, { recursive: true, force: true }));
  writeFileSync(join(o, '01-a.html'), `<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width"><title>x</title><link rel="stylesheet" href="kurslab.css"></head><body><main><h1>T</h1>${inhalt}</main></body></html>`);
  writeFileSync(join(o, 'kurs.yaml'), stringify({ titel: 'Probe', ...dazu, lektionen: [{ datei: '01-a.html', titel: 'A' }] })); return join(o, 'kurs.yaml');
}

test('eingebaute Formate und Layouts sind in Ordnung', () => {
  for (const x of [...formate(), ...layouts()].filter(x => !x.eigen)) assert.deepEqual(x.fehler, [], x.name); assert.ok(layouts().filter(x => !x.eigen).length >= 3);
});

test('Format im Kurs: Punkte, Einzelantwort, Kopie im Kurs; die Sammlung ändert ihn nicht mehr', async t => {
  layout('schule', { farben: { akzent: '#225577' }, kopf: 'Schule <X>', logo: 'logo.svg', logo_alt: 'Logo "X"', gesperrt: ['logo'] }); writeFileSync(join(eigen, 'layouts', 'schule', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9"/></svg>');
  const pfad = kurs(t, beispiel(), { layout: 'schule' }), r = await kursBauen(pfad), z = r.zeilen.join('\n'); assert.ok(r.ok, z); assert.match(z, /1 einzelne Antworten/); assert.match(z, /noch nicht geprüft/);
  const p = await zipLesen(readFileSync(r.paket)), html = p.get('01-a.html').toString(); for (const n of ['formate/ampel/format.js', 'formate/ampel/format.css', 'layouts/schule/stil.css', 'layouts/schule/logo.svg']) assert.ok(p.has(n), n); assert.ok(!p.has('formate/ampel/format.yaml'));
  assert.ok(html.indexOf('kurslab.css') < html.indexOf('stil.css') && html.indexOf('stil.css') < html.indexOf('format.css') && html.indexOf('kurslab.js') < html.indexOf('format.js')); assert.match(html, /Schule &lt;X&gt;/); assert.match(p.get('imsmanifest.xml').toString(), /formate\/ampel\/format\.js/);
  const o = dirname(pfad), kopie = join(o, 'layouts', 'schule', 'stil.css'); assert.ok(existsSync(kopie)); layout('schule', { farben: { akzent: '#662244' } }); assert.match(readFileSync(kopie, 'utf8'), /#225577/); assert.deepEqual(kursBefunde(pfad).fehler, []);
  assert.deepEqual(auffrischen(o), ['ampel', 'schule']); assert.ok(!existsSync(kopie));
});

test('Layouts: Ebenen, Sperren, Kontrast, Kreis', () => {
  layout('haus', { farben: { akzent: '#003366' }, kopf: 'Haus', gesperrt: ['farben.akzent', 'css'] }); layout('abteilung', { basis: 'haus', kopf: 'ABU', ecken: 0 });
  const x = layoutAufloesen('abteilung'); assert.deepEqual(x.kette, ['haus', 'abteilung']); assert.equal(x.angaben.kopf, 'ABU'); assert.match(x.css, /--akzent: #003366/); assert.match(x.css, /--ecken: 0px/);
  layout('frech', { basis: 'abteilung', farben: { akzent: '#770000' } }); assert.throws(() => layoutAufloesen('frech'), /«haus» sperrt «farben\.akzent»/); layout('frech2', { basis: 'haus' }, 'a{}'); assert.throws(() => layoutAufloesen('frech2'), /sperrt «css»/);
  layout('blass', { farben: { akzent: '#88aacc' } }); assert.match(layouts().find(x => x.name === 'blass').fehler.join(), /Zu wenig Kontrast.*akzent auf flaeche/);
  layout('eins', { basis: 'zwei' }); layout('zwei', { basis: 'eins' }); assert.throws(() => layoutAufloesen('eins'), /baut auf sich selbst auf/); assert.equal(Math.round(kontrast('#000', '#ffffff')), 21);
  layout('klar', {}); assert.match(layouts().filter(x => x.name === 'klar')[1].fehler.join(), /schon ein eingebautes/); rmSync(join(eigen, 'layouts'), { recursive: true });
});

test('Format: Verbotenes, fremde Selektoren, fehlende Angaben', () => {
  const js = readFileSync(join(AMPEL, 'format.js'), 'utf8').replaceAll('ampel', 'boese'), f = () => formate().find(x => x.name === 'boese').fehler.join('\n');
  for (const [d, t] of [['format.yaml', 'name: Böse\nfarbe: rot\n'], ['format.js', `${js}\nfetch('/x'); document.body.innerHTML = '';`], ['format.css', '[data-typ=boese] b, .aufgabe { color: red }\n@media (min-width: 1px) { [data-typ=boese] :is(a, b) { color: red } }'], ['beispiel.html', '<p>ß</p>']]) sammlungSchreiben('formate', 'boese', d, t);
  for (const m of [/«farbe» gibt es nicht/, /«zweck» fehlt/, /spricht mit einem Server/, /setzt Text als HTML ein/, /«\.aufgabe» braucht/, /benutzt data-typ="boese" nicht/, /ss statt Eszett/]) assert.match(f(), m); assert.doesNotMatch(f(), /:is|«\[data/);
  assert.throws(() => sammlungSchreiben('formate', 'boese', 'format.js', 'x'), /besteht schon/); assert.throws(() => sammlungSchreiben('formate', '../x', 'format.js', 'x'), /kleinen Buchstaben/); assert.throws(() => sammlungSchreiben('layouts', 'klar', 'layout.css', 'x'), /eingebaut/); rmSync(join(eigen, 'formate', 'boese'), { recursive: true });
});

test('Format prüfen: gutes besteht, kaputte fallen auf', { timeout: 200000 }, async () => {
  const r = await formatPruefen('ampel'); assert.ok(r.ok, r.zeilen.join('\n')); assert.ok(istGeprueft(format('ampel')));
  const js = readFileSync(join(AMPEL, 'format.js'), 'utf8'), schreib = t => writeFileSync(join(eigen, 'formate', 'ampel', 'format.js'), t);
  schreib(js.replace('stufen(s)[a].click();', '')); assert.ok(!istGeprueft(format('ampel'))); assert.match((await formatPruefen('ampel')).zeilen.join('\n'), /FEHLER.*(nicht den alten Stand|anders)/);
  schreib(js.replace("punkte: ok ? 1 : 0", 'punkte: 1')); assert.match((await formatPruefen('ampel')).zeilen.join('\n'), /FEHLER.*Falsch gelöst gibt 1 von 1/);
  schreib(js.replace("li.replaceChildren(b)", "b.id = 'x' + n; li.replaceChildren(b)")); assert.match((await formatPruefen('ampel')).zeilen.join('\n'), /doppelte Ids/); schreib(js);
});

test('Vorschlag: nur Geprüftes, nur die Dateien des Formats', () => {
  const p = join(eigen, 'formate', 'ampel'); writeFileSync(join(p, 'notizen.txt'), 'privat'); writeFileSync(join(p, 'format.css'), `${readFileSync(join(AMPEL, 'format.css'), 'utf8')}\n`); assert.throws(() => vorschlagVorbereiten('formate', 'ampel', 'Ein Text für die Kollegin'), /noch nicht geprüft/);
  alsGeprueft(format('ampel')); const v = vorschlagVorbereiten('formate', 'ampel', 'Ein Text für die Kollegin'); assert.ok(existsSync(join(v.ziel, 'ampel', 'format.js'))); assert.ok(!existsSync(join(v.ziel, 'ampel', 'notizen.txt'))); assert.match(v.adresse, /upload\/main\/formate$/); assert.throws(() => vorschlagVorbereiten('formate', '../x', 'y'), /gibt es/);
});

test('Entscheidungsweg: bleibt nach einem Neustart, steht im Download; unerreichbare Szene gemeldet', async t => {
  const pfad = kurs(t, '<div data-szenen data-titel="Lea"><section data-szene="a"><button data-zu="b">Fragen</button></section><section data-szene="b"><button data-zu="a">Zurück zum Anfang</button><button data-zu="c">Kündigen</button></section><section data-szene="c">Ende</section></div>');
  const v = await kursAnsehen(pfad), b = await browserStarten(); t.after(async () => { await b.close(); v.schliessen(); }); const p = await b.newPage(); p.setDefaultTimeout(8000); await p.goto(v.adresse); await p.waitForFunction(() => window.probe?.bereit); const f = () => p.frames().find(f => f.url().includes('/k/'));
  await f().getByRole('button', { name: 'Fragen' }).click(); await f().getByRole('button', { name: 'Kündigen' }).click(); await p.evaluate(() => window.probe.oeffnen('01-a.html', () => localStorage.clear()));
  assert.ok(await f().locator('[data-szene=c]').isVisible()); assert.match(await f().evaluate(() => window.Kurslab.exportHtml()), /Entscheidungsweg: Lea[\s\S]*1\. Fragen\n2\. Kündigen/);
  const r = await kursBauen(kurs(t, '<div data-szenen><section data-szene="a">x</section><section data-szene="b">y</section></div>')); assert.match(r.zeilen.join('\n'), /FEHLER.*Zur Szene «b» führt kein Knopf/);
});

test('Einzelantworten: Reihenfolge, Freitext nur als Tatsache, abschaltbar; eigene Übung wird bedient', async t => {
  const inhalt = '<section data-aufgabe="a" data-typ="auswahl"><p class="frage">x</p><label><input type="radio" data-richtig> gut</label><label><input type="radio"> schlecht</label></section><section data-aufgabe="t" data-typ="freitext"><p class="frage">x</p><textarea></textarea></section>';
  const lauf = async pfad => { const v = await kursAnsehen(pfad), b = await browserStarten(); t.after(async () => { await b.close(); v.schliessen(); }); const p = await b.newPage(); p.setDefaultTimeout(8000); await p.goto(v.adresse); await p.waitForFunction(() => window.probe?.bereit); const f = p.frames().find(f => f.url().includes('/k/'));
    for (const w of ['schlecht', 'gut', 'gut']) { await f.locator('label', { hasText: w }).click(); await f.locator('[data-aufgabe=a] .kk-pruefen').click(); } await f.locator('textarea').fill('streng geheim'); await f.locator('[data-aufgabe=t] .kk-pruefen').click(); return p.evaluate(() => ({ l: window.probe.daten['01-a.html'].interactions, falsch: window.probe.einzelnFalsch })); };
  const r = await lauf(kurs(t, inhalt)); assert.deepEqual(r.falsch, []); assert.deepEqual(r.l.map(x => [x.id, x.student_response, x.result]), [['a', 'schlecht', 'wrong'], ['a', 'gut', 'correct'], ['t', 'gespeichert', 'neutral']]); assert.ok(!(await lauf(kurs(t, inhalt, { einzelantworten: false }))).l);
  const eigene = punkte => `<button id="k">Los</button><script>Kurslab.aufgabe('e',{max:2,loesen(){document.getElementById('k').click()}});document.getElementById('k').onclick=()=>Kurslab.antwort('e',{antwort:1,punkte:${punkte}})</script>`;
  assert.ok((await kursBauen(kurs(t, eigene(2)))).ok); assert.match((await kursBauen(kurs(t, eigene(1)))).zeilen.join('\n'), /FEHLER.*richtig gelöst gibt 1 statt 2/);
});

test('der Schaukurs zeigt jedes eingebaute Format', () => {
  const o = join(dirname(fileURLToPath(import.meta.url)), '..', 'kurse', 'formate-schau', 'kurs.yaml'), { k, ordner, fehler } = kursBefunde(o); assert.deepEqual(fehler, []); const html = k.lektionen.map(l => readFileSync(join(ordner, l.datei), 'utf8')).join('');
  for (const x of formate().filter(x => !x.eigen)) assert.ok(html.includes(`data-typ="${x.name}"`), x.name);
});
