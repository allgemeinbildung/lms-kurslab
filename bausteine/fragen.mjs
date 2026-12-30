// Bausteine mit Punkten.
import { absatz, frageKnoten, knoten, text } from '../lib/knoten.mjs';

const ZU = {
  sehen: ['Schauen Sie den Beitrag nochmals an und versuchen Sie es erneut.', 'Gut gemacht, Sie haben das Wichtigste verstanden.', 'zum Video'],
  hoeren: ['Hören Sie den Beitrag nochmals an und versuchen Sie es erneut.', 'Gut gemacht, Sie haben den Beitrag verstanden.', 'zum Beitrag'],
  lesen: ['Lesen Sie den Text nochmals und versuchen Sie es erneut.', 'Gut gemacht, Sie haben den Text verstanden.', 'zum Text'],
};
const stufen = (unten, oben) => [{ from: 0, to: 59, feedback: unten }, { from: 60, to: 100, feedback: oben }];
const zuFehler = b => (b.zu && !ZU[b.zu] ? [`«zu» kennt ${Object.keys(ZU).join(', ')}, nicht «${b.zu}»`] : []);

export const fragenset = {
  zweck: 'Verständnis prüfen: Auswahl und Richtig/Falsch, mit Rückmeldung pro Antwort',
  typen: ['H5P.QuestionSet', 'H5P.MultiChoice', 'H5P.TrueFalse'], vorgabe: 'verstaendnis-pruefen', punkte: '1 pro Frage',
  scorm: '«zeigen» entfällt: OLAT braucht ein festes Maximum, es erscheinen alle Fragen',
  felder: {
    titel: 'Titel', zu: 'sehen, hoeren oder lesen (Wortlaut der Rückmeldung)', start: 'true: Startseite vor den Fragen', zeigen: 'so viele zufällig aus dem Topf',
    fragen: 'Auswahl { titel, frage, richtig, warum, falsch: [2 Antworten], korrektur } oder Richtig/Falsch { titel, aussage, wahr, erklaerung }. «warum», «korrektur» und «erklaerung» je ein Satz: «Richtig.» oder «Falsch» setzt der Baustein davor; «korrektur» steht bei beiden falschen Antworten',
  },
  pflicht: ['fragen'],
  beispiel: {
    titel: 'Verständnisfragen', zu: 'hoeren', fragen: [
      { titel: 'Regelung', frage: 'Was gilt in der Firma, sobald es mindestens 30 Grad warm ist?', richtig: 'Sechs Stunden Arbeit zum gleichen Lohn', warum: 'Am Nachmittag haben die Angestellten hitzefrei.', falsch: ['Sechs Stunden Arbeit zu tieferem Lohn', 'Acht Stunden Arbeit mit längeren Pausen'], korrektur: 'Die Angestellten arbeiten sechs Stunden und erhalten den gleichen Lohn.' },
      { titel: 'Teamgeist', aussage: 'Der Chef findet, dass die Regelung den Teamgeist stärkt.', wahr: true, erklaerung: 'Wer noch viel zu tun hat, bekommt sofort Hilfe von den anderen.' }],
  },
  fehler: b => [...zuFehler(b), ...(b.fragen ?? []).flatMap((f, i) => {
    const soll = 'aussage' in f ? ['aussage', 'wahr', 'erklaerung'] : ['frage', 'richtig', 'warum', 'falsch', 'korrektur'];
    return soll.filter(k => f[k] === undefined || f[k] === '').map(k => `Frage ${i + 1}: «${k}» fehlt`).concat('falsch' in f && f.falsch?.length !== 2 ? [`Frage ${i + 1}: braucht zwei Antworten in «falsch»`] : []);
  }), ...(b.zeigen > b.fragen?.length ? ['«zeigen» ist grösser als die Zahl der Fragen'] : [])],
  bauen: (b, ctx) => {
    const [unten, oben, wozu] = ZU[b.zu ?? 'lesen'], titel = b.titel ?? 'Verständnisfragen';
    const auswahl = b.zeigen && ctx.ziel !== 'scorm';
    if (b.zeigen && !auswahl) ctx.hinweis(`«${titel}» zeigt für SCORM alle ${b.fragen.length} Fragen statt ${b.zeigen}`);
    return knoten('H5P.QuestionSet', titel, {
      introPage: b.start ? { showIntroPage: true, title: titel, startButtonText: 'Quiz starten',
        introduction: auswahl ? `<p>Sie erhalten ${b.zeigen} zufällig ausgewählte Fragen ${wozu}.</p>` : `<p>Sie beantworten ${b.fragen.length} Fragen ${wozu}.</p>` } : { showIntroPage: false },
      progressType: 'dots', passPercentage: 60, ...(auswahl ? { poolSize: b.zeigen } : {}), randomQuestions: true, questions: b.fragen.map(frageKnoten),
      endGame: { showResultPage: true, overallFeedback: stufen(unten, oben) },
    });
  },
};

