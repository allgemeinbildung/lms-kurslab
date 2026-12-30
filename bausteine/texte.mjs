// Text, Einführung, Aufklapptexte, Einstiegsfragen: ohne Punkte, laufen überall.
import { absatz, knoten, text } from '../lib/knoten.mjs';

export const einfuehrung = {
  zweck: 'Einstieg ins Thema mit Lernzielen',
  typen: ['H5P.AdvancedText'], vorgabe: 'lektion-rahmen', punkte: 'keine',
  felder: { titel: 'Überschrift', text: 'ein kurzer Absatz (HTML erlaubt)', lernziele: 'Liste, Satzende zu «Sie können …»' },
  pflicht: ['titel', 'text'],
  beispiel: { titel: 'Arbeiten bei 30 Grad', text: 'In dieser Einheit geht es um Hitze am Arbeitsplatz.', lernziele: ['erklären, warum Hitze gefährlich ist', 'Ihre Meinung mit einem Argument begründen'] },
  // Zeilenumbruch statt Liste: H5P setzt zwischen Listenpunkte 16 px Abstand, das lässt sich nicht abstellen.
  bauen: b => text(`<h2>${b.titel}</h2>${absatz(b.text)}` + (b.lernziele?.length
    ? '<h3>Lernziele</h3><p>Sie können …' + b.lernziele.map((z, i) => `<br>• ${z}${i < b.lernziele.length - 1 ? ',' : '.'}`).join('') + '</p>' : ''), 'Einführung'),
};

export const textblock = {
  art: 'text',
  zweck: 'Freier Text: Auftrag, Hinweis, Lesetext',
  typen: ['H5P.AdvancedText'], punkte: 'keine',
  felder: { titel: 'Name des Blocks (nicht sichtbar)', html: 'Inhalt; ohne Tags wird er ein Absatz' },
  pflicht: ['html'],
  beispiel: { titel: 'Auftrag', html: '<p>Hören Sie den Beitrag. Danach beantworten Sie die Fragen.</p>' },
  bauen: b => text(absatz(b.html), b.titel ?? 'Text'),
};

export const aufklappen = {
  zweck: 'Texte zum Aufklappen: Inhalt, Begriffe, Zusatzinformation',
  typen: ['H5P.Accordion'], punkte: 'keine',
  felder: { titel: 'Name des Blocks (nicht sichtbar)', eintraege: 'Liste aus { titel, text }' },
  pflicht: ['eintraege'],
  beispiel: { titel: 'Begriffe', eintraege: [{ titel: 'Suva', text: 'Die grösste Unfallversicherung der Schweiz.' }] },
  bauen: b => knoten('H5P.Accordion', b.titel ?? 'Inhalt', {
    hTag: 'h3', panels: b.eintraege.map(e => ({ title: e.titel, content: { library: 'H5P.AdvancedText', metadata: { title: e.titel }, params: { text: absatz(e.text) } } })),
  }),
};

export const einstieg = {
  zweck: 'Aktivierung vor dem Beitrag oder Thema: drei Fragen an Alltag und Meinung',
  typen: ['H5P.AdvancedText'], vorgabe: 'lektion-rahmen', punkte: 'keine',
  felder: { titel: 'Überschrift, Standard «Vor dem Beitrag»', auftrag: 'Sozialform und Zeit', fragen: 'drei Fragen' },
  pflicht: ['fragen'],
  beispiel: { auftrag: 'Besprechen Sie die Fragen zu zweit (3 Minuten).', fragen: ['Wo ist es bei Ihrer Arbeit im Sommer am heissesten?', 'Was hilft Ihnen, wenn es heiss ist?', 'Wer entscheidet in Ihrem Betrieb über Pausen?'] },
  bauen: b => text(`<h3>${b.titel ?? 'Vor dem Beitrag'}</h3>${b.auftrag ? absatz(b.auftrag) : ''}<p>${b.fragen.map((f, i) => `<strong>${i + 1}.</strong> ${f}`).join('<br>')}</p>`, 'Einstieg'),
};
