import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { browserStarten } from '../lib/browser.mjs';
import { gewichte, kursAnlegen, kursBefunde, kursrezepte, kursrezeptSpeichern, manifest, zipLesen } from '../lib/kurs.mjs';
import { kursAnsehen, kursBauen } from '../lib/kurs-probe.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const seite = (inhalt, kopf = '') => `<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width"><title>x</title><link rel="stylesheet" href="kurslab.css">${kopf}</head><body><main><h1>Titel</h1>${inhalt}</main></body></html>`;
const wahl = (k, attr = '') => `<section data-aufgabe="${k}" data-typ="auswahl" ${attr}><p class="frage">Frage ${k}</p><label><input type="radio" data-richtig> gut</label><label><input type="radio"> schlecht</label></section>`;
function kurs(t, lektionen, dazu = {}, dateien = {}) {
  const o = mkdtempSync(join(tmpdir(), 'lms-kurslab-kurs-')); t.after(() => rmSync(o, { recursive: true, force: true }));
  Object.entries(lektionen).forEach(([n, h]) => writeFileSync(join(o, `${n}.html`), h));
  for (const [n, h] of Object.entries(dateien)) { mkdirSync(dirname(join(o, n)), { recursive: true }); writeFileSync(join(o, n), h); }
  writeFileSync(join(o, 'kurs.yaml'), stringify({ titel: 'Probe & Test', lektionen: Object.keys(lektionen).map(n => ({ datei: `${n}.html`, titel: `Lektion ${n}` })), ...dazu })); return join(o, 'kurs.yaml');
}
// Öffnet die Vorschau und gibt { p, f() } zurück: die Seite und den Rahmen der offenen Lektion
async function vorschau(t, pfad) {
  const v = await kursAnsehen(pfad), b = await browserStarten(); t.after(async () => { await b.close(); v.schliessen(); });
  const p = await b.newPage(); p.setDefaultTimeout(8000); await p.goto(v.adresse); await p.waitForFunction(() => window.probe?.bereit);
  return { p, f: () => p.frames().find(f => f.url().includes('/k/')), oeffnen: (d, frisch) => p.evaluate(([d, frisch]) => window.probe.oeffnen(d, () => { if (frisch) localStorage.clear(); }), [d, frisch]), daten: d => p.evaluate(d => window.probe.daten[d], d) };
}

test('Musterkurs: baut, spielt durch, 100 Punkte über drei Lektionen', async t => {
  const o = mkdtempSync(join(tmpdir(), 'lms-kurslab-muster-')); t.after(() => rmSync(o, { recursive: true, force: true }));
  const von = join(WURZEL, 'kurse', 'musterkurs'); for (const d of readdirSync(von, { withFileTypes: true })) if (d.isFile()) writeFileSync(join(o, d.name), readFileSync(join(von, d.name)));
  const r = await kursBauen(join(o, 'kurs.yaml')); assert.ok(r.ok, r.zeilen.join('\n')); assert.match(r.zeilen.join('\n'), /Ganzer Kurs: 100 von 100/);
  const z = await zipLesen(readFileSync(r.paket)), m = z.get('imsmanifest.xml').toString();
  assert.equal(m.match(/scormtype="sco"/g).length, 3); assert.ok(!z.has('kurs.yaml')); assert.ok(z.has('kurslab.js') && z.has('lohnrechner.js'));
  for (const [, h] of m.matchAll(/<file href="([^"]+)"/g)) assert.ok(z.has(h), h);
});

