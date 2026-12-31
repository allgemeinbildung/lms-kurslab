import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruefen, saetzeZaehlen } from '../lib/pruefen.mjs';
import { vorgabe, vorgabenLesen } from '../lib/vorgaben.mjs';

const kopf = { title: 'T', language: 'de', license: 'CC BY-SA', licenseVersion: '4.0', authors: [{ name: 'P', role: 'Author' }] };
const buch = (kapitelInhalt, params = {}) => ({
  type: 'H5P.InteractiveBook', ...kopf,
  params: { showCoverPage: false, chapters: [{ library: 'H5P.Column', params: { content: kapitelInhalt.map(c => ({ content: c })) } }], ...params },
});
const mc = (antworten, behaviour = { type: 'single' }) => ({ library: 'H5P.MultiChoice', params: { question: '<p>Frage?</p>', answers: antworten, behaviour } });
const antw = (text, correct, feedback) => ({ text, correct, tipsAndFeedback: { chosenFeedback: feedback } });
const regeln = liste => liste.map(b => b.regel);

test('vorgaben: Liste, Zweck, unbekannter Zweck', () => {
  assert.equal(vorgabenLesen().length, 11);
  assert.equal(vorgabe('allgemein').kopf.bestehen_prozent, 60);
  assert.throws(() => vorgabe('gibtsnicht'), /allgemein/);
});

test('saetzeZaehlen: Abkürzungen und Zahlen zählen nicht als Satzende', () => {
  assert.equal(saetzeZaehlen('Das ist z. B. so. Und d. h. so!'), 2);
  assert.equal(saetzeZaehlen('<p>Fr. 200.– sind ca. 35 % von 12.12.2026.</p>'), 1);
  assert.equal(saetzeZaehlen(''), 0);
});

test('sauberer Fall: keine Befunde', () => {
  const q = buch([mc([antw('A', true, 'Richtig. Weil so.'), antw('B', false, 'Falsch, A stimmt.')])]);
  const r = pruefen(q);
  assert.deepEqual(r, { fehler: [], warnungen: [] });
});

test('metadaten: fehlendes Feld', () => {
  const q = buch([]); delete q.authors; q.license = '';
  const r = pruefen(q);
  assert.deepEqual(r.fehler.filter(b => b.regel === 'metadaten').map(b => b.pfad), ['license', 'authors']);
});

test('eszett', () => {
  const q = buch([{ library: 'H5P.AdvancedText', params: { text: '<p>Strasse ß</p>' } }]);
  const r = pruefen(q);
  assert.deepEqual(regeln(r.fehler), ['eszett']);
  assert.equal(r.fehler[0].pfad, 'params.chapters[0].params.content[0].content.params.text');
});

test('poolsize', () => {
  const qs = { library: 'H5P.QuestionSet 1.21', params: { poolSize: 3, questions: [] } };
  assert.deepEqual(regeln(pruefen(buch([qs])).fehler), ['poolsize']);
  assert.deepEqual(pruefen(buch([{ library: 'H5P.QuestionSet', params: { questions: [] } }])).fehler, []);
  const ohne = pruefen(buch([qs]), { scorm: false });
  assert.deepEqual(ohne.fehler, []);
  assert.deepEqual(regeln(ohne.warnungen), ['poolsize']);
});

test('deckblatt: nur mit SCORM ein Fehler', () => {
  const q = buch([], { showCoverPage: true });
  assert.deepEqual(regeln(pruefen(q).fehler), ['deckblatt']);
  assert.deepEqual(pruefen(q, { scorm: false }).fehler, []);
});

test('rueckmeldung-fehlt: auch verschachtelt (Buch, Column, QuestionSet, MultiChoice)', () => {
  const qs = { library: 'H5P.QuestionSet', params: { questions: [mc([antw('A', true, ''), antw('B', false, '<p> </p>')])] } };
  const r = pruefen(buch([qs]));
  assert.deepEqual(regeln(r.fehler), ['rueckmeldung-fehlt', 'rueckmeldung-fehlt']);
  assert.match(r.fehler[0].pfad, /^params\.chapters\[0\]\.params\.content\[0\]\.content\.params\.questions\[0\]\.params\.answers\[0\]/);
});

