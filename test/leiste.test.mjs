import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { bausteinAendern, bausteinLesen } from '../lib/bearbeiten.mjs';
import { browserStarten } from '../lib/browser.mjs';
import { pdfVorbereiten } from '../lib/einheit.mjs';
import { bloeckeZaehlen, stelleFinden } from '../lib/kommentare.mjs';
import { befehl, chatErkennen, NACHRICHT } from '../lib/wecken.mjs';
import { werkstattStarten } from '../lib/werkstatt.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), beispiel = n => join(WURZEL, 'einheiten', n, `${n}.yaml`);
const lesen = n => readFileSync(beispiel(n), 'utf8'), kosten = lesen('kostenbeteiligung'), basis = dirname(beispiel('kostenbeteiligung'));
let tmp, datei, w, b, p, geweckt = [], weckenGeht = true;
const bis = async (tun, was, ms = 25000) => { const t = Date.now(); for (;;) { const r = await tun().catch(() => false); if (r) return r; if (Date.now() - t > ms) assert.fail(`nicht eingetroffen: ${was}`); await new Promise(o => setTimeout(o, 60)); } };
const buch = async () => { for (const f of p.frames().reverse()) if (await f.locator('.h5p-interactive-book-chapter').count().catch(() => 0)) return f; return null; };
const ruf = async (name, o = {}) => { const r = await fetch(`${w.adresse}${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }); return { status: r.status, ...await r.json() }; };
const warten = () => { const k = spawn(process.execPath, [join(WURZEL, 'bin', 'warten.mjs'), new URL(w.adresse).port]); let t = ''; k.stdout.on('data', d => { t += d; }); return { ende: new Promise(o => k.on('exit', code => o({ code, text: t }))) }; };
const aktuell = () => bis(async () => w.zustand().stand === 'aktuell' && await p.locator('main iframe').count() === 1 && await p.locator('#stand[data-s=aktuell]').count(), 'Vorschau aktuell');

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'h5p-leiste-')); cpSync(basis, tmp, { recursive: true }); datei = join(tmp, 'kostenbeteiligung.yaml');
  w = await werkstattStarten(datei, { takt: 100, wecken: async c => { geweckt.push(c); return weckenGeht; } });
  b = await browserStarten(); p = await b.newPage({ viewport: { width: 1300, height: 900 } }); p.on('pageerror', x => { throw x; });
  await p.goto(w.adresse); await aktuell();
});
after(async () => { await b?.close(); w?.schliessen(); if (tmp) rmSync(tmp, { recursive: true, force: true }); });

test('Block im Player führt zum richtigen Baustein, auch wenn einer mehrere Blöcke ergibt', async () => {
  const e = parse(lesen('alle-bausteine')); await pdfVorbereiten(e, dirname(beispiel('alle-bausteine'))); const z = bloeckeZaehlen(e, beispiel('alle-bausteine')), v = e.kapitel[3].bausteine.findIndex(x => x.art === 'zuordnen');
  assert.equal(z[1].reduce((x, y) => x + y), 24); assert.equal(z[3].reduce((x, y) => x + y), 13);
  assert.equal(stelleFinden(e, z, { kapitel: 3, block: v + 1 }).baustein, v); assert.equal(stelleFinden(e, z, { kapitel: 3, block: v + 2 }).baustein, v + 1);
  assert.equal(stelleFinden(e, z, {}).text, 'Ganze Einheit'); assert.match(stelleFinden(e, z, { kapitel: 6, block: -1 }).text, /Zusammenfassung/);
});

test('jedes Textfeld der Beispiele lässt sich einzeln ändern, der Rest der Datei bleibt Zeichen für Zeichen', () => {
  let n = 0;
  for (const name of ['kostenbeteiligung', 'alle-bausteine', 'hitzefrei']) {
    const t = lesen(name), e = parse(t);
    for (const [kapitel, k] of e.kapitel.entries()) for (const [baustein, bs] of k.bausteine.entries()) {
      const l = bausteinLesen(t, { kapitel, baustein }), feld = ['frage', 'html', 'auftrag', 'titel'].find(f => typeof bs[f] === 'string'); if (!feld) continue;
      const wert = structuredClone(l.wert); wert[feld] += ' Neu: «a», "b" # c';
      const r = bausteinAendern(t, { kapitel, baustein, wert, summe: l.summe }, dirname(beispiel(name))); n++;
      assert.deepEqual(parse(r.text).kapitel[kapitel].bausteine[baustein], wert); assert.equal(r.aenderungen.length, 1);
      const alt = t.split('\n'), neu = r.text.split('\n'); if (alt.length === neu.length) assert.equal(alt.filter((z, i) => z !== neu[i]).length, 1, `${name} ${kapitel}.${baustein}`);
    }
  }
  assert.ok(n > 40, String(n));
});

test('Fragen ändern, ergänzen, entfernen; Kommentare in der Datei bleiben', () => {
  const ziel = { kapitel: 2, baustein: 0 }, l = bausteinLesen(kosten, ziel), aendern = f => { const wert = structuredClone(l.wert); f(wert); return bausteinAendern(kosten, { ...ziel, wert, summe: l.summe }, basis); };
  assert.equal(l.vorlagen.fragen.length, 2);
  const r = aendern(x => { x.fragen[0].frage = 'Neu?'; x.fragen.splice(1, 1); x.fragen.push({ titel: 'T', aussage: 'A', wahr: false, erklaerung: 'E' }); }), f = parse(r.text).kapitel[2].bausteine[0].fragen;
  assert.equal(f.length, 6); assert.equal(f[0].frage, 'Neu?'); assert.equal(f[5].aussage, 'A'); assert.match(r.text, /^# Beispiel ohne Beitrag/);
  assert.throws(() => aendern(x => { x.fragen[0].richtig = ' '; }), /leer/); assert.throws(() => aendern(x => { x.fragen[1].falsch.pop(); }), /zwei Antworten/);
  assert.throws(() => aendern(x => { x.art = 'text'; }), /nicht ändern/); assert.throws(() => aendern(x => { x.neu = 'x'; }), /andere Felder/); assert.throws(() => aendern(x => { x.fragen.push({ boese: 1 }); }), /unbekannte Form/);
  assert.throws(() => aendern(x => { x.fragen[0].frage = 'Straße?'; }), /./); assert.throws(() => bausteinAendern(kosten, { ...ziel, wert: l.wert, summe: 'x' }, basis), /inzwischen geändert/);
  const t = bausteinLesen(kosten, {}); t.wert.kapitel[1] = 'Zwei Schritte'; assert.equal(parse(bausteinAendern(kosten, { wert: t.wert, summe: t.summe }, basis).text).kapitel[1].titel, 'Zwei Schritte');
});

test('Programm erkennen und Weckbefehl: nur geprüfte Kennungen kommen in die Shell', () => {
  assert.equal(chatErkennen('claude-code').art, 'hintergrund'); assert.equal(chatErkennen('test').art, 'keine');
  const cx = chatErkennen('codex-mcp-client', { threadId: '019a-bcde-1234' }); assert.equal(befehl(cx), `codex queue --thread 019a-bcde-1234 --message "${NACHRICHT}"`);
  assert.equal(chatErkennen('codex-mcp-client', { threadId: 'x" & calc & "' }).art, 'keine'); assert.equal(chatErkennen('x', { 'ai.opencode/sessionID': 'ses_1;rm -rf /' }).art, 'keine');
  const oc = chatErkennen('opencode', { 'ai.opencode/sessionID': 'ses_12345678' }); assert.match(befehl(oc, false), /^opencode api post \/api\/session\/ses_12345678\/prompt --data '\{"text":"/); assert.doesNotMatch(NACHRICHT, /["'%$`&|<>^!\\]/);
});