test('jede Übungsform lässt sich lösen, auch Film, Ziehen und eigene Punkte', async t => {
  const alles = `<section data-seite="Eins">${wahl('a', 'data-max="3"')}
<section data-aufgabe="b" data-typ="mehrfach" data-wertung="einzeln"><p class="frage">b</p><label><input type="checkbox" data-richtig> 1</label><label><input type="checkbox"> 2</label></section>
<section data-aufgabe="c" data-typ="luecken"><p class="frage">c</p><p>A <input type="text" data-loesung="x|y"> B</p></section>
<section data-aufgabe="d" data-typ="zuordnung" data-optionen="p|q"><p class="frage">d</p><label>P <select data-loesung="p"></select></label><label>Q <select data-loesung="q"></select></label></section>
<section data-aufgabe="e" data-typ="reihenfolge"><p class="frage">e</p><ol><li>1</li><li>2</li><li>3</li><li>4</li></ol></section></section>
<section data-seite="Zwei"><section data-aufgabe="f" data-typ="markieren"><p class="frage">f</p><p data-text>Das <em>ist</em> <b data-richtig>gut</b>, <b data-richtig>sehr gut</b> sogar.</p></section>
<section data-aufgabe="g" data-typ="paare"><p class="frage">g</p><ul><li><span>1</span><span>eins</span></li><li><span>2</span><img src="medien/b.svg" alt="zwei"></li></ul></section>
<section data-aufgabe="h" data-typ="freitext" data-mindestens="100"><p class="frage">h</p><textarea></textarea></section>
<div data-schritte data-ziehen="2" data-sperren>${wahl('i')}${wahl('j')}${wahl('k')}</div>
<div data-film="M7lc1UVf-VE" data-titel="Film">${wahl('l', 'data-bei="20"')}${wahl('m', 'data-bei="10"')}</div>
<div data-karten><div><p>v</p><p>h</p></div></div><div data-bildpunkte><img src="medien/b.svg" alt="Bild"><div data-x="50" data-y="50" data-titel="P">Text</div></div>
<div data-szenen><section data-szene="s1"><button data-zu="s2">weiter</button></section><section data-szene="s2">Ende</section></div></section>`;
  const r = await kursBauen(kurs(t, { '01-alles': seite(alles), '02-lesen': seite('<p>Ohne Aufgaben.</p>') }, {}, { 'medien/b.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><rect width="80" height="40"/></svg>' }));
  assert.ok(r.ok, r.zeilen.join('\n')); assert.match(r.zeilen.join('\n'), /Lektion 02-lesen: alles richtig meldet 0 von 0, Status passed/);
});

test('falsche Antworten, Sperre, Teilpunkte und Neustart', async t => {
  const { f, oeffnen, daten } = await vorschau(t, kurs(t, { '01-a': seite(`${wahl('a')}<div data-sperren>${wahl('b')}</div>
<section data-aufgabe="m" data-typ="markieren"><p class="frage">m</p><p data-text>Eins <b data-richtig>zwei</b> <b data-richtig>drei</b> vier.</p></section>
<section data-aufgabe="t" data-typ="freitext" data-mindestens="10"><p class="frage">t</p><textarea></textarea></section>`), '02-b': seite(wahl('a')) }));
  assert.equal((await daten('01-a.html'))['cmi.core.score.raw'], undefined, 'vor der ersten Antwort keine Punkte');
  const loese = async (k, welche) => { await f().locator(`[data-aufgabe=${k}] label`).filter({ hasText: welche }).click(); await f().locator(`[data-aufgabe=${k}] .kk-pruefen`).click(); };
  await loese('a', 'schlecht'); assert.equal((await daten('01-a.html'))['cmi.core.score.raw'], '0'); assert.equal((await daten('01-a.html'))['cmi.core.lesson_status'], 'incomplete');
  await loese('a', 'gut'); await loese('b', 'schlecht'); assert.equal(await f().locator('[data-aufgabe=b] input').first().isDisabled(), true);
  for (const w of ['zwei', 'drei', 'vier']) { await f().getByRole('checkbox', { name: w, exact: true }).focus(); await f().page().keyboard.press('Space'); }
  await f().locator('[data-aufgabe=m] .kk-pruefen').click(); assert.match(await f().locator('[data-aufgabe=m] .rm').innerText(), /1 zu viel/);
  await f().locator('textarea').fill('kurz'); await f().locator('[data-aufgabe=t] .kk-pruefen').click(); assert.match(await f().locator('[data-aufgabe=t] .rm').innerText(), /mindestens 10/);
  await f().locator('textarea').fill('jetzt lang genug <b>'); await f().locator('[data-aufgabe=t] .kk-pruefen').click();
  assert.equal((await daten('01-a.html'))['cmi.core.score.raw'], '60'); // 1 + 0 + 1 + 1 von 5
  await oeffnen('02-b.html', true); assert.equal((await f().evaluate(() => window.Kurslab.stand())).beantwortet, 0, 'gleicher Schlüssel in einer anderen Lektion');
  await oeffnen('01-a.html', true); assert.equal(await f().locator('textarea').inputValue(), 'jetzt lang genug <b>'); assert.equal((await f().evaluate(() => window.Kurslab.stand())).erreicht, 3);
  assert.equal(await f().locator('[data-aufgabe=b] input').first().isDisabled(), true); assert.match(await f().evaluate(() => window.Kurslab.exportHtml()), /jetzt lang genug &lt;b&gt;/);
});

