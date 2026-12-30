import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserStarten } from '../lib/browser.mjs';
import { werkstattStarten } from '../lib/werkstatt.mjs';
import { stelle } from '../lib/vorschau.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAMEN = ['Anfang', 'Schema', 'Schluss'];
const einheit = (wort, mehr = '') => `titel: Probe\nkapitel:\n${NAMEN.map((n, i) => `  - titel: ${n}\n    bausteine:\n      - { art: text, html: "<p>${wort} ${i + 1}</p>${'<p>Zeile</p>'.repeat(60)}" }\n${i === 1 ? '      - { art: bild, bild: medien/s.svg, alt: Schema, lizenz: CC0, urheber: X, quelle: eigene Darstellung }\n' : ''}`).join('')}${mehr}`;
let tmp, datei, w, b, p, gebaut = [], freigeben;

const buch = async () => { for (const f of p.frames()) if (f.url().includes('/player/') || f.parentFrame()) if (await f.locator('.h5p-interactive-book-chapter').count().catch(() => 0)) return f; return null; };
const bis = async (tun, was, ms = 25000) => { const t = Date.now(); for (;;) { const r = await tun().catch(() => false); if (r) return r; if (Date.now() - t > ms) assert.fail(`nicht eingetroffen: ${was}`); await new Promise(o => setTimeout(o, 60)); } };
const sichtbar = async wort => { const f = await buch(); return f && (await f.locator('.h5p-interactive-book-chapter:visible').innerText()).includes(wort); };
const anfrage = (pfad, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, nein) => { const u = new URL(w.adresse); const r = request({ host: '127.0.0.1', port: u.port, path: pfad, method, headers }, a => { let t = ''; a.on('data', d => { t += d; }); a.on('end', () => ok({ status: a.statusCode, text: t })); }); r.on('error', nein); r.end(body); });

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'h5p-werkstatt-')); mkdirSync(join(tmp, 'medien')); datei = join(tmp, 'probe.yaml');
  cpSync(join(WURZEL, 'einheiten', 'alle-bausteine', 'medien', 'rechnung.svg'), join(tmp, 'medien', 's.svg')); writeFileSync(datei, einheit('Alpha'));
  w = await werkstattStarten(datei, { takt: 100, bau: async (d, { ziele, melde }) => { gebaut.push(ziele); melde('ok      Bau: ok'); await new Promise(o => { freigeben = o; }); return { ok: true, ziel: tmp, pakete: { scorm: datei } }; } });
  b = await browserStarten(); p = await b.newPage({ viewport: { width: 1100, height: 900 } });
});
after(async () => { freigeben?.(); await b?.close(); w?.schliessen(); if (tmp) rmSync(tmp, { recursive: true, force: true }); });

test('Vorschau erscheint, folgt der Datei und bleibt im Kapitel', async () => {
  await p.goto(w.adresse); await bis(() => sichtbar('Alpha 1'), 'erste Vorschau');
  await (await buch()).evaluate(() => document.querySelectorAll('.h5p-interactive-book-navigation-chapter-button')[1].click()); await bis(() => sichtbar('Alpha 2'), 'Kapitel 2');
  assert.ok(await (await buch()).locator('.h5p-image img').first().evaluate(i => i.naturalWidth > 1000), 'SVG als PNG sichtbar');
  await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('main iframe').contentWindow.scrollTo(0, 400));
  const t = Date.now(); writeFileSync(datei, einheit('Beta')); await bis(() => sichtbar('Beta 2'), 'Änderung im selben Kapitel'); console.error(`Änderung sichtbar nach ${Date.now() - t} ms`);
  await bis(async () => await p.locator('main iframe').count() === 1, 'alte Fassung entfernt');
  assert.equal(await p.evaluate(() => document.querySelector('main iframe').contentWindow.scrollY), 400);
});

test('Fehler in Klartext, die letzte gute Fassung bleibt; danach geht es weiter', async () => {
  writeFileSync(datei, einheit('Gamma', '      - { art: quiz }\n'));
  await bis(async () => /Kapitel 3 «Schluss», Baustein 2/.test(await p.locator('#fehler').innerText()), 'Fehler mit Stelle'); assert.ok(await sichtbar('Beta 2'));
  assert.ok(await p.locator('[data-format=scorm]').isDisabled());
  writeFileSync(datei, 'titel: "Probe\nkapitel: ['); await bis(async () => /nicht lesbar/.test(await p.locator('#fehler').innerText()), 'YAML-Fehler');
  writeFileSync(datei, einheit('Delta')); await bis(() => sichtbar('Delta 2'), 'nach dem Fehler'); assert.ok(await p.locator('#fehler').isHidden());
});

test('auch ein geändertes Bild löst eine neue Vorschau aus', async () => {
  const vor = w.zustand().fassung, s = join(tmp, 'medien', 's.svg'); writeFileSync(s, readFileSync(s, 'utf8').replace('2000 Franken', '2001 Franken'));
  await bis(async () => w.zustand().fassung > vor && w.zustand().stand === 'aktuell', 'neue Fassung');
});

test('Knopf speichert, meldet den Stand und merkt, wenn das Paket veraltet ist', async () => {
  await bis(async () => p.locator('[data-format=scorm]').isEnabled(), 'Knopf bereit'); await p.locator('[data-format=scorm]').click();
  await bis(async () => freigeben, 'Bau gestartet'); await bis(() => p.locator('[data-format=scorm]').isDisabled(), 'Knopf gesperrt'); assert.throws(() => w.speichern('h5p'), /schon ein Paket/); freigeben();
  await bis(async () => /gespeichert und geprüft/.test(await p.locator('#paket').innerText()), 'fertig'); assert.deepEqual(gebaut, [['scorm']]);
  assert.match(await p.locator('#paket').innerText(), /maximale Punktzahl 100, Punkte zum Bestehen 60/); assert.equal((await anfrage('/datei')).status, 200);
  writeFileSync(datei, einheit('Epsilon')); await bis(async () => /enthält die Änderungen noch nicht/.test(await p.locator('#paket').innerText()), 'veraltet');
});

test('Stelle eines Befunds in Worten', () => {
  const e = { kapitel: [{ titel: 'A', bausteine: [{ art: 'fragenset' }] }] };
  assert.equal(stelle(e, 'params.chapters[0].params.content[0].content.params.questions[2].params.answers[0]'), 'Kapitel 1 «A», Frage 3');
  assert.equal(stelle(e, 'kapitel.0.bausteine.0.fragen'), 'Kapitel 1 «A», Baustein 1 (fragenset), «fragen»'); assert.equal(stelle(null, 'titel'), 'titel');
});

test('nur die eigene Seite darf etwas auslösen', async () => {
  const u = new URL(w.adresse), body = '{"format":"scorm"}', json = { 'content-type': 'application/json' };
  assert.equal((await anfrage('/', { headers: { host: 'boese.example' } })).status, 403);
  assert.equal((await anfrage('/speichern', { method: 'POST', body, headers: { ...json, origin: 'https://boese.example' } })).status, 403);
  assert.equal((await anfrage('/speichern', { method: 'POST', body, headers: { ...json, origin: 'http://127.0.0.1:1' } })).status, 403);
  assert.equal((await anfrage('/speichern', { method: 'POST', body, headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await anfrage('/speichern', { method: 'POST', body: '{"format":"constructor"}', headers: { ...json, origin: u.origin } })).status, 409);
  assert.equal((await anfrage('/player/..%2f..%2fpackage.json')).status, 404); assert.equal((await anfrage('/%E0%A4%A')).status, 400); assert.equal(gebaut.length, 1);
});
