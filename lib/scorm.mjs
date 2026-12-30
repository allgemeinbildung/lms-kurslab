// Schreibt aus einer geprüften .h5p ein SCORM-1.2-Paket (h5p-embed) und ergänzt zwei Dinge:
// 1. «reporting» am Player: ohne zeigt ein Interactive Book keinen Knopf «Report absenden»
//    (lokal mit der SCORM-Probe belegt, 12.12.2026).
// 2. Zwischenstand (lib/scorm-zwischenstand.js): Punkte gehen nach jeder Antwort ans LMS,
//    nicht erst nach «Report absenden» (OLAT-Test 12.12.2026: ohne Bericht keine Punkte).
//    Das Maximum wird hier aus content.json gerechnet. Kennt die Bibliothek das Maximum eines
//    Fragetyps nicht (oder gibt es keine bewerteten Fragen), fällt nur der Zwischenstand weg:
//    das Paket entsteht trotzdem, `hinweis` sagt warum (Punkte dann erst nach «Report absenden»).
// Schreibt nie über eine bestehende Datei.
import { existsSync, readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildScorm } from '@missing-elements/h5p-embed/scorm';
import { ZipReader, ZipWriter, Uint8ArrayReader, Uint8ArrayWriter, TextWriter } from '@zip.js/zip.js';

const HIER = dirname(fileURLToPath(import.meta.url));

// Höchstpunktzahl der einzelnen Fragen, wie H5P sie rechnet
const BEWERTET = /^H5P\.(Essay|MultiMediaChoice|ImageHotspotQuestion|ImagePair|ImageSequencing|SortParagraphs|Dictation|ArithmeticQuiz|FreeTextQuestion|Flashcards|GuessTheAnswer|StructureStrip|Crossword|AdvancedBlanks|FindTheWords|SpeakTheWords)\b/;

// Fragetyp, dessen Höchstpunktzahl hier nicht gerechnet werden kann
export class MaximumUnbekannt extends Error {
  constructor(typ) {
    super(`Zwischenstand kennt das Maximum von ${typ} nicht (zwischenstand: false)`);
    this.typ = typ;
  }
}

function luecken(text) {
  return typeof text === 'string' ? (text.match(/\*[^*]+\*/g) ?? []).length : 0;
}

export function maximum(knoten) {
  if (Array.isArray(knoten)) return knoten.reduce((s, k) => s + maximum(k), 0);
  if (!knoten || typeof knoten !== 'object') return 0;
  const lib = typeof knoten.library === 'string' ? knoten.library : '';
  const p = knoten.params ?? {};
  if (lib.startsWith('H5P.MultiChoice ')) {
    const richtige = (p.answers ?? []).filter(a => a.correct).length;
    const einzeln = p.behaviour?.singlePoint || p.behaviour?.type === 'single' || (p.behaviour?.type !== 'multi' && richtige === 1);
    return einzeln ? 1 : richtige;
  }
  if (lib.startsWith('H5P.TrueFalse ')) return 1;
  if (lib.startsWith('H5P.Summary ')) return (p.summaries ?? []).length;
  if (lib.startsWith('H5P.DragText ')) return luecken(p.textField);
  if (lib.startsWith('H5P.Blanks ')) return (p.questions ?? []).reduce((s, q) => s + luecken(q), 0);
  // Markieren: 1 Punkt pro gesuchtes Wort. Freitext ohne Wertung zählt in H5P 1 Punkt fürs Absenden.
  if (lib.startsWith('H5P.MarkTheWords ')) return luecken(p.textField);
  if (lib.startsWith('H5P.Essay ') && p.behaviour?.ignoreScoring) return p.behaviour.pointsHost || 1;
  if (lib.startsWith('H5P.MemoryGame ')) return 1; // meldet «completed», siehe scorm-zwischenstand.js
  if (lib.startsWith('H5P.SingleChoiceSet ')) return (p.choices ?? []).length;
  // Zuordnen: 1 Punkt pro Wort, das irgendwo richtig ist; beliebig oft verwendbare zählen pro richtige Zone.
  if (lib.startsWith('H5P.DragQuestion ')) {
    const richtig = (p.question?.task?.dropZones ?? []).flatMap(z => z.correctElements ?? []).map(String), el = p.question?.task?.elements ?? [];
    if (p.behaviour?.singlePoint || !richtig.length) return 1;
    return el.reduce((s, e, i) => { const n = richtig.filter(r => r === String(i)).length; return s + (e.multiple ? n : Math.min(n, 1)); }, 0);
  }
  if (BEWERTET.test(lib)) throw new MaximumUnbekannt(lib.split(' ')[0]);
  return Object.values(knoten).reduce((s, v) => s + maximum(v), 0);
}

// Nur Inhalte mit Teilfragen brauchen den Zwischenstand. Eine einzelne Frage meldet ihre Punkte
// selbst (scorm.js von h5p-embed); die Hülle zählt nur Fragen mit übergeordnetem Inhalt.
const BEHAELTER = new Set(['H5P.InteractiveBook', 'H5P.QuestionSet', 'H5P.Column', 'H5P.CoursePresentation',
  'H5P.InteractiveVideo', 'H5P.BranchingScenario', 'H5P.GameMap']);

