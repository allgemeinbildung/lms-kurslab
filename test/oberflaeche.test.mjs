import test from 'node:test';
import assert from 'node:assert/strict';
import { oberflaecheDeutsch } from '../lib/oberflaeche.mjs';

const quelle = language => ({
  type: 'H5P.InteractiveBook', language,
  params: { previous: 'Vorherige', chapters: [{ library: 'H5P.QuestionSet 1.21', params: { endGame: { showResultPage: true } } }] },
});

test('füllt Lücken auf Deutsch, lässt Gesetztes stehen, ändert die Quelle nicht', () => {
  const q = quelle('de');
  const vorher = structuredClone(q);
  const r = oberflaecheDeutsch(q);
  assert.equal(r.params.next, 'Weiter');
  assert.equal(r.params.previous, 'Vorherige');
  assert.equal(r.params.chapters[0].params.endGame.scoreHeader, 'Punkte');
  assert.equal(r.params.chapters[0].params.endGame.showResultPage, true);
  assert.deepEqual(q, vorher);
});

test('Summary spricht in Sie-Form', () => {
  const r = oberflaecheDeutsch({ type: 'H5P.Summary', language: 'de', params: { summaries: [] } });
  assert.equal(r.params.resultLabel, 'Ihr Ergebnis');
});

test('andere Sprache bleibt unverändert', () => {
  const q = quelle('en');
  assert.equal(oberflaecheDeutsch(q), q);
});
