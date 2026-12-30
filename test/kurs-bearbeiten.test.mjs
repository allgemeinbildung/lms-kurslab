import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockAendern, blockLesen, bloecke, nummerieren, stelleText } from '../lib/kurs-bearbeiten.mjs';

const O = join(dirname(fileURLToPath(import.meta.url)), '..', 'kurse', 'musterkurs'), seiten = readdirSync(O).filter(n => n.endsWith('.html')).map(n => [n, readFileSync(join(O, n), 'utf8')]);
const seite = t => `<!doctype html>\n<html lang="de"><head><title>x</title></head><body><main>\n${t}\n</main></body></html>`;
const aendern = (html, nr, f) => { const l = blockLesen(html, nr), w = l.felder.map(x => x.wert); f(w, l.felder); return blockAendern(html, nr, w, l.summe); };
const name = (l, n) => l.findIndex(x => x.name === n);

test('jedes Feld des Musterkurses lässt sich einzeln ändern, der Rest bleibt Zeichen für Zeichen', () => {
  let n = 0;
  for (const [datei, html] of seiten) for (const b of bloecke(html)) for (const [i, f] of blockLesen(html, b.nr).felder.entries()) {
    if (typeof f.wert !== 'string' || /Auswahl/.test(f.name)) continue;
    const r = aendern(html, b.nr, w => { w[i] += ' & «neu» <x>'.slice(0, /Text, gesuchte/.test(f.name) || /<[a-z]/.test(f.wert) ? 8 : 99); }); n++;
    assert.equal(r.aenderungen.length, 1, `${datei} ${f.name}`); const da = blockLesen(r.text, b.nr).felder[i]; assert.match(da.wert, /&(amp;)? «neu/, `${datei} ${f.name}: ${da.wert}`);
    let v = 0, h = 0; while (html[v] === r.text[v]) v++; while (html.at(-1 - h) === r.text.at(-1 - h)) h++; assert.ok(html.length - v - h <= f.wert.length + 40, `${datei} ${f.name}`);
  }
  assert.ok(n > 60, String(n));
});

test('Blöcke: Aufgabe als Ganzes, Zeile und Art; die Nummern stehen nur in der Vorschau', () => {
  const html = seite('<h2>Titel</h2><div class="kasten">Lose <b>Worte</b></div><section data-aufgabe="a" data-typ="freitext"><p class="frage">Was?</p><textarea></textarea></section><script>"<p>nein</p>"</script>'), l = bloecke(html);
  assert.deepEqual(l.map(b => b.art), ['Überschrift', 'Text', 'Aufgabe «a» (freitext)']); assert.equal(stelleText('01-a.html', l[0]), '01-a.html, Zeile 3: Überschrift «Titel»'); assert.equal(l[2].titel, 'Was?');
  const n = nummerieren(html); assert.match(n, /<h2 data-kk-block="0">/); assert.match(n, /<section data-kk-block="2" data-aufgabe/); assert.equal(n.replace(/ data-kk-block="\d+"/g, ''), html);
});

test('Auswahl: Text, richtige Antwort und Rückmeldung; genau eine bleibt richtig', () => {
  const html = seite('<section data-aufgabe="a" data-typ="auswahl"><p class="frage">Was &amp; wie?</p><label><input type="radio" data-richtig data-rm="Ja &quot;so&quot;"> Eins</label><label><input type="radio" data-rm=\'Nein\'> Zwei</label></section>');
  const l = blockLesen(html, 0).felder; assert.deepEqual(l.map(f => f.name), ['Frage', 'Antwort 1', 'Antwort 1 ist richtig', 'Rückmeldung zu Antwort 1', 'Antwort 2', 'Antwort 2 ist richtig', 'Rückmeldung zu Antwort 2']); assert.equal(l[0].wert, 'Was & wie?'); assert.equal(l[3].wert, 'Ja "so"');
  const r = aendern(html, 0, w => { w[2] = false; w[5] = true; w[6] = 'Doch "ja" <b>'; }); assert.match(r.text, /<input type="radio" data-rm="Ja &quot;so&quot;"> Eins/); assert.match(r.text, /<input data-richtig type="radio" data-rm="Doch &quot;ja&quot; &lt;b&gt;"> Zwei/);
  assert.throws(() => aendern(html, 0, w => { w[5] = true; }), /hier sind es 2/); assert.throws(() => aendern(html, 0, w => { w[1] = '  '; }), /«Antwort 1» ist leer/);
  assert.throws(() => blockAendern(html, 0, [], 'x'), /inzwischen geändert/); assert.throws(() => blockAendern(html, 0, ['x'], blockLesen(html, 0).summe), /passt nicht/); assert.throws(() => blockLesen(html, 7), /nicht mehr/);
});

test('Text mit Auszeichnung: Absätze werden Umbrüche, kaputtes HTML wird abgewiesen, Elemente für Skripte bleiben', () => {
  const html = seite('<p>Ein <strong>Satz</strong> hier.</p>\n<p id="z">Stand: <span id="n">5</span> Franken</p>');
  assert.match(aendern(html, 0, w => { w[0] = '<p>Eins <strong>zwei</strong></p><p>drei<br></p>'; }).text, /<p>Eins <strong>zwei<\/strong><br>drei<\/p>/);
  for (const x of ['a <div>b', '<ul><li>x</li></ul>', 'a <strong>b', '<script>x</script>y']) assert.throws(() => aendern(html, 0, w => { w[0] = x; }), /Aufbau/, x);
  assert.deepEqual(blockLesen(html, 1).felder.map(f => f.wert), ['Stand:', '5', 'Franken']); assert.match(aendern(html, 1, w => { w[2] = 'CHF'; }).text, /<span id="n">5<\/span> CHF<\/p>/);
});

test('Lücken, Zuordnen, Markieren', () => {
  const html = seite(`<section data-aufgabe="a" data-typ="zuordnung" data-optionen="A|B"><p class="frage">x</p><label>P <select data-loesung="A"></select></label></section>
<section data-aufgabe="b" data-typ="markieren"><p class="frage">x</p><p data-text>Das ist <b data-richtig>gut</b> so.</p></section>`);
  assert.throws(() => aendern(html, 0, (w, l) => { w[name(l, 'Auswahl (mit | trennen)')] = 'B|C'; }), /«A» steht nicht in der Auswahl/);
  assert.match(aendern(html, 0, (w, l) => { w[name(l, 'Auswahl (mit | trennen)')] = 'B|C'; w[name(l, 'Richtige Auswahl')] = 'C'; }).text, /data-loesung="C"/);
  assert.equal(blockLesen(html, 1).felder[1].wert, 'Das ist *gut* so.'); assert.match(aendern(html, 1, w => { w[1] = '*Dies* ist *sehr gut* <'; }).text, /<p data-text><b data-richtig>Dies<\/b> ist <b data-richtig>sehr gut<\/b> &lt;<\/p>/);
  assert.throws(() => aendern(html, 1, w => { w[1] = 'ohne'; }), /Stern/); assert.throws(() => aendern(html, 1, w => { w[1] = '*eins'; }), /Stern/);
});