export async function scormSchreiben({ h5p, ziel, titel, bestehen, zwischenstand: gewuenscht = true, dateien = [] }) {
  let zwischenstand = gewuenscht;
  let hinweis = null;
  if (!h5p || !ziel) throw new Error('scormSchreiben: h5p und ziel sind nötig');
  if (existsSync(ziel)) throw new Error(`${ziel} besteht schon, nichts geschrieben`);
  const tmp = mkdtempSync(join(tmpdir(), 'h5p-scorm-'));
  try {
    let max = 0;
    if (zwischenstand) {
      const pkg = new ZipReader(new Uint8ArrayReader(readFileSync(h5p)));
      const eintraege = await pkg.getEntries();
      const kopf = eintraege.find(e => e.filename === 'h5p.json');
      const haupt = kopf ? JSON.parse(await kopf.getData(new TextWriter())).mainLibrary : '';
      if (!BEHAELTER.has(haupt)) {
        zwischenstand = false;
        hinweis = `Zwischenstand weggelassen: ${haupt || 'unbekannter Typ'} meldet seine Punkte selbst`;
      } else {
        const content = eintraege.find(e => e.filename === 'content/content.json');
        if (!content) throw new Error('content/content.json fehlt in der .h5p');
        const params = JSON.parse(await content.getData(new TextWriter()));
        try {
          max = maximum({ params });
        } catch (e) {
          if (!(e instanceof MaximumUnbekannt)) throw e;
          zwischenstand = false;
          hinweis = `Zwischenstand weggelassen: das Maximum von ${e.typ} ist nicht bekannt; Punkte gehen erst nach «Report absenden» ans LMS`;
        }
        if (zwischenstand && !(max > 0)) {
          zwischenstand = false;
          hinweis = 'Zwischenstand weggelassen: keine bewerteten Fragen gefunden';
        }
      }
      await pkg.close();
    }

    const roh = join(tmp, 'roh.zip');
    const info = await buildScorm({
      h5p: resolve(h5p),
      out: roh,
      title: titel,
      passMark: bestehen === undefined || bestehen === null ? null : Number(bestehen),
    });

    const leser = new ZipReader(new Uint8ArrayReader(readFileSync(roh)));
    const schreiber = new ZipWriter(new Uint8ArrayWriter());
    let gesetzt = false;
    for (const e of await leser.getEntries()) {
      if (e.directory) continue;
      let daten = await e.getData(new Uint8ArrayWriter());
      if (e.filename === 'index.html') {
        let html = new TextDecoder().decode(daten);
        if (!/<h5p-player\b/.test(html)) throw new Error('index.html: <h5p-player> nicht gefunden');
        html = html.replace(/<h5p-player(?![^>]*\breporting\b)/, '<h5p-player reporting');
        if (zwischenstand) {
          if (!html.includes('<script src="./lz-string.js"></script>')) throw new Error('index.html: Einhängepunkt für den Zwischenstand fehlt');
          html = html.replace('<script src="./lz-string.js"></script>',
            `<meta name="h5p-zwischenstand-max" content="${max}" />\n    <script src="./zwischenstand.js"></script>\n    <script src="./lz-string.js"></script>`);
        }
        gesetzt = true;
        daten = new TextEncoder().encode(html);
      }
      if (e.filename === 'scorm.js') {
        daten = new TextEncoder().encode(new TextDecoder().decode(daten).replace('Your progress past this point may not be saved for the next time you open this.',
          'Ab hier wird Ihr Lernstand vielleicht nicht mehr gespeichert. Arbeiten Sie die Einheit möglichst in einem Zug fertig.'));
      }
      const dazu = [...(zwischenstand ? ['zwischenstand.js'] : []), ...dateien.map(d => `dateien/${d.name}`)];
      if (e.filename === 'imsmanifest.xml' && dazu.length) {
        const xml = new TextDecoder().decode(daten); if (!xml.includes('<file href="index.html"/>')) throw new Error('imsmanifest.xml: Einhängepunkt für weitere Dateien fehlt');
        daten = new TextEncoder().encode(xml.replace('<file href="index.html"/>', `<file href="index.html"/>${dazu.map(n => `\n      <file href="${n}"/>`).join('')}`));
      }
      await schreiber.add(e.filename, new Uint8ArrayReader(daten), { lastModDate: e.lastModDate });
      if (e.filename === 'index.html' && zwischenstand) {
        await schreiber.add('zwischenstand.js', new Uint8ArrayReader(readFileSync(join(HIER, 'scorm-zwischenstand.js'))));
      }
    }
    for (const d of dateien) await schreiber.add(`dateien/${d.name}`, new Uint8ArrayReader(readFileSync(d.von)));
    await leser.close();
    if (!gesetzt) throw new Error('index.html fehlt im SCORM-Paket');
    writeFileSync(ziel, await schreiber.close(), { flag: 'wx' });
    return { ziel, titel: info.title, scormVersion: info.scormVersion, passMark: info.passMark, maximum: zwischenstand ? max : null, zwischenstand, hinweis,
      bibliotheken: info.libraries.length, player: info.version };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
