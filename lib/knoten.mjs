// Kleine Helfer für die Bausteine: aus Inhalt werden Knoten einer H5P-Quelle.
export const knoten = (library, titel, params) => ({ content: { library, metadata: { title: titel }, params } });
export const text = (html, titel = 'Text') => knoten('H5P.AdvancedText', titel, { text: html });
// Text ohne Block-Tags wird ein Absatz
export const absatz = t => (/^\s*<(p|h\d|ul|ol|div|table)\b/i.test(t) ? t : `<p>${t}</p>`);

export function frageKnoten(f) {
  const titel = f.titel ?? (f.frage ?? f.aussage).slice(0, 40);
  if ('aussage' in f) {
    return { library: 'H5P.TrueFalse', metadata: { title: titel }, params: { question: absatz(f.aussage), correct: f.wahr ? 'true' : 'false',
      behaviour: { feedbackOnCorrect: 'Richtig. ' + f.erklaerung, feedbackOnWrong: 'Falsch. ' + f.erklaerung } } };
  }
  return { library: 'H5P.MultiChoice', metadata: { title: titel }, params: { question: absatz(f.frage),
    answers: [{ text: f.richtig, correct: true, tipsAndFeedback: { chosenFeedback: 'Richtig. ' + f.warum } },
      ...f.falsch.map(t => ({ text: t, correct: false, tipsAndFeedback: { chosenFeedback: 'Falsch: ' + f.korrektur } }))],
    behaviour: { type: 'single', randomAnswers: true } } };
}