test('markieren, sammeln, senden: weckt den wartenden Chat, Antwort erscheint, halber Text überlebt die neue Vorschau', async () => {
  const wach = warten(); await bis(async () => /wartet auf Kommentare/.test(await p.locator('#wach').innerText()), 'Chat wartet');
  await p.click('#mk'); const f = await buch(), z = f.locator('.h5p-interactive-book-chapter:visible p').first(), k = await z.boundingBox();
  await p.mouse.move(k.x + 1, k.y + 8); await p.mouse.down(); await p.mouse.move(k.x + 160, k.y + 8, { steps: 6 }); await p.mouse.up();
  await p.waitForSelector('#kform:not([hidden])'); assert.match(await p.innerText('#kzitat'), /dieser Einheit/); await p.fill('#ktext', 'Bitte einfacher'); await p.click('#sammeln');
  await bis(async () => /K1 gesammelt/.test(await p.innerText('#kliste')), 'gesammelt'); assert.equal(w.abholen().length, 0);
  await p.click('#liste summary'); await p.selectOption('#ort', '[]'); await p.click('#okomm'); await p.fill('#ktext', 'Insgesamt kürzer'); await p.click('#kform [type=submit]');
  const r = await wach.ende; assert.equal(r.code, 0); assert.match(r.text, /kommentare_abholen/); assert.doesNotMatch(r.text, /kürzer/);
  await p.click('#alle'); const l = await bis(async () => { const x = w.abholen(); return x.length === 2 && x; }, 'beide geholt');
  assert.equal(l[0].ort.feld, 'kapitel.0.bausteine.0.text'); assert.equal(l[1].ort.text, 'Ganze Einheit'); await bis(async () => /arbeitet daran/.test(await p.innerText('#wach')), 'arbeitet');
  await p.click('#okomm'); await p.fill('#ktext', 'halber Text');
  writeFileSync(datei, readFileSync(datei, 'utf8').replace('In dieser Einheit geht es', 'Hier geht es')); assert.equal(w.beantworten('K1', 'erledigt', 'Satz gekürzt.'), 1); w.beantworten('K2', 'rueckfrage', 'Welche Kapitel?');
  await bis(async () => (await (await buch()).locator('.h5p-interactive-book-chapter:visible').innerText()).includes('Hier geht es'), 'Änderung sichtbar'); assert.equal(await p.inputValue('#ktext'), 'halber Text'); await p.click('#kweg');
  await p.click('[aria-label="Passt: K1"]'); await bis(async () => !/K1/.test(await p.innerText('#kliste')), 'K1 weg'); await p.click('[aria-label="Antworten: K2"]'); await p.fill('#ktext', 'Kapitel 2'); await p.click('#kform [type=submit]');
  await bis(async () => /K2 gesendet[\s\S]*Welche Kapitel[\s\S]*Kapitel 2/.test(await p.innerText('#kliste')), 'Antwort gesendet'); assert.match(await p.innerText('#wach'), /Kommentare holen/);
  // Wer erst danach zu warten beginnt, bekommt sofort Bescheid.
  assert.equal((await warten().ende).code, 0); w.abholen(); w.beantworten('K2', 'erledigt', 'Gut.'); assert.ok(existsSync(join(tmp, 'kostenbeteiligung.kommentare.json')));
});

