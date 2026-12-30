// Deutsche Knopf- und Meldungstexte, die in den Übersetzungen der H5P-Bibliotheken englisch oder in Du-Form sind.
// Füllt nur Lücken: was die Quelle selbst setzt, bleibt. Verändert die übergebene Quelle nicht.
const DE = {
  'H5P.InteractiveBook': { page: 'Seite', next: 'Weiter', previous: 'Zurück' },
  'H5P.QuestionSet': {
    texts: {
      previous: 'Zurück', next: 'Weiter', questionSetInstruction: 'Frage auswählen',
      noQuestionAdded: 'Keine Frage vorhanden',
    },
    endGame: {
      message: 'Ergebnis', amountCorrect: '@finals von @totals richtig',
      scoreBarLabel: 'Sie haben @finals von @totals Punkten erreicht', scoreHeader: 'Punkte',
    },
  },
  'H5P.ImageHotspots': { untitledHotspotLabel: 'Punkt ohne Titel', closeButtonLabel: 'Schliessen', containsAudioVideoLabel: 'Enthält Ton oder Film' },
  'H5P.SingleChoiceSet': { l10n: {
    nextButton: 'Weiter', showResultsButtonLabel: 'Ergebnis anzeigen', closeButtonLabel: 'Schliessen', resultHeader: 'Ihr Ergebnis:',
    scoreBarLabel: 'Sie haben :num von :total Punkten erreicht.', slideOfTotal: 'Frage :num von :total', totalScore: ':score von :maxScore richtig',
  } },
  'H5P.DragQuestion': { scoreBarLabel: 'Sie haben :num von :total Punkten erreicht.', scoreExplanation: 'Richtige Antworten geben 1 Punkt, falsche 1 Punkt Abzug. Weniger als 0 Punkte gibt es nicht.' },
  // Übersetzung der Bibliothek ist in Du-Form («Dein Ergebnis»)
  'H5P.Summary': {
    solvedLabel: 'Fortschritt:', scoreLabel: 'Falsche Antworten:', resultLabel: 'Ihr Ergebnis',
    labelCorrect: 'Richtig.', labelIncorrect: 'Falsch. Versuchen Sie es nochmals.', alternativeIncorrectLabel: 'Falsch',
    labelCorrectAnswers: 'Richtige Antworten', tipButtonLabel: 'Tipp anzeigen',
    scoreBarLabel: 'Sie haben :num von :total Punkten erreicht', progressText: 'Schritt :num von :total',
  },
};

const istObjekt = x => x !== null && typeof x === 'object' && !Array.isArray(x);

function fuellen(ziel, vorlage) {
  for (const [k, v] of Object.entries(vorlage)) {
    if (istObjekt(v)) {
      if (ziel[k] === undefined) ziel[k] = {};
      if (istObjekt(ziel[k])) fuellen(ziel[k], v);
    } else if (ziel[k] === undefined) ziel[k] = v;
  }
}

export function oberflaecheDeutsch(quelle) {
  if (!/^de\b/.test(quelle?.language ?? '')) return quelle;
  const kopie = structuredClone(quelle);
  const gehen = x => {
    if (Array.isArray(x)) { x.forEach(gehen); return; }
    if (!istObjekt(x)) return;
    const typ = typeof x.library === 'string' ? x.library.split(' ')[0] : x.type;
    if (typeof typ === 'string' && Object.hasOwn(DE, typ) && istObjekt(x.params)) fuellen(x.params, DE[typ]);
    Object.values(x).forEach(gehen);
  };
  gehen(kopie);
  return kopie;
}
