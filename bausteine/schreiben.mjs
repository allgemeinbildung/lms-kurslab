// Offene Aufgaben. «dokument» gibt den Lernenden ihre Texte als Word-Datei.
import { absatz, knoten } from '../lib/knoten.mjs';

// «~kerze» findet das Wort auch als Teil (Sprühkerzen); H5P-Sternchen stehen für mindestens ein Zeichen.
const formen = ws => ws.flatMap(w => (w[0] === '~' ? [w.slice(1), w.slice(1) + '*', '*' + w.slice(1), '*' + w.slice(1) + '*'] : [w]));

export const freitext = {
  zweck: 'Freie Antwort mit Stichwort-Hinweisen und Musterlösung',
  typen: ['H5P.Essay'], punkte: '1 fürs Absenden, unabhängig vom Inhalt',
  felder: { titel: 'Titel', auftrag: 'Frage und Umfang', stichworte: 'Liste aus { woerter: [«~wort» findet auch Wortteile], da: Rückmeldung, fehlt: Rückmeldung }', muster: 'Musterlösung' },
  pflicht: ['auftrag', 'stichworte', 'muster'],
  beispiel: { titel: 'Ihre Meinung', auftrag: 'Soll es ab 30 Grad für alle hitzefrei geben? Nehmen Sie Stellung.', stichworte: [{ woerter: ['weil', 'denn', 'deshalb'], da: 'Sie begründen Ihre Meinung.', fehlt: 'Begründen Sie Ihre Meinung, zum Beispiel mit «weil».' }], muster: 'Ich bin dafür, weil die Unfallgefahr steigt.' },
  bauen: b => knoten('H5P.Essay', b.titel ?? 'Ihre Antwort', {
    taskDescription: absatz(b.auftrag), placeholderText: 'Schreiben Sie hier Ihre Antwort …',
    keywords: b.stichworte.map(s => { const f = formen(s.woerter); return { keyword: f[0], alternatives: f.slice(1), options: { points: 1, caseSensitive: false, feedbackIncluded: s.da, feedbackIncludedWord: 'none', feedbackMissed: s.fehlt, feedbackMissedWord: 'none' } }; }),
    solution: { introduction: '<p>So könnte eine Antwort lauten. Ihre darf anders aussehen.</p>', sample: b.muster },
    behaviour: { ignoreScoring: true, minimumLength: 80, inputFieldSize: '3' },
  }),
};

export const dokument = {
  zweck: 'Antworten in Schritten schreiben und als Word-Datei (.docx) herunterladen',
  typen: ['H5P.DocumentationTool', 'H5P.StandardPage', 'H5P.DocumentExportPage'], punkte: 'keine', export: 'docx',
  felder: { titel: 'Titel, auch im Dokument', seiten: 'Liste aus { titel, text, felder: [{ frage, zeilen: 1, 3 oder 10, pflicht }] }', schluss: 'Text auf der letzten Seite; Standard erklärt den Weg zur Datei (die Knöpfe zeigen nur Symbole). Wohin mit der Datei?' },
  pflicht: ['titel', 'seiten'],
  beispiel: { titel: 'Meine Stellungnahme', seiten: [{ titel: 'Position', text: 'Halten Sie zuerst Ihre Meinung fest.', felder: [{ frage: 'Was ist Ihre Meinung?', zeilen: 3, pflicht: true }] }], schluss: 'Klicken Sie auf «Dokument erstellen» und danach oben rechts auf das Wolken-Symbol. Geben Sie die Word-Datei ab.' },
  fehler: b => (b.seiten ?? []).flatMap((s, i) => (s.titel && s.felder?.length && s.felder.every(f => f.frage && ['1', '3', '10', 'undefined'].includes(String(f.zeilen))) ? [] : [`Seite ${i + 1}: braucht «titel» und «felder» mit «frage»; «zeilen» ist 1, 3 oder 10`])),
  bauen: b => knoten('H5P.DocumentationTool', b.titel, {
    taskDescription: b.titel,
    i10n: { previousLabel: 'Vorherige Seite', previous: 'Zurück', nextLabel: 'Nächste Seite', next: 'Weiter', closeLabel: 'Schliessen' },
    pagesList: [
      ...b.seiten.map(s => ({ library: 'H5P.StandardPage', metadata: { title: s.titel }, params: {
        elementList: [...(s.text ? [{ library: 'H5P.Text', metadata: { title: 'Text' }, params: { text: absatz(s.text) } }] : []),
          ...s.felder.map(f => ({ library: 'H5P.TextInputField', metadata: { title: 'Antwort' }, params: { taskDescription: absatz(f.frage), placeholderText: 'Schreiben Sie hier …', inputFieldSize: String(f.zeilen ?? 3), requiredField: !!f.pflicht } }))],
        helpTextLabel: 'Weitere Informationen' } })),
      { library: 'H5P.DocumentExportPage', metadata: { title: 'Dokument' }, params: {
        // Der Knopf meldet dem Buch nur «bearbeitet» (Haken im Menü); den Text erhält niemand, darum nicht «Absenden».
        description: absatz(b.schluss ?? 'Klicken Sie auf «Dokument erstellen». Danach laden Sie es oben rechts mit dem Wolken-Symbol als Word-Datei herunter.') + '<p>Zum Schluss klicken Sie auf «Erledigt». Dann zählt das Kapitel als bearbeitet.</p>', createDocumentLabel: 'Dokument erstellen', submitTextLabel: 'Erledigt', submitSuccessTextLabel: 'Das Kapitel zählt als bearbeitet. Ihre Lehrperson sieht den Text nur in der Word-Datei.',
        selectAllTextLabel: 'Text markieren', exportTextLabel: 'Als Word-Datei herunterladen', helpTextLabel: 'Weitere Informationen',
        requiresInputErrorMessage: 'Auf diesen Seiten fehlen Pflichtangaben: @pages', tooltipExitText: 'Schliessen', ariaLabelExitText: 'Schliessen' } }],
  }),
};