test('Codex und OpenCode: eine Nachricht pro Runde; geht sie nicht, sagt es die Leiste', async () => {
  w.chatSetzen({ art: 'codex', sitzung: '12345678' }); await ruf('kommentar', { text: 'eins', senden: true, stelle: {} }); await ruf('kommentar', { text: 'zwei', senden: true, stelle: {} });
  assert.deepEqual(geweckt, [{ art: 'codex', sitzung: '12345678' }]); assert.equal(w.zustand().chat, 'geweckt'); for (const k of w.abholen()) w.beantworten(k.id, 'erledigt', 'ok');
  weckenGeht = false; await ruf('kommentar', { text: 'drei', senden: true, stelle: {} }); await bis(async () => /Kommentare holen/.test(await p.innerText('#wach')), 'Hinweis'); assert.equal(geweckt.length, 2);
  for (const k of w.abholen()) w.beantworten(k.id, 'erledigt', 'ok'); w.chatSetzen({ art: 'keine' });
});

test('bearbeiten: Frage anklicken, ändern, Fehler in Klartext, speichern, gegenlesen, rückgängig', async () => {
  await aktuell(); const vor = readFileSync(datei, 'utf8'); await (await buch()).evaluate(() => document.querySelectorAll('.h5p-interactive-book-navigation-chapter-button')[2].click()); await p.waitForTimeout(500);
  await p.click('#be'); const f = await buch(), q = f.locator('.h5p-interactive-book-chapter:visible .question-container:visible .h5p-question-introduction, .h5p-interactive-book-chapter:visible .h5p-question-introduction:visible').first(); const text = (await q.innerText()).trim(); await q.click();
  await p.waitForSelector('#bform:not([hidden])'); assert.match(await p.innerText('#bort'), /Kapitel 3.*fragenset/); assert.equal(await p.locator('#bfelder details[open]').count(), 1);
  const feld = p.locator('#bfelder details[open] textarea').nth(1); assert.equal(await feld.inputValue(), text); await feld.fill(' '); await p.click('#bform [type=submit]'); await bis(async () => /leer/.test(await p.innerText('#bfehler')), 'Fehler'); assert.equal(readFileSync(datei, 'utf8'), vor);
  await feld.fill('Eine neue Frage?'); await p.click('#bform [type=submit]'); await bis(async () => readFileSync(datei, 'utf8').includes('Eine neue Frage?'), 'gespeichert'); await p.waitForSelector('#danach:not([hidden])');
  await p.click('#gegen'); await bis(async () => w.zustand().kommentare.some(k => /gegenlesen[\s\S]*Eine neue Frage/.test(k.verlauf[0].text)), 'gegenlesen'); for (const k of w.abholen()) w.beantworten(k.id, 'erledigt', 'Passt.');
  assert.equal((await ruf('rueckgaengig')).status, 200); assert.equal(readFileSync(datei, 'utf8'), vor); assert.equal((await ruf('rueckgaengig')).status, 409);
});