test('zu viel Text für SCORM: Punkte bleiben, der Text liegt auf dem Gerät', async t => {
  const { f, oeffnen, p } = await vorschau(t, kurs(t, { '01-a': seite(`${wahl('a')}<section data-aufgabe="t" data-typ="freitext"><p class="frage">t</p><textarea></textarea></section>`) }));
  await f().locator('textarea').fill('ä'.repeat(6000)); await f().locator('[data-aufgabe=t] .kk-pruefen').click(); assert.equal(await p.evaluate(() => window.probe.abgelehnt), 0);
  await oeffnen('01-a.html'); assert.equal((await f().locator('textarea').inputValue()).length, 6000);
  await oeffnen('01-a.html', true); const s = await f().evaluate(() => window.Kurslab.stand()); assert.deepEqual([s.erreicht, s.fehlend], [1, ['t']]);
});

test('Freitext: Punkte aus kurs.yaml und je Aufgabe', async t => {
  const text = (k, a = '') => `<section data-aufgabe="${k}" data-typ="freitext" ${a}><p class="frage">t</p><textarea></textarea></section>`;
  const { f } = await vorschau(t, kurs(t, { '01-a': seite(text('a') + text('b', 'data-max="3"')) }, { freitext_punkte: 0 }));
  assert.deepEqual((await f().evaluate(() => window.Kurslab.pruefung())).aufgaben.map(a => a.max), [0, 3]);
});

test('Fehler im Aufbau: im Browser gefunden, kein Paket', async t => {
  const pfad = kurs(t, { '01-a': seite(`<section data-aufgabe="a" data-typ="auswahl"><p class="frage">x</p><label><input type="radio"> 1</label><label><input type="radio"> 2</label></section>
<section data-aufgabe="b" data-typ="quiz"></section>${wahl('c')}${wahl('c')}<div style="width:900px">breit</div><img src="medien/fehlt.png" alt="x"><script>nichtDa()</script>`) });
  const r = await kursBauen(pfad), z = r.zeilen.join('\n'); assert.equal(r.ok, false); assert.equal(r.paket, null); assert.ok(!existsSync(join(dirname(pfad), 'ausgabe')));
  for (const m of [/genau eine Antwort braucht data-richtig/, /Den Typ «quiz» gibt es nicht/, /«c» kommt zweimal vor/, /breiter als der Bildschirm/, /medien\/fehlt\.png fehlt/, /Skriptfehler/]) assert.match(z, m);
});