export const zusammenfassung = {
  zweck: 'Zusammenfassung Satz für Satz bauen',
  typen: ['H5P.Summary'], vorgabe: 'zusammenfassen', punkte: '1 pro Gruppe',
  felder: { zu: 'sehen, hoeren oder lesen', gruppen: '6 bis 8 mal { richtig, falsch: [2 Sätze], tipp }' },
  pflicht: ['gruppen'],
  beispiel: { zu: 'hoeren', gruppen: [{ richtig: 'Ab 30 Grad arbeitet die Firma sechs Stunden zum gleichen Lohn.', falsch: ['Ab 30 Grad arbeitet die Firma sechs Stunden zu tieferem Lohn.', 'Ab 30 Grad schliesst die Firma für den ganzen Tag.'], tipp: 'Was geschieht mit dem Lohn?' }] },
  fehler: b => [...zuFehler(b), ...(b.gruppen ?? []).flatMap((g, i) => (g.richtig && g.falsch?.length === 2 ? [] : [`Gruppe ${i + 1}: braucht «richtig» und zwei Sätze in «falsch»`]))],
  bauen: b => knoten('H5P.Summary', 'Zusammenfassung', {
    intro: `<p><strong>Bauen Sie die Zusammenfassung.</strong> Zu jedem ${b.zu === 'sehen' ? 'Ereignis' : 'Punkt'} erscheinen drei Sätze. Wählen Sie den Satz, der ${(ZU[b.zu ?? 'lesen'])[2]} passt.</p>`,
    summaries: b.gruppen.map(g => ({ summary: [g.richtig, ...g.falsch].map(s => `<p>${s}</p>`), tip: g.tipp })),
    overallFeedback: stufen(ZU[b.zu ?? 'lesen'][0], 'Gut gemacht. Oben steht jetzt Ihre Zusammenfassung.'),
  }),
};

export const lueckentext = {
  zweck: 'Wörter in Lücken ziehen: Begriffe oder Ursache und Folge',
  typen: ['H5P.DragText'], vorgabe: 'begriffe-sichern', punkte: '1 pro Lücke',
  felder: { titel: 'Titel', auftrag: 'Arbeitsanweisung', text: 'Text mit *Wort:Tipp*', falsch: 'überzählige Wörter' },
  pflicht: ['text'],
  beispiel: { titel: 'Ursache und Folge', auftrag: 'Ziehen Sie die passenden Wörter in den Text.', text: 'Bei Hitze kühlt sich der Körper durch *Schwitzen:Die Haut wird nass*.', falsch: ['Frieren'] },
  fehler: b => (/\*[^*]+\*/.test(b.text ?? '') ? [] : ['«text» hat keine Lücke *Wort:Tipp*']),
  bauen: b => knoten('H5P.DragText', b.titel ?? 'Lückentext', { taskDescription: absatz(b.auftrag ?? 'Ziehen Sie die passenden Wörter in den Text.'), textField: b.text, distractors: (b.falsch ?? []).map(w => `*${w}*`).join(' ') }),
};

