// PDF zeigen und Dateien zum Herunterladen anbieten. H5P hat dafür keinen eigenen Typ: Seiten werden Bilder, die Datei liegt im SCORM-Paket daneben.
import { PDF_TEXT, absatz, knoten, text } from '../lib/knoten.mjs';
import { pdfAbsaetze, seitenwahl } from '../lib/pdf.mjs';

const RECHTE = {
  lizenz: '«eigenes Material», «mit Erlaubnis» oder eine freie Lizenz (CC BY 4.0, CC BY-SA 4.0, CC0). Seiten aus Lehrmitteln und Zeitungen sind geschützt: zuerst die Rechte klären',
  urheber: 'wer das Material gemacht hat; nötig, ausser bei eigenem Material', quelle: 'Webadresse oder Buch, falls vorhanden',
};
const rechteFehler = b => (b.lizenz !== 'eigenes Material' && !b.urheber ? ['braucht «urheber» (ausser bei «eigenes Material»)'] : []);
const kb = n => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} kB` : `${(n / 1e6).toFixed(1)} MB`);
const link = (d, wort) => `<p><a href="${d.href}" target="_blank"${d.imPaket ? ' download' : ''}>${wort} (${d.art}${d.groesse ? `, ${kb(d.groesse)}` : ''})</a></p>`;

export const pdf = {
  zweck: 'Seiten aus einem PDF zeigen (Lesetext, Arbeitsblatt), auf Wunsch auch zum Herunterladen. Höchstens 10 Seiten. Fragen dazu als «fragenset» darunter',
  typen: ['H5P.Image', 'H5P.Accordion', 'H5P.AdvancedText'], punkte: 'keine',
  scorm: 'Der Download geht nur in SCORM. In der .h5p (Moodle, Lumi) braucht er «adresse»',
  felder: { titel: 'Titel des Dokuments', datei: 'PDF neben der Einheit, z. B. medien/text.pdf', auswahl: 'Seiten: 2, "2-4" oder "1, 3"; ohne Angabe alle', lesetext: 'false: den Text der Seiten nicht zum Aufklappen anbieten (Standard true; er hilft am Handy und mit Screenreader)', herunterladen: 'true: die gezeigten Seiten als PDF zum Herunterladen anbieten; "ganz": das ganze PDF, auch Seiten, die nicht gezeigt werden. Vorher prüfen, ob Lösungen darin stehen', adresse: 'https-Adresse derselben Datei, für den Download in Moodle und Lumi', ...RECHTE },
  pflicht: ['titel', 'datei', 'lizenz'],
  beispiel: { titel: 'Arbeitsblatt Budget', datei: 'medien/arbeitsblatt.pdf', auswahl: '1-2', herunterladen: true, lizenz: 'eigenes Material' },
  fehler: b => { const f = rechteFehler(b); if (!/\.pdf$/i.test(b.datei)) f.push('«datei» braucht ein PDF; andere Dateien mit dem Baustein «datei»'); if (![undefined, true, false, 'ganz'].includes(b.herunterladen)) f.push('«herunterladen» kennt true, false und "ganz"'); try { seitenwahl(b.auswahl); } catch (x) { f.push(x.message); } return f; },
  bauen: (b, ctx) => {
    const seiten = ctx.pdfSeiten(b), mitText = b.lesetext === false ? [] : seiten.filter(s => s.text), name = s => (seiten.length > 1 ? `${b.titel}, Seite ${s.nr}` : b.titel);
    return [
      text(`<h3>${b.titel}</h3>`, b.titel),
      ...seiten.map(s => knoten('H5P.Image', name(s), { file: s.file, alt: `${name(s)}.${mitText.includes(s) ? ' Der Text steht unter dem Bild zum Aufklappen.' : ''}` })),
      ...(mitText.length ? [knoten('H5P.Accordion', PDF_TEXT, { hTag: 'h4', panels: mitText.map(s => ({ title: seiten.length > 1 ? `Text von Seite ${s.nr}` : 'Text zum Lesen', content: { library: 'H5P.AdvancedText', metadata: { title: PDF_TEXT }, params: { text: pdfAbsaetze(s.text) } } })) })] : []),
      ...(b.herunterladen ? [ctx.datei(b, b.herunterladen === 'ganz' ? null : seiten.map(s => s.nr))].filter(Boolean).map(d => text(link(d, `${b.titel} herunterladen`), 'Herunterladen')) : []),
    ];
  },
};

export const datei = {
  zweck: 'Datei zum Herunterladen: Arbeitsblatt, Vorlage, Tabelle (pdf, docx, xlsx, pptx, odt, ods, odp, txt, csv, zip)',
  typen: ['H5P.AdvancedText'], punkte: 'keine',
  scorm: 'Die Datei liegt im SCORM-Paket. In der .h5p (Moodle, Lumi) braucht es «adresse»',
  felder: { titel: 'Name, der den Lernenden etwas sagt', datei: 'Datei neben der Einheit, z. B. medien/vorlage.docx', auftrag: 'was die Lernenden damit tun', adresse: 'https-Adresse derselben Datei, für Moodle und Lumi', ...RECHTE },
  pflicht: ['titel', 'datei', 'lizenz'],
  beispiel: { titel: 'Budgetvorlage', datei: 'medien/budget.xlsx', auftrag: 'Laden Sie die Vorlage herunter und füllen Sie sie aus.', lizenz: 'eigenes Material' },
  fehler: rechteFehler,
  bauen: (b, ctx) => { const d = ctx.datei(b); return [text(`<h3>${b.titel}</h3>${b.auftrag ? absatz(b.auftrag) : ''}${d ? link(d, 'Herunterladen') : '<p>Die Datei bekommen Sie von Ihrer Lehrperson.</p>'}`, b.titel)]; },
};