export const lernjournal = {
  zweck: 'Eigene Ziele setzen, Fragen beantworten, Ziele einschätzen; alles als Word-Datei',
  typen: ['H5P.DocumentationTool', 'H5P.GoalsPage', 'H5P.GoalsAssessmentPage'], punkte: 'keine', export: 'docx',
  felder: { titel: 'Titel, auch im Dokument', ziele: 'Auftrag zur Zielseite', seiten: 'wie bei «dokument»', einschaetzung: 'Auftrag zur Einschätzung', schluss: 'Text auf der letzten Seite' },
  pflicht: ['titel', 'ziele', 'seiten', 'einschaetzung'],
  beispiel: { titel: 'Mein Lernjournal', ziele: 'Setzen Sie sich ein bis drei Ziele für diese Einheit.', seiten: [{ titel: 'Rückblick', felder: [{ frage: 'Was ist Ihnen gut gelungen?', zeilen: 3 }] }], einschaetzung: 'Wie gut haben Sie Ihre Ziele erreicht?' },
  fehler: b => dokument.fehler(b),
  bauen: b => {
    const k = dokument.bauen(b), liste = k.content.params.pagesList, hilfe = { helpTextLabel: 'Weitere Informationen' };
    liste.unshift({ library: 'H5P.GoalsPage', metadata: { title: 'Meine Ziele' }, params: { description: absatz(b.ziele), defineGoalText: 'Neues Ziel', definedGoalLabel: 'Eigenes Ziel', defineGoalPlaceholder: 'Schreiben Sie hier …', goalsAddedText: 'Anzahl Ziele:', specifyGoalText: 'Genauer beschreiben', removeGoalText: 'Ziel entfernen', ...hilfe } });
    liste.splice(-1, 0, { library: 'H5P.GoalsAssessmentPage', metadata: { title: 'Ziele einschätzen' }, params: { description: absatz(b.einschaetzung), lowRating: 'Noch nicht erreicht', midRating: 'Teilweise erreicht', highRating: 'Erreicht', noGoalsText: 'Sie haben noch keine Ziele gesetzt.', legendHeader: 'Stufen:', goalHeader: 'Ziele', ratingHeader: 'Einschätzung', ...hilfe } });
    return k;
  },
};

export const sprechen = {
  zweck: 'Mündliche Antwort aufnehmen und als Audiodatei herunterladen',
  typen: ['H5P.AudioRecorder'], punkte: 'keine', export: 'wav', erprobung: true, netz: 'keines, aber das Mikrofon: eine einbettende Seite muss es erlauben (allow="microphone")',
  felder: { auftrag: 'Arbeitsanweisung mit Dauer' },
  pflicht: ['auftrag'],
  beispiel: { auftrag: 'Nehmen Sie Ihre Meinung in 30 Sekunden auf. Laden Sie die Aufnahme danach herunter.' },
  bauen: b => knoten('H5P.AudioRecorder', 'Aufnahme', { title: b.auftrag, l10n: {
    recordAnswer: 'Aufnehmen', pause: 'Pause', continue: 'Weiter aufnehmen', download: 'Herunterladen', done: 'Fertig', retry: 'Neu aufnehmen',
    microphoneNotSupported: 'Ihr Browser unterstützt das Mikrofon nicht.', microphoneInaccessible: 'Kein Zugriff auf das Mikrofon. Erlauben Sie es im Browser.', insecureNotAllowed: 'Aufnahmen gehen nur auf einer https-Seite.',
    statusReadyToRecord: 'Klicken Sie auf «Aufnehmen».', statusRecording: 'Aufnahme läuft …', statusPaused: 'Pause. Klicken Sie auf «Weiter aufnehmen».', statusFinishedRecording: 'Ihre Aufnahme ist fertig.',
    downloadRecording: 'Laden Sie die Aufnahme herunter oder nehmen Sie neu auf.', retryDialogHeaderText: 'Neu aufnehmen?', retryDialogBodyText: 'Die jetzige Aufnahme geht verloren.', retryDialogConfirmText: 'Neu aufnehmen', retryDialogCancelText: 'Abbrechen', statusCantCreateTheAudioFile: 'Die Audiodatei liess sich nicht erstellen.' } }),
};
