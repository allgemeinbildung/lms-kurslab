import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
let tmp, kind, puffer = '', nextId = 1;
const wartend = new Map();

function senden(msg) { kind.stdin.write(JSON.stringify(msg) + '\n'); }
function anfrage(method, params) {
  const id = nextId++;
  return new Promise((ok, nein) => {
    wartend.set(id, { ok, nein });
    senden({ jsonrpc: '2.0', id, method, params });
  });
}
const aufruf = async (name, args) => (await anfrage('tools/call', { name, arguments: args })).result;

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-mcp-'));
  kind = spawn(process.execPath, [join(WURZEL, 'bin', 'lms-kurslab-mcp.mjs'), '--ausgabe', tmp, '--quellen', join(WURZEL, 'test', 'fixtures'), '--arbeitsordner', tmp, '--ohne-browser'], { stdio: ['pipe', 'pipe', 'pipe'] });
  kind.stderr.on('data', () => {});
  kind.stdout.on('data', d => {
    puffer += d;
    let i;
    while ((i = puffer.indexOf('\n')) >= 0) {
      const zeile = puffer.slice(0, i).trim();
      puffer = puffer.slice(i + 1);
      if (!zeile) continue;
      const m = JSON.parse(zeile);
      if (m.id !== undefined && wartend.has(m.id)) { wartend.get(m.id).ok(m); wartend.delete(m.id); }
    }
  });
  const init = await anfrage('initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' },
  });
  assert.ok(init.result.serverInfo);
  senden({ jsonrpc: '2.0', method: 'notifications/initialized' });
});