test('bearbeiten: Text mit Auszeichnung, Karte dazu und weg; ungeänderte Felder bleiben genau gleich', async () => {
  await aktuell(); if (!await p.locator('#liste[open]').count()) await p.click('#liste summary');
  const vor = parse(readFileSync(datei, 'utf8')); await p.selectOption('#ort', '[1,0]'); await p.click('#obearb'); const r = p.locator('#bfelder .reich').first(); await r.waitFor();
  await r.evaluate(x => { x.querySelector('p').append(' Zusatz <b>'); x.dispatchEvent(new Event('input')); }); await p.click('#bform [type=submit]');
  await bis(async () => parse(readFileSync(datei, 'utf8')).kapitel[1].bausteine[0].html === vor.kapitel[1].bausteine[0].html.replace('</p>', ' Zusatz &lt;b&gt;</p>'), 'nur der Zusatz ist neu');
  await aktuell(); await p.selectOption('#ort', '[1,2]'); await p.click('#obearb'); await p.getByRole('button', { name: '+ Karte' }).click(); const neu = p.locator('#bfelder details.eintrag').last().locator('textarea'); for (const [i, t] of ['Police', 'der Vertrag', ''].entries()) await neu.nth(i).fill(t);
  await p.locator('#bfelder details.eintrag summary').first().click(); await p.getByRole('button', { name: 'Karte 1 entfernen' }).click(); await p.click('#bform [type=submit]');
  await bis(async () => { const k = parse(readFileSync(datei, 'utf8')).kapitel[1].bausteine[2].karten; return k.length === 4 && k[0].vorne === 'Franchise' && k[3].vorne === 'Police'; }, 'Karten');
  await aktuell(); assert.deepEqual(w.zustand().fehler, []);
  if (process.env.BILD) { await p.selectOption('#ort', '[2,0]'); await p.click('#obearb'); await p.locator('#bfelder summary').nth(1).click(); await p.screenshot({ path: `${process.env.BILD}/a.png` }); await p.setViewportSize({ width: 390, height: 800 }); await p.screenshot({ path: `${process.env.BILD}/b.png` }); }
});

test('fremde Seiten lösen nichts aus, auch kein Warten', async () => {
  for (const n of ['warten', 'bearbeiten', 'kommentar']) { assert.equal((await fetch(`${w.adresse}${n}`, { method: 'POST', body: '{}', headers: { 'content-type': 'text/plain' } })).status, 415); assert.equal((await fetch(`${w.adresse}${n}`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:1' } })).status, 403); assert.equal((await fetch(`${w.adresse}${n}`)).status, 404); }
  assert.equal((await ruf('oeffnen', { kapitel: 9 })).status, 409);
});
