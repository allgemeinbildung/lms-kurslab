import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserStarten } from '../lib/browser.mjs';
import { kursDateien } from '../lib/kurs.mjs';
import { kursWerkstattStarten } from '../lib/kurs-werkstatt.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), MUSTER = join(WURZEL, 'kurse', 'musterkurs');
let tmp, w, b, p;
const lies = n => readFileSync(join(tmp, n), 'utf8'), bis = async (tun, was, ms = 15000) => { const t = Date.now(); for (;;) { const r = await Promise.resolve().then(tun).catch(() => false); if (r) return r; if (Date.now() - t > ms) assert.fail(`nicht eingetroffen: ${was}`); await new Promise(o => setTimeout(o, 50)); } };
const rahmen = () => p.frames().find(f => f.url().includes('/k/')), ruf = async (name, o = {}, kopf = {}) => { const r = await fetch(`${w.adresse}${name}`, { method: 'POST', headers: { 'content-type': 'application/json', ...kopf }, body: JSON.stringify(o) }); return { status: r.status, ...await r.json() }; };
const steht = text => bis(async () => (await rahmen().locator('body').innerText()).includes(text), text);

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-kw-')); for (const n of readdirSync(MUSTER)) if (/\.(html|js|yaml)$/.test(n)) copyFileSync(join(MUSTER, n), join(tmp, n));
  w = await kursWerkstattStarten(join(tmp, 'kurs.yaml'), { takt: 80 }); b = await browserStarten(); p = await b.newPage({ viewport: { width: 1300, height: 900 } }); p.setDefaultTimeout(8000); p.on('pageerror', x => { throw x; });
  await p.goto(w.adresse); await p.waitForFunction(() => window.probe?.bereit); await p.waitForSelector('#mk');
});
after(async () => { await b?.close(); w?.schliessen(); if (tmp) rmSync(tmp, { recursive: true, force: true }); });

test('markieren: weckt den Chat, nennt Datei und Zeile; die Übung löst der Klick nicht aus; Antwort und neue Fassung erscheinen', async () => {
  const kind = spawn(process.execPath, [join(WURZEL, 'bin', 'warten.mjs'), new URL(w.adresse).port]); let aus = ''; kind.stdout.on('data', d => { aus += d; }); const ende = new Promise(o => kind.on('exit', o));
  await bis(async () => /wartet auf Kommentare/.test(await p.innerText('#wach')), 'Chat wartet');
  await p.click('#mk'); await rahmen().getByRole('button', { name: 'Sofort zum Chef' }).click(); await p.waitForSelector('#kform:not([hidden])');
  assert.ok(await rahmen().getByText('Was soll sie zuerst tun?').isVisible()); assert.match(await p.innerText('#kzitat'), /Sofort zum Chef/); assert.match(await p.innerText('#kort'), /Lektion 1: Einstieg/);
  await p.fill('#ktext', 'Freundlicher'); await p.click('#kform [type=submit]'); assert.equal(await ende, 0); assert.match(aus, /kommentare_abholen[\s\S]*Kurs: .*kurs\.yaml/);
  const [k] = w.abholen(); assert.match(k.ort.text, /^01-einstieg\.html, Zeile \d+: Knopf «Sofort zum Chef/); assert.ok(lies('01-einstieg.html').split('\n')[Number(/Zeile (\d+)/.exec(k.ort.text)[1]) - 1].includes('Sofort zum Chef'));
  await p.click('#liste summary'); await p.selectOption('#ort', '[]'); await p.click('#okomm'); await p.fill('#ktext', 'halber Text');
  writeFileSync(join(tmp, '01-einstieg.html'), lies('01-einstieg.html').replace('Sofort zum Chef gehen', 'Den Chef fragen')); assert.equal(w.beantworten('K1', 'erledigt', 'Milder formuliert.'), 0);
  await steht('Den Chef fragen'); await bis(async () => /K1 erledigt[\s\S]*Milder/.test(await p.innerText('#kliste')), 'Antwort'); assert.equal(await p.inputValue('#ktext'), 'halber Text'); await p.click('#kweg'); await p.click('[aria-label="Passt: K1"]');
  assert.ok(existsSync(join(tmp, 'kurs.kommentare.json'))); assert.ok(!kursDateien(tmp).some(d => /kommentare/.test(d.name)), 'Kommentare gehen nie ins Paket');
});