after(() => {
  kind?.stdin.end();
  kind?.kill();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

test('tools/list: Werkzeuge für Quellen und Einheiten', async () => {
  const r = await anfrage('tools/list', {});
  const namen = r.result.tools.map(t => t.name).sort();
  assert.deepEqual(namen, ['bauen', 'bausteine', 'bild_laden', 'bild_suchen', 'datei_uebernehmen', 'einheit_aendern', 'einheit_anlegen', 'einheit_lesen', 'einheit_pruefen', 'einheit_schreiben', 'film_ansehen', 'format_pruefen', 'formate', 'kommentar_beantworten', 'kommentare_abholen', 'kurs_anlegen', 'kurs_ansehen', 'kurs_auffrischen', 'kurs_datei_lesen', 'kurs_datei_schreiben', 'kurs_pruefen', 'kurs_rezept_speichern', 'kurs_rezepte', 'kurs_speichern', 'kurs_stand', 'layouts', 'paket_speichern', 'paket_stand', 'pdf_lesen', 'profil', 'pruefen', 'rezept_speichern', 'rezepte', 'sammlung', 'sammlung_schreiben', 'steckbrief', 'svg_schreiben', 'vorgaben', 'vorschlag', 'werkstatt_oeffnen'].map(n => `kurslab_${n}`));
  for (const t of r.result.tools) console.error(`${t.name}: ${t.description}`);
});

test('vorgaben ohne Zweck: Liste', async () => {
  const r = await aufruf('kurslab_vorgaben', {});
  assert.ok(!r.isError);
  assert.match(r.content[0].text, /verstaendnis-pruefen/);
});

test('vorgaben mit Zweck: allgemein und Zweckdatei', async () => {
  const r = await aufruf('kurslab_vorgaben', { zweck: 'zusammenfassen' });
  assert.ok(!r.isError);
  assert.match(r.content[0].text, /Allgemein/);
  assert.match(r.content[0].text, /Zusammenfassen/);
  const falsch = await aufruf('kurslab_vorgaben', { zweck: 'gibtsnicht' });
  assert.equal(falsch.isError, true);
});

test('pruefen: Quelle mit Fehler (poolSize, Eszett)', async () => {
  const quelle = {
    type: 'H5P.QuestionSet', title: 'Test', language: 'de', license: 'CC BY-SA', licenseVersion: '4.0',
    authors: [{ name: 'X', role: 'Author' }], params: { poolSize: 3, intro: 'Grossßartig' },
  };
  const r = await aufruf('kurslab_pruefen', { quelle });
  assert.ok(!r.isError);
  assert.equal(r.structuredContent.ok, false);
  assert.ok(r.structuredContent.fehler.some(f => f.regel === 'poolsize'));
  assert.match(r.content[0].text, /\[poolsize\]/);
});

test('pruefen: Pfad ausserhalb wird abgelehnt', async () => {
  const r = await aufruf('kurslab_pruefen', { pfad: join(WURZEL, 'package.json') });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /ausserhalb/);
  const hoch = await aufruf('kurslab_pruefen', { pfad: '../package.json' });
  assert.equal(hoch.isError, true);
});

test('pruefen: weder quelle noch pfad ist ein Fehler', async () => {
  const r = await aufruf('kurslab_pruefen', {});
  assert.equal(r.isError, true);
});

test('bauen: test/fixtures/buch.json → ok, Dateien im Temp-Ordner', { timeout: 300000 }, async () => {
  const r = await aufruf('kurslab_bauen', { pfad: 'buch.json' });
  assert.ok(!r.isError, r.content[0].text);
  assert.equal(r.structuredContent.status, 'ok');
  const ziel = r.structuredContent.ziel;
  assert.ok(ziel.startsWith(tmp), ziel);
  assert.ok(existsSync(r.structuredContent.h5p));
  assert.ok(existsSync(r.structuredContent.scorm));
  assert.ok(readdirSync(tmp).length > 0);
});

test('Einheit: anlegen, schreiben, ändern, Werkstatt, Rezept; nur im Arbeitsordner', { timeout: 120000 }, async () => {
  const t = async (n, a) => { const r = await aufruf(`kurslab_${n}`, a); return { fehler: !!r.isError, text: r.content[0].text }; }, datei = 'einheiten/probe/probe.yaml';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 200"><rect width="800" height="200" fill="#cde"/><text x="20" y="100" font-size="40">Schema</text></svg>';
  assert.match((await t('bausteine', { art: ['bild', 'fragenset'] })).text, /svg[\s\S]*korrektur/); assert.ok((await t('bausteine', { art: ['toString'] })).fehler);
  let r = await t('einheit_anlegen', { datei, rezept: 'kurzeinheit-beitrag', ohne: ['audio'] }); assert.ok(!r.fehler, r.text); assert.match(r.text, /TODO/);
  assert.ok((await t('einheit_anlegen', { datei, rezept: 'kurzeinheit-beitrag' })).fehler);
  assert.match((await t('einheit_pruefen', { datei })).text, /Kapitel 1 «TODO|Kapitel 1 «Einstieg», Baustein 1 \(einfuehrung\)/); assert.ok((await t('paket_speichern', { datei })).fehler);
  assert.ok(!(await t('svg_schreiben', { datei, name: 'schema', svg })).fehler); assert.ok((await t('svg_schreiben', { datei, name: 'schema', svg })).fehler); assert.ok((await t('svg_schreiben', { datei, name: '../x', svg })).fehler);
  assert.match((await t('profil', {})).text, /fehlt noch/); assert.ok((await t('profil', { farbe: 'rot' })).fehler); assert.match((await t('profil', { autor: 'Vera Muster' })).text, /Vera Muster/);
  const inhalt = 'titel: Probe\nkapitel:\n  - titel: Eins\n    bausteine:\n      - { art: text, html: Hallo }\n      - { art: bild, bild: medien/schema.svg, alt: Schema, lizenz: CC0, urheber: X, quelle: eigene Darstellung }\n';
  r = await t('einheit_schreiben', { datei, inhalt }); assert.match(r.text, /Keine Fehler/);
  r = await t('werkstatt_oeffnen', { datei }); assert.match(r.text, /http:\/\/127\.0\.0\.1:\d+\/[\s\S]*Vorschau aktuell/); const adresse = /http\S+/.exec(r.text)[0];
  assert.equal(/http\S+/.exec((await t('werkstatt_oeffnen', { datei })).text)[0], adresse); assert.equal((await fetch(adresse)).status, 200);
  assert.match((await t('einheit_aendern', { datei, alt: 'Hallo', neu: 'Guten Tag' })).text, /Keine Fehler/); assert.ok((await t('einheit_aendern', { datei, alt: 'Hallo', neu: 'x' })).fehler);
  assert.match((await t('einheit_aendern', { datei, alt: 'titel: Probe', neu: 'titel: "Probe' })).text, /Nichts geschrieben/); assert.match(readFileSync(join(tmp, datei), 'utf8'), /Guten Tag/);
  writeFileSync(join(tmp, datei), inhalt.replace('Hallo', 'von Hand')); assert.match((await t('einheit_schreiben', { datei, inhalt })).text, /seither geändert/);
  await t('einheit_lesen', { datei }); assert.ok(!(await t('einheit_schreiben', { datei, inhalt })).fehler);
  assert.ok(!(await t('rezept_speichern', { datei, name: 'Mein Ablauf', zweck: 'Probe' })).fehler); assert.match((await t('rezepte', {})).text, /mein-ablauf \(eigenes\): Probe/);
  assert.ok((await t('rezept_speichern', { datei, name: 'kurzeinheit-beitrag', zweck: 'x' })).fehler);
  writeFileSync(join(tmp, 'rezepte', 'kaputt.yaml'), 'name: x'); assert.match((await t('rezepte', {})).text, /kaputt \(eigenes\): fehlerhaft/);
  assert.ok(!(await t('einheit_anlegen', { datei: 'einheiten/zwei/zwei.yaml', rezept: 'mein-ablauf' })).fehler);
  for (const d of ['../aussen.yaml', 'x.json', 'rezepte/mein-ablauf.yaml']) assert.ok((await t('einheit_schreiben', { datei: d, inhalt })).fehler, d);
});

test('Kurs aus freiem HTML: anlegen, schreiben, prüfen, ansehen, speichern', async () => {
  const datei = 'kurse/probe/kurs.yaml', text = r => r.content[0].text;
  assert.match(text(await aufruf('kurslab_vorgaben', { zweck: 'scorm-kurs' })), /data-aufgabe/); assert.match(text(await aufruf('kurslab_kurs_rezepte', {})), /selbsttest/);
  const a = await aufruf('kurslab_kurs_anlegen', { datei, titel: 'Probe', rezept: 'selbsttest' }); assert.ok(!a.isError, text(a)); assert.match(text(a), /01-selbsttest.html/);
  assert.match(text(await aufruf('kurslab_kurs_pruefen', { datei })), /TODO/);
  const inhalt = '<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width"><title>x</title></head><body><main><h1>x</h1><section data-aufgabe="a" data-typ="auswahl"><p class="frage">x</p><label><input type="radio" data-richtig> 1</label><label><input type="radio"> 2</label></section></main></body></html>';
  assert.equal((await aufruf('kurslab_kurs_datei_schreiben', { datei, name: '01-selbsttest.html', inhalt })).isError, true, 'nicht ohne ersetzen');
  assert.ok(!(await aufruf('kurslab_kurs_datei_schreiben', { datei, name: '01-selbsttest.html', inhalt, ersetzen: true })).isError);
  assert.equal(text(await aufruf('kurslab_kurs_datei_lesen', { datei, name: '01-selbsttest.html' })), inhalt);
  for (const x of ['../kurs.yaml', 'kurs.yaml', 'kurse/probe/x.yaml']) assert.equal((await aufruf('kurslab_kurs_anlegen', { datei: x, titel: 'x', rezept: 'selbsttest' })).isError, true, x);
  const adresse = /http:\S+/.exec(text(await aufruf('kurslab_kurs_ansehen', { datei })))[0]; assert.equal((await fetch(adresse + 'k/01-selbsttest.html')).status, 200); assert.equal((await fetch(adresse + 'k/..%2F..%2Fprofil.yaml')).status, 404);
  assert.match(text(await aufruf('kurslab_kurs_pruefen', { datei })), /Keine Fehler/);
  assert.equal((await fetch(adresse + 'kommentar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Einfacher', senden: true, stelle: { kapitel: 0, baustein: 1, zitat: 'x' } }) })).status, 200);
  assert.match(text(await aufruf('kurslab_kommentare_abholen', {})), /Kurs: .*kurs\.yaml\nK1: 01-selbsttest\.html, Zeile 1: Aufgabe «a» \(auswahl\)[\s\S]*Einfacher/);
  assert.match(text(await aufruf('kurslab_kommentar_beantworten', { datei, id: 'K1', stand: 'erledigt', antwort: 'ok' })), /Alles beantwortet/);
  assert.equal((await aufruf('kurslab_werkstatt_oeffnen', { datei })).isError, true);
  let s = text(await aufruf('kurslab_kurs_speichern', { datei })); while (/Läuft noch/.test(s)) s = text(await aufruf('kurslab_kurs_stand', { datei }));
  assert.match(s, /Gespeichert und geprüft: .*probe.scorm.zip/); assert.match(s, /Navigationsknöpfe ausschalten/);
});