export const markieren = {
  zweck: 'Wörter im Text markieren, zum Beispiel Signalwörter für Behauptungen',
  typen: ['H5P.MarkTheWords'], punkte: '1 pro Wort, falsche geben Abzug',
  felder: { titel: 'Titel', auftrag: 'Arbeitsanweisung mit Anzahl', text: 'Text mit *Wort*; jede Stelle eines gesuchten Worts markieren' },
  pflicht: ['auftrag', 'text'],
  beispiel: { titel: 'Behauptet oder belegt?', auftrag: 'Markieren Sie die zwei Signalwörter.', text: 'Die Regelung *soll* den Teamgeist stärken. Sie gilt seit drei Wochen. *Laut* dem Chef lohnt sie sich.' },
  fehler: b => (/\*[^*]+\*/.test(b.text ?? '') ? [] : ['«text» hat kein *Wort*']),
  bauen: b => knoten('H5P.MarkTheWords', b.titel ?? 'Wörter markieren', { taskDescription: absatz(b.auftrag), textField: absatz(b.text) }),
};

export const memory = {
  zweck: 'Bild und Satz einander zuordnen',
  typen: ['H5P.MemoryGame'], punkte: '1 fürs Lösen',
  felder: { karten: 'Liste aus { bild, name, satz, mitte: [x, y] }; Lizenz aus <bild>.json oder { lizenz, urheber, quelle }', zeigen: 'Anzahl Paare, Standard 4' },
  pflicht: ['karten'],
  beispiel: { karten: [{ bild: 'medien/bally.jpg', name: 'Bally', satz: 'Schuhe made in Switzerland, seit 1851', mitte: [0.5, 0.5] }], zeigen: 4 },
  fehler: b => (b.karten ?? []).flatMap((k, i) => ['bild', 'name', 'satz'].filter(f => !k[f]).map(f => `Karte ${i + 1}: «${f}» fehlt`)),
  bauen: (b, ctx) => knoten('H5P.MemoryGame', 'Memory-Spiel', {
    cards: b.karten.map(k => {
      const { pfad, stamm, copyright } = ctx.bild(k);
      return { image: { path: pfad, copyright }, imageAlt: k.name, match: { path: ctx.textkarte(k.satz, `${stamm}-text.jpg`) }, matchAlt: k.satz, description: `${k.name}: ${k.satz}` };
    }),
    behaviour: { useGrid: true, allowRetry: true, numCardsToUse: Math.min(b.zeigen ?? 4, b.karten.length) },
    lookNFeel: { themeColor: ctx.profil.farbe, ...(ctx.profil.kartenruecken ? { cardBack: { path: ctx.kopie(ctx.profil.kartenruecken, 'kartenruecken.png') } } : {}) },
  }),
};

export const karteikarten = {
  zweck: 'Begriffe mit Karten zum Umdrehen lernen',
  typen: ['H5P.Dialogcards'], vorgabe: 'begriffe-sichern', punkte: 'keine',
  felder: { titel: 'Titel', auftrag: 'Arbeitsanweisung', karten: 'Liste aus { vorne, hinten, tipp }' },
  pflicht: ['karten'],
  beispiel: { titel: 'Begriffe', auftrag: 'Erklären Sie den Begriff, dann drehen Sie die Karte um.', karten: [{ vorne: 'priorisieren', hinten: 'das Wichtigste zuerst erledigen', tipp: 'Was kommt zuerst?' }] },
  bauen: b => knoten('H5P.Dialogcards', b.titel ?? 'Begriffe', {
    title: `<p>${b.titel ?? 'Begriffe'}</p>`, mode: 'normal', description: absatz(b.auftrag ?? 'Erklären Sie den Begriff, dann drehen Sie die Karte um.'),
    dialogs: b.karten.map(k => ({ text: `<p>${k.vorne}</p>`, answer: `<p>${k.hinten}</p>`, ...(k.tipp ? { tips: { front: k.tipp } } : {}) })),
  }),
};