test('bearbeiten: Aufgabe anklicken, Fehler in Klartext, speichern, gegenlesen, rückgängig; Seite und Antworten bleiben', async () => {
  await p.locator('#lektionen button').nth(1).click(); await bis(() => rahmen().url().includes('02-'), 'Lektion 2'); await rahmen().getByRole('button', { name: 'Üben' }).click();
  await rahmen().locator('[data-aufgabe=zu] select').first().selectOption('Alter'); await rahmen().locator('[data-aufgabe=zu] .kk-pruefen').click(); const vor = lies('02-abzuege.html');
  await p.click('#be'); await rahmen().getByText('Ergänzen Sie den Satz.').click(); await p.waitForSelector('#bform:not([hidden])'); assert.match(await p.innerText('#bort'), /Abzüge verstehen: Aufgabe «text»/);
  const feld = n => p.locator('#bfelder').getByLabel(n, { exact: true }); assert.equal(await feld('Frage').inputValue(), 'Ergänzen Sie den Satz.');
  await feld('Frage').fill(' '); await p.click('#bform [type=submit]'); await bis(async () => /leer/.test(await p.innerText('#bfehler')), 'leer'); await feld('Frage').fill('Straße?'); await p.click('#bform [type=submit]'); await bis(async () => /Eszett/.test(await p.innerText('#bfehler')), 'Eszett'); assert.equal(lies('02-abzuege.html'), vor);
  await feld('Frage').fill('Was fehlt <hier>?'); await p.click('#bform [type=submit]'); await steht('Was fehlt <hier>?'); assert.equal(lies('02-abzuege.html'), vor.replace('Ergänzen Sie den Satz.', 'Was fehlt &lt;hier&gt;?'));
  assert.equal(await rahmen().getByRole('button', { name: 'Üben' }).getAttribute('aria-current'), 'page'); assert.equal(await rahmen().locator('[data-aufgabe=zu] select').first().inputValue(), 'Alter');
  await p.click('#gegen'); await bis(() => w.zustand().kommentare.some(k => /gegenlesen[\s\S]*Was fehlt/.test(k.verlauf[0].text) && /02-abzuege/.test(k.ort.text)), 'gegenlesen'); for (const k of w.abholen()) w.beantworten(k.id, 'erledigt', 'ok');
  assert.equal((await ruf('rueckgaengig')).status, 200); assert.equal(lies('02-abzuege.html'), vor); await steht('Ergänzen Sie den Satz.');
});

test('Titel ändern, ganze Karten aus der Liste bearbeiten, Stand im Browser veraltet', async () => {
  await p.selectOption('#ort', '[]'); await p.click('#obearb'); await p.getByLabel('Titel von Lektion 1').fill('Los: geht’s'); await p.click('#bform [type=submit]'); await bis(async () => (await p.innerText('#lektionen')).includes('Los: geht’s'), 'neuer Titel'); assert.match(lies('kurs.yaml'), /freitext_punkte: 1/);
  const wahl = await p.locator('#ort option', { hasText: 'Lernkarten' }).getAttribute('value'); await p.selectOption('#ort', wahl); await p.click('#obearb'); const reich = p.locator('#bfelder .reich').first(); await reich.waitFor(); assert.equal(await p.locator('#bfelder .reich').count(), 3); assert.equal(await p.locator('#bfelder button', { hasText: 'Liste' }).count(), 0); await p.click('#bweg');
  const s = { kapitel: 0, baustein: 0 }, a = await ruf('oeffnen', s); assert.equal((await ruf('bearbeiten', { ...s, summe: 'alt', wert: a.felder.map(f => f.wert) })).status, 409); assert.equal((await ruf('oeffnen', { kapitel: 9, baustein: 0 })).status, 409);
});

test('SCORM-Knopf baut das Paket ohne Nummern und Kommentare; danach veraltet', async () => {
  await p.click('#speichern'); await p.waitForSelector('#paket[data-ok=true]', { timeout: 60000 }); const a = w.zustand().auftrag; assert.ok(existsSync(a.paket), a.zeilen.join('\n')); assert.equal((await fetch(`${w.adresse}paket`)).status, 200);
  const { zipLesen } = await import('../lib/kurs.mjs'), z = await zipLesen(readFileSync(a.paket)); assert.ok(![...z.keys()].some(n => /kommentar/.test(n))); assert.doesNotMatch(z.get('01-einstieg.html').toString(), /data-kk-block|kurslab-fassung/);
  writeFileSync(join(tmp, '01-einstieg.html'), `${lies('01-einstieg.html')}\n`); await bis(async () => /seither geändert/.test(await p.innerText('#paket')), 'veraltet');
  if (process.env.BILD) { await p.selectOption('#ort', '[1,1]'); await p.click('#obearb'); await p.screenshot({ path: `${process.env.BILD}/a.png` }); await p.setViewportSize({ width: 390, height: 800 }); await p.screenshot({ path: `${process.env.BILD}/b.png` }); }
});

test('fremde Seiten lösen nichts aus', async () => {
  assert.equal((await ruf('kommentar', { text: 'x' }, { origin: 'https://example.org' })).status, 403); assert.equal((await fetch(`${w.adresse}bearbeiten`, { method: 'POST', body: '{}', headers: { 'content-type': 'text/plain' } })).status, 415); assert.equal((await fetch(`${w.adresse}k/kurs.kommentare.json`)).status, 404);
});

test('Layout umschalten: steht in kurs.yaml, gilt in der Vorschau, rückgängig', async () => {
  await p.selectOption('#layout', 'randspalte'); await bis(async () => await rahmen().evaluate(() => document.documentElement.dataset.layout) === 'randspalte', 'Layout'); assert.match(lies('kurs.yaml'), /^layout: randspalte$/m);
  assert.equal((await ruf('layout', { name: '../x' })).status, 409); assert.equal((await ruf('rueckgaengig')).status, 200); await bis(async () => await p.inputValue('#layout') === '', 'Grundstil'); assert.doesNotMatch(lies('kurs.yaml'), /layout/);
});