test('Fehler ohne Browser: Links, fremde Skripte, TODO, Eszett, Namen', t => {
  const pfad = kurs(t, { '01-a': seite('<!-- TODO --><a href="02-b.html">x</a><a href="https://a.ch">x</a><a href="https://a.ch" target="_blank">ok</a><a href="medien/x.pdf" download>ok</a><img src="x.png">Straße<script src="https://cdn.x/y.js"></script>'), '02-b': seite('<p>x</p>', '<style>a{}</style>') }, {}, { 'medien/x.pdf': 'x', 'medien/Lösung 1.pdf': 'x' });
  const { fehler, hinweise } = kursBefunde(pfad), z = fehler.join('\n');
  for (const m of [/TODO/, /Link auf 02-b\.html beendet/, /Link auf https:\/\/a\.ch beendet/, /ohne Alternativtext/, /Eszett/, /Fremdes Skript/, /Lösung 1\.pdf: Dateinamen/]) assert.match(z, m);
  assert.equal(fehler.length, 7, z); assert.match(hinweise.join('\n'), /Lösung 1\.pdf wird nirgends benutzt/);
  const krumm = kursBefunde(kurs(t, { a: seite('') }, { bestehen: 'viel', farbe: 'rot', lektionen: [{ datei: '../a.html', titel: 'x' }, { datei: 'weg.html', titel: 'y' }] })).fehler.join('\n');
  for (const m of [/«bestehen» braucht eine Zahl/, /«farbe» gibt es nicht/, /«datei» braucht einen Namen/, /weg\.html gibt es nicht/]) assert.match(krumm, m);
});

test('Anteile ergeben immer 100 und stehen im Manifest', () => {
  const k = (...g) => ({ titel: 'A & B', bestehen: 60, lektionen: g.map((x, i) => ({ datei: `${i}.html`, titel: `<${i}>`, ...(x === null ? {} : { gewicht: x }) })) });
  assert.deepEqual(gewichte(k(null, null, null), [1, 1, 1]), [33.33, 33.33, 33.34]); assert.deepEqual(gewichte(k(1, 3), [10, 2]), [25, 75]); assert.deepEqual(gewichte(k(null, null), [5, 0]), [100, 0]); assert.deepEqual(gewichte(k(null), [0]), [0]);
  const m = manifest(k(null, null), [25, 75], ['0.html', '1.html', 'a.css']); assert.match(m, /A &amp; B/); assert.match(m, /&lt;1&gt;/); assert.match(m, /<adlcp:masteryscore>15<\/adlcp:masteryscore>/); assert.match(m, /<file href="a.css"\/>/);
});

test('Rezepte: alle gültig, anlegen, wiederholen, eigenes speichern', t => {
  const o = mkdtempSync(join(tmpdir(), 'lms-kurslab-rezept-')); t.after(() => rmSync(o, { recursive: true, force: true }));
  const eigene = join(o, 'kursrezepte'), alle = kursrezepte(eigene); assert.ok(alle.length >= 5); for (const r of alle) assert.deepEqual(r.fehler, [], r.name);
  const l = kursAnlegen(join(o, 'a', 'kurs.yaml'), { titel: 'Lohn', rezept: 'lernpfad', lektionen: ['Start', 'Brutto', 'Abzüge', 'Schlusstest'] }, eigene);
  assert.deepEqual(l.map(x => x.datei), ['01-start.html', '02-brutto.html', '03-abzuege.html', '04-schlusstest.html']); assert.equal(l[1].auftrag, l[2].auftrag); assert.match(l[3].auftrag, /data-sperren/);
  assert.deepEqual(kursBefunde(join(o, 'a', 'kurs.yaml')).fehler.map(f => /TODO/.test(f)), [true, true, true, true]);
  assert.throws(() => kursAnlegen(join(o, 'a', 'kurs.yaml'), { titel: 'x', rezept: 'lernpfad' }, eigene), /nicht leer/); assert.throws(() => kursAnlegen(join(o, 'b', 'kurs.yaml'), { titel: 'x', rezept: 'fallstudie', lektionen: ['a', 'b'] }, eigene), /genau eine Lektion/);
  kursrezeptSpeichern({ name: 'Mein Ablauf', zweck: 'x', lektionen: [{ titel: 'a', auftrag: 'b' }] }, eigene); assert.ok(kursrezepte(eigene).some(r => r.name === 'mein-ablauf' && r.eigen && !r.fehler.length));
  assert.throws(() => kursrezeptSpeichern({ name: 'Lernpfad', zweck: 'x', lektionen: [{ titel: 'a', auftrag: 'b' }] }, eigene), /gibt es schon/);
});
