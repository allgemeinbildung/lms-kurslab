import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { BAUSTEINE, einheitPruefen, geruest, profil, profile, rezept, rezepte, uebersetzen } from '../lib/einheit.mjs';
import { pruefen } from '../lib/pruefen.mjs';
import { maximum } from '../lib/scorm.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), KOFFER = join(WURZEL, 'einheiten', 'alle-bausteine');
const lies = p => parse(readFileSync(p, 'utf8'));
const buch = (b, mehr = {}) => ({ titel: 'T', kapitel: [{ titel: 'K', bausteine: [].concat(b) }], ...mehr });

// Ändert sich die Übersetzung absichtlich: node werkzeuge/fixtures.mjs, dann den Unterschied in Git lesen.
test('der Musterkoffer ergibt genau die festgehaltene Quelle', () => {
  const u = uebersetzen(lies(join(KOFFER, 'alle-bausteine.yaml')), { basis: KOFFER });
  assert.deepEqual(u.quelle, JSON.parse(readFileSync(join(WURZEL, 'test', 'fixtures', 'alle-bausteine.json'), 'utf8')));
});

test('SCORM-Fassung: ohne Deckblatt und Zufallsauswahl, mit Hinweis, ohne Prüffehler', () => {
  const e = lies(join(KOFFER, 'alle-bausteine.yaml')); e.deckblatt = { text: 'Titel' }; e.kapitel.flatMap(k => k.bausteine).find(b => b.art === 'fragenset').zeigen = 1;
  const h = uebersetzen(e, { basis: KOFFER }), u = uebersetzen(e, { basis: KOFFER, ziel: 'scorm' });
  assert.equal(h.quelle.params.showCoverPage, true); assert.ok(JSON.stringify(h.quelle).includes('poolSize'));
  assert.equal(u.quelle.params.showCoverPage, false); assert.ok(!JSON.stringify(u.quelle).includes('poolSize')); assert.equal(u.hinweise.filter(t => !h.hinweise.includes(t)).length, 2);
  assert.deepEqual(pruefen(u.quelle, { scorm: true }).fehler, []);
});

test('jeder Baustein: Beschreibung vollständig, Beispiel gültig und baubar', () => {
  for (const b of Object.values(BAUSTEINE)) {
    for (const k of ['zweck', 'typen', 'punkte', 'felder', 'pflicht', 'beispiel', 'bauen']) assert.ok(b[k], `${b.art}: ${k}`);
    assert.deepEqual(einheitPruefen(buch({ art: b.art, ...b.beispiel })).fehler, [], b.art);
    if (b.art !== 'datei' && !b.typen.some(t => /MemoryGame|ImageHotspots|H5P\.Image$/.test(t))) assert.ok(uebersetzen(buch({ art: b.art, ...b.beispiel })).quelle.params.chapters[0].params.content.length);
  }
});

test('Musterkoffer und Filmbeispiel zeigen zusammen jeden Baustein und sind fehlerfrei', () => {
  const alle = ['alle-bausteine', 'film-franchise'].map(n => lies(join(WURZEL, 'einheiten', n, `${n}.yaml`))), da = new Set(alle.flatMap(e => e.kapitel).flatMap(k => k.bausteine).map(b => b.art));
  assert.deepEqual(Object.keys(BAUSTEINE).filter(b => !da.has(b)), []); for (const e of alle) assert.deepEqual(einheitPruefen(e).fehler, []);
});

test('jedes Rezept und Profil ist lesbar, das Gerüst wird mit TODO abgelehnt', () => {
  for (const p of profile()) assert.ok(profil(p).farbe);
  for (const r of rezepte()) {
    for (const b of rezept(r).kapitel.flatMap(k => k.bausteine)) assert.ok(BAUSTEINE[b.art], `${r}: ${b.art}`);
    const { fehler } = einheitPruefen(parse(geruest(r))); assert.ok(fehler.length); assert.ok(fehler.every(f => /TODO/.test(f.text)), JSON.stringify(fehler.find(f => !/TODO/.test(f.text))));
  }
  assert.ok(!geruest('kurzeinheit-beitrag', { ohne: ['karteikarten'] }).includes('karteikarten\n        titel'));
  assert.throws(() => geruest('kurzeinheit-beitrag', { ohne: ['gibtsnicht'] }), /kommt im Rezept/);
});