test('library mit Version wird erkannt (content.json)', () => {
  const q = { showCoverPage: true, chapters: [{ library: 'H5P.Column 1.22', params: { content: [{ content: { library: 'H5P.MultiChoice 1.16', params: { answers: [antw('Nur so', true, '')] } } }] } }] };
  const r = pruefen({ type: 'H5P.InteractiveBook', params: q });
  assert.ok(regeln(r.fehler).includes('rueckmeldung-fehlt'));
  assert.ok(regeln(r.fehler).includes('deckblatt'));
  assert.ok(regeln(r.warnungen).includes('nur'));
});

test('lizenz', () => {
  const q = buch([]); q.license = 'U'; delete q.licenseVersion;
  assert.deepEqual(regeln(pruefen(q).warnungen), ['lizenz']);
});

test('nur: MultiChoice, Summary (nur falsche), TrueFalse', () => {
  const sum = { library: 'H5P.Summary', params: { summaries: [{ summary: ['Nur richtig ist ok', 'Falsch nur so', 'Anders'] }] } };
  const tf = { library: 'H5P.TrueFalse', params: { question: '<p>Es gilt nur Fr. 5.</p>', correct: 'false' } };
  const q = buch([mc([antw('Nur Privatpersonen', false, 'Falsch, A stimmt.'), antw('Alle', true, 'Richtig. Ja.')]), sum, tf]);
  const r = pruefen(q);
  assert.deepEqual(r.warnungen.filter(b => b.regel === 'nur').map(b => b.pfad), [
    'params.chapters[0].params.content[0].content.params.answers[0].text',
    'params.chapters[0].params.content[1].content.params.summaries[0].summary[1]',
    'params.chapters[0].params.content[2].content.params.question',
  ]);
  const ohne = buch([mc([antw('Kurznachricht', false, 'Falsch, A stimmt.'), antw('Alle', true, 'Richtig. Ja.')])]);
  assert.deepEqual(pruefen(ohne).warnungen, []);
});

test('rueckmeldung-lang: richtig max 2, falsch max 1 Satz', () => {
  const q = buch([mc([antw('A', true, 'Eins. Zwei. Drei.'), antw('B', false, 'Eins. Zwei.'), antw('C', false, 'Nur ein z. B. Satz.')])]);
  const lang = pruefen(q).warnungen.filter(b => b.regel === 'rueckmeldung-lang');
  assert.equal(lang.length, 2);
  assert.match(lang[0].pfad, /answers\[0\]/);
  assert.match(lang[1].pfad, /answers\[1\]/);
});

test('zeitmarke', () => {
  const q = buch([mc([antw('A', true, 'Richtig, ab 1:13 im Video.'), antw('B', false, 'Falsch, A stimmt.')])]);
  assert.deepEqual(regeln(pruefen(q).warnungen), ['zeitmarke']);
});

test('summary-gruppe: genau 3 Aussagen', () => {
  const sum = { library: 'H5P.Summary', params: { summaries: [{ summary: ['a', 'b'] }, { summary: ['a', 'b', 'c'] }] } };
  const r = pruefen(buch([sum]));
  assert.deepEqual(r.warnungen.map(b => b.regel), ['summary-gruppe']);
  assert.match(r.warnungen[0].pfad, /summaries\[0\]/);
});

test('lueckentipp', () => {
  const dt = t => ({ library: 'H5P.DragText', params: { textField: t } });
  assert.deepEqual(regeln(pruefen(buch([dt('Ein *Wort* und *Zwei:Tipp*')])).warnungen), ['lueckentipp']);
  assert.deepEqual(pruefen(buch([dt('Ein *Wort:Tipp*')])).warnungen, []);
});

test('sie-form: nur bei language de', () => {
  const t = { library: 'H5P.AdvancedText', params: { text: '<p>Wie schätzt du das ein? Dein Lohn.</p>' } };
  assert.deepEqual(regeln(pruefen(buch([t])).warnungen), ['sie-form']);
  const en = buch([t]); en.language = 'en';
  assert.deepEqual(pruefen(en).warnungen, []);
  const sie = { library: 'H5P.AdvancedText', params: { text: '<p>Wie schätzen Sie das ein? Dirigent, Dein-Wort.</p>' } };
  assert.deepEqual(regeln(pruefen(buch([sie])).warnungen), ['sie-form']); // «Dein-Wort» ist ein Treffer, «Dirigent» nicht
});