test('Steckbrief, Sammlung, Formate und Vorschlag über das Protokoll', async () => {
  const t = async (n, a = {}) => { const r = await aufruf(`kurslab_${n}`, a); return { fehler: !!r.isError, text: r.content[0].text }; }, datei = 'kurse/steck/kurs.yaml', ampel = join(WURZEL, 'test', 'fixtures', 'formate', 'ampel');
  assert.match((await t('vorgaben', { zweck: 'interview' })).text, /Eine Frage auf einmal/); assert.match((await t('steckbrief', { datei })).text, /noch keinen/); assert.ok((await t('steckbrief', { datei: '../kurs.yaml', inhalt: 'x' })).fehler); assert.ok((await t('steckbrief', { datei: 'kurs.yaml', inhalt: 'x' })).fehler);
  assert.match((await t('steckbrief', { datei, inhalt: '# Steckbrief: Lohn' })).text, /Entwurf/); assert.match((await t('steckbrief', { datei, inhalt: '# Steckbrief: Lohn', stand: 'abgemacht' })).text, /abgemacht/);
  const a = await t('kurs_anlegen', { datei, titel: 'Lohn', rezept: 'selbsttest', layout: 'klar' }); assert.ok(!a.fehler, a.text); assert.match(a.text, /Es gilt der Steckbrief/); assert.match(readFileSync(join(tmp, 'kurse/steck/kurs.yaml'), 'utf8'), /layout: klar/); assert.match((await t('kurs_auffrischen', { datei })).text, /keine Kopien/);
  assert.match((await t('sammlung')).text, /Formate: keine eigenen/); assert.match((await t('layouts')).text, /randspalte/); assert.match((await t('layouts', { name: 'klar' })).text, /Ebenen: klar/);
  let r; for (const d of ['format.yaml', 'format.js', 'format.css', 'beispiel.html']) r = await t('sammlung_schreiben', { art: 'formate', name: 'ampel', datei: d, inhalt: readFileSync(join(ampel, d), 'utf8') }); assert.match(r.text, /Aufbau in Ordnung/); assert.match((await t('formate', { name: 'ampel' })).text, /data-typ="ampel"/);
  const v = { art: 'formate', name: 'ampel', text: 'Für kurze Einschätzungen am Anfang.' }; assert.ok((await t('vorschlag', v)).fehler); assert.match((await t('sammlung')).text, /ampel .eigenes.: .*noch nicht geprüft/);
  do r = await t('format_pruefen', { name: 'ampel' }); while (/^Läuft noch/.test(r.text)); assert.match(r.text, /^In Ordnung/); assert.ok((await t('format_pruefen', { name: 'gibtsnicht' })).fehler); assert.match((await t('vorschlag', v)).text, /noch nichts verschickt/);
});