test('Fehler in der Einheit werden gemeldet', () => {
  const f = e => einheitPruefen(e).fehler.map(x => x.text).join('\n');
  assert.match(f(buch({ art: 'quiz' })), /gibt es nicht/);
  assert.match(f(buch({ art: 'text', html: 'x', farbe: 'rot' })), /kennt das Feld «farbe» nicht/);
  assert.match(f(buch({ art: 'fragenset', fragen: [] })), /braucht das Feld «fragen»/);
  assert.match(f(parse('titel: T\nkapitel: [{titel: K, bausteine: [{art: dokument, titel: D, seiten: [{titel: S, felder: [{frage: Was tun, wenn es brennt}]}]}]}]')), /Komma/);
});

test('maximum: Freitext ohne Wertung, Markieren, Memory, Dokument', () => {
  assert.equal(maximum([{ library: 'H5P.Essay 1.5', params: { behaviour: { ignoreScoring: true } } }, { library: 'H5P.MarkTheWords 1.11', params: { textField: 'a *b* c *d*' } },
    { library: 'H5P.MemoryGame 1.3', params: {} }, { library: 'H5P.DocumentationTool 1.8', params: { pagesList: [] } }]), 4);
  assert.throws(() => maximum({ library: 'H5P.StructureStrip 1.0', params: {} }), /StructureStrip/);
});

test('neue Bausteine: Eingabefehler und Übersetzung', () => {
  const f = b => einheitPruefen(buch(b)).fehler.map(x => x.text).join('\n');
  const z = BAUSTEINE.zeitstrahl.beispiel, g = BAUSTEINE.zuordnen.beispiel;
  assert.match(f([{ art: 'zeitstrahl', ...z }, { art: 'zeitstrahl', ...z }]), /nur einmal/);
  assert.match(f({ art: 'zeitstrahl', titel: 'T', ereignisse: [{ wann: '15.07.2026', titel: 'x' }] }), /«wann»/);
  assert.match(f({ art: 'zuordnen', gruppen: [{ titel: 'A', woerter: ['x'] }, { titel: 'B', woerter: ['x'] }] }), /mehrmals/);
  assert.match(f({ art: 'bildpunkte', bild: 'b', alt: 'a', punkte: [{ titel: 'T', text: 't', ort: [50, 40] }] }), /0 bis 1/);
  const q = b => uebersetzen(buch(b)).quelle.params.chapters[0].params.content.at(-1).content.params;
  assert.deepEqual(q({ art: 'zeitstrahl', titel: 'T', ereignisse: [{ wann: 2026, titel: 'a' }, { wann: '2026-07-05', titel: 'b' }] }).timeline.date.map(d => d.startDate), ['2026', '2026,7,5']);
  const t = q({ art: 'zuordnen', ...g, falsch: ['Ferien'] }).question.task, wort = i => t.elements[i].type.params.text.replace(/<[^>]+>/g, '');
  assert.deepEqual(t.dropZones.map(d => d.correctElements.map(wort)), g.gruppen.map(x => x.woerter)); assert.equal(t.elements.length, 5);
});

test('maximum: Kurzfragen pro Frage, Zuordnen pro Wort mit richtiger Zone', () => {
  assert.equal(maximum({ library: 'H5P.SingleChoiceSet 1.11', params: { choices: [{}, {}, {}] } }), 3);
  const p = (behaviour, multiple) => ({ library: 'H5P.DragQuestion 1.15', params: { behaviour, question: { task: { elements: [{ multiple }, {}, {}], dropZones: [{ correctElements: ['0'] }, { correctElements: ['0', '1'] }] } } } });
  assert.equal(maximum(p({})), 2); assert.equal(maximum(p({}, true)), 3); assert.equal(maximum(p({ singlePoint: true })), 1);
});