// Feste, aber unauffällige Reihenfolge: gleiche Quelle, gleiches Paket, und die Wörter stehen nicht nach Gruppen sortiert.
const streuwert = t => [...t].reduce((h, z) => Math.imul(h ^ z.codePointAt(0), 16777619) >>> 0, 2166136261);
export const zuordnen = {
  zweck: 'Wörter in Gruppen oder zu Erklärungen ziehen. Am Handy sehr kleine Schrift: dort eher «lueckentext»',
  typen: ['H5P.DragQuestion'], vorgabe: 'begriffe-sichern', punkte: '1 pro Wort, falsche geben Abzug',
  felder: { titel: 'Titel (nicht sichtbar)', auftrag: 'Arbeitsanweisung', gruppen: '2 bis 4 mal { titel, woerter: [Wörter, je einmal] }; kurz halten', falsch: 'überzählige Wörter' },
  pflicht: ['gruppen'],
  beispiel: { titel: 'Hitze', auftrag: 'Ziehen Sie jedes Wort in die passende Gruppe.', gruppen: [{ titel: 'Folge der Hitze', woerter: ['schwitzen', 'müde werden'] }, { titel: 'Massnahme im Betrieb', woerter: ['längere Pausen', 'früher Feierabend'] }] },
  fehler: b => {
    const alle = [...b.gruppen.flatMap(g => g.woerter ?? []), ...(b.falsch ?? [])];
    return [...(b.gruppen.length < 2 || b.gruppen.length > 4 ? ['braucht 2 bis 4 Gruppen'] : []), ...b.gruppen.flatMap((g, i) => (g.titel && g.woerter?.length ? [] : [`Gruppe ${i + 1}: braucht «titel» und «woerter»`])),
      ...alle.filter((w, i) => alle.indexOf(w) !== i).map(w => `«${w}» kommt mehrmals vor`)];
  },
  bauen: b => {
    const woerter = [...b.gruppen.flatMap(g => g.woerter), ...(b.falsch ?? [])].sort((x, y) => streuwert(x) - streuwert(y)), zonen = b.gruppen.map((g, i) => String(i));
    return [text(absatz(b.auftrag ?? 'Ziehen Sie jedes Wort in die passende Gruppe.'), 'Auftrag'), knoten('H5P.DragQuestion', b.titel ?? 'Zuordnen', {
      question: { task: {
        elements: woerter.map(w => ({ type: { library: 'H5P.AdvancedText', metadata: { title: w }, params: { text: `<p>${w}</p>` } }, dropZones: zonen })),
        dropZones: b.gruppen.map(g => ({ label: g.titel, showLabel: true, correctElements: g.woerter.map(w => String(woerter.indexOf(w))), autoAlign: true })),
      } },
      behaviour: { dropZoneHighlighting: 'always' }, overallFeedback: stufen('Versuchen Sie es nochmals.', 'Gut gemacht.'),
    })];
  },
};

export const kurzfragen = {
  zweck: 'Schnelle Wiederholung: eine Frage nach der anderen, kurze Antworten, ohne Rückmeldung pro Antwort. Nach einem Neustart zeigt die Resultattabelle falsche Antworten an, für OLAT besser «fragenset»',
  typen: ['H5P.SingleChoiceSet'], vorgabe: 'verstaendnis-pruefen', punkte: '1 pro Frage, gemeldet nach der letzten Frage', erprobung: true,
  felder: { titel: 'Titel (nicht sichtbar)', fragen: 'Liste aus { frage, richtig, falsch: [1 bis 3 Antworten] }' },
  pflicht: ['fragen'],
  beispiel: { titel: 'Kurz wiederholt', fragen: [{ frage: 'Ab welcher Temperatur gibt die Firma hitzefrei?', richtig: '30 Grad', falsch: ['25 Grad', '35 Grad'] }] },
  fehler: b => b.fragen.flatMap((f, i) => (f.frage && f.richtig !== undefined && f.falsch?.length >= 1 && f.falsch.length <= 3 ? [] : [`Frage ${i + 1}: braucht «frage», «richtig» und eine bis drei Antworten in «falsch»`])),
  bauen: b => knoten('H5P.SingleChoiceSet', b.titel ?? 'Kurzfragen', {
    choices: b.fragen.map(f => ({ question: absatz(f.frage), answers: [f.richtig, ...f.falsch].map(a => absatz(String(a))) })), overallFeedback: stufen('Versuchen Sie es nochmals.', 'Gut gemacht.'),
    // Weiter erst auf Klick: Wer langsam liest, sieht sonst die Lösung nicht.
    behaviour: { autoContinue: false, soundEffectsEnabled: false, passPercentage: 60 },
  }),
};
