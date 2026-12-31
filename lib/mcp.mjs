// MCP-Server für lms-kurslab: Vorgaben lesen, Quelle prüfen, Aktivität bauen.
// Dünn: alle Regeln und der Bau selbst stehen in vorgaben.mjs, pruefen.mjs und bauen.mjs,
// was stdio und HTTP teilen in gemeinsam.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { pruefen } from './pruefen.mjs';
import { einheitenWerkzeuge } from './mcp-einheiten.mjs';
import { kursWerkzeuge } from './mcp-kurse.mjs';
import { sammlungWerkzeuge } from './mcp-sammlung.mjs';
import {
  bauenInAusgabe, bauErgebnisMitVerweisen, bauZeilen, befundZeilen, innerhalb,
  quelleAblegen, vorgabenListe, vorgabenText,
} from './gemeinsam.mjs';

// stdout gehört dem Protokoll
console.log = console.error;
console.info = console.error;

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');

const ANWEISUNGEN_EINHEIT = `Hilft einer Lehrperson, interaktives Lernmaterial zu bauen und als SCORM 1.2 für OLAT zu speichern. Zwei Wege:
- Kurs (kurslab_kurs_…): freies HTML ohne H5P, mit mehreren Lektionen, eigenen Übungen, Rechnern und Simulationen. Zuerst kurslab_vorgaben «scorm-kurs» lesen und kurslab_kurs_rezepte zeigen, dann kurslab_kurs_anlegen, die Lektionen schreiben, kurslab_kurs_ansehen, kurslab_kurs_pruefen, kurslab_kurs_speichern.
- Einheit (kurslab_einheit_…): feste Bausteine auf H5P. Nötig, wenn das Material nach Moodle oder Lumi als .h5p soll.
Vor beiden: kurslab_vorgaben «interview» lesen, im Gespräch klären (eine Frage auf einmal, mit Vorschlag), mit kurslab_steckbrief festhalten, dann in Runden bauen und jede zeigen. Will die Lehrperson sofort etwas sehen: Annahmen nennen und eine Seite bauen.
Übungsformen für Kurse über die festen Typen hinaus: kurslab_formate. Aussehen: kurslab_layouts. Eigenes pflegen: kurslab_sammlung. Mit anderen teilen: kurslab_vorgaben «beitragen», dann kurslab_vorschlag.
Die Lehrperson mit «du» ansprechen; das Material spricht die Lernenden mit «Sie» an.
In beiden kann die Lehrperson im Browser kommentieren und Texte ändern; Kommentare kommen mit kurslab_kommentare_abholen (siehe 5).
Will die Lehrperson einen ganzen Kurs oder etwas, das kein Baustein kann: Kurs. Aus einer Einheit wird kein Kurs und umgekehrt. Ablauf für Einheiten:
1. Klären: Thema, Klasse, Dauer, Ziel, Material. Beim ersten Mal kurslab_profil: Fehlt der Name der Lehrperson, erfragen und speichern. Dann kurslab_rezepte zeigen und einen Ablauf vorschlagen.
2. kurslab_vorgaben («allgemein» und passende Zwecke) und kurslab_bausteine für jeden Baustein lesen; sie gelten.
3. kurslab_einheit_anlegen (Gerüst aus einem Rezept) oder kurslab_einheit_schreiben (ganze YAML-Datei). Jedes TODO ersetzen.
4. Früh kurslab_werkstatt_oeffnen und der Lehrperson die Adresse geben. Jede Änderung an der Datei erscheint dort von selbst.
5. In der Werkstatt kann die Lehrperson Stellen kommentieren und Texte selbst ändern. Die Antwort auf kurslab_werkstatt_oeffnen sagt, wie Kommentare ankommen; nie in einer Schleife nachfragen. Kommt eine Nachricht: kurslab_kommentare_abholen, Einheit neu lesen, umsetzen, jeden mit kurslab_kommentar_beantworten melden.
6. Rückmeldungen mit kurslab_einheit_aendern (kleine Stelle) oder _schreiben einarbeiten. Die Antwort nennt Fehler und Hinweise: Fehler beheben.
7. Fertig: kurslab_paket_speichern, danach kurslab_paket_stand, bis es fertig ist. Oder die Lehrperson klickt in der Werkstatt auf den Knopf. Pfad und OLAT-Einstellungen weitergeben.
Schemas mit kurslab_svg_schreiben zeichnen und mit dem Baustein «bild» einsetzen. Fotos mit kurslab_bild_suchen und kurslab_bild_laden. Filme: Den Link der Lehrperson (YouTube, Play SRF) mit kurslab_film_ansehen prüfen. YouTube: Baustein «interaktivfilm» (Vorgabe «interaktiver-film»: ein Stopp alle 60 bis 90 Sekunden, ein Satz Zusammenfassung pro Minute, Kapitel von YouTube übernehmen). SRF oder nur ansehen: «video».
PDF und andere Dateien der Lehrperson: kurslab_pdf_lesen (Text als Material), kurslab_datei_uebernehmen, dann Baustein «pdf» (Seiten zeigen) oder «datei» (herunterladen). Vorher die Rechte klären.
Fachlich nichts erfinden: Unsicheres (Zahlen, Recht, Zeitmarken) der Lehrperson melden. Keine Namen, Noten oder Texte von Lernenden in Einheiten.
kurslab_pruefen und kurslab_bauen sind für einzelne H5P-Quellen (JSON), nicht für Einheiten.`;

const ANWEISUNGEN = `Baut geprüfte H5P-Aktivitäten (.h5p, SCORM 1.2 für OLAT, Standalone) aus einer kurzen JSON-Quelle.
1. Zuerst kurslab_vorgaben lesen: ohne Zweck die Liste, dann «allgemein» und den passenden Zweck.
2. Die Quelle nach der Typ-Doku von h5p-author schreiben (h5p_types im Server h5p-mcp).
3. Vor dem Bauen kurslab_pruefen; Fehler beheben, Warnungen bedenken.
4. Für OLAT/SCORM immer kurslab_bauen, nicht h5p_build.
5. Fachlich Unsicheres (Zeitmarken, Zahlen, Rechtliches) nicht raten, sondern dem Menschen melden.`;

function text(t, extra = {}) {
  return { content: [{ type: 'text', text: t }], ...extra };
}
function fehlerAntwort(t) {
  return { content: [{ type: 'text', text: t }], isError: true };
}

// http: { warteschlange } — über HTTP gibt es kein «pfad», und Antworten nennen Verweise
// (/ausgabe/…) statt lokaler Pfade. Ohne http verhält sich der Server wie über stdio.
export function createKernServer({ ausgabe, quellen, http, arbeitsordner, browser = true } = {}) {
  const ausgabeOrdner = resolve(ausgabe ?? join(WURZEL, 'ausgabe'));
  const quellenListe = (Array.isArray(quellen) ? quellen : [quellen ?? join(WURZEL, 'quellen')]).map(q => resolve(q));
  // Gebaute Quellen (<slug>.quelle.json) liegen in ausgabe und dürfen erneut gelesen werden.
  const lesbar = [...quellenListe, ausgabeOrdner];
  const einreihen = http?.warteschlange ?? (arbeit => arbeit());

  const server = new McpServer({ name: 'lms-kurslab', title: 'lms-kurslab', version: '1.0.0' }, { instructions: http ? ANWEISUNGEN : ANWEISUNGEN_EINHEIT });

  // Quelle aus Objekt oder Pfad; Rückgabe { objekt, pfad } oder { fehler }
  function quelleLaden({ quelle, pfad }) {
    if (http) {
      if (quelle === undefined) return { fehler: '«quelle» (Objekt) angeben; über HTTP gibt es keinen «pfad».' };
      return { objekt: quelle };
    }
    if ((quelle === undefined) === (pfad === undefined)) {
      return { fehler: 'Genau eins von «quelle» (Objekt) und «pfad» (Datei) angeben.' };
    }
    if (quelle !== undefined) return { objekt: quelle };
    const abs = resolve(quellenListe[0], pfad);
    if (!innerhalb(abs, lesbar)) {
      return { fehler: `Der Pfad ${abs} liegt ausserhalb der erlaubten Quellordner (${lesbar.join(', ')}).` };
    }
    if (!existsSync(abs)) return { fehler: `Die Datei ${abs} gibt es nicht.` };
    try {
      return { objekt: JSON.parse(readFileSync(abs, 'utf8')), pfad: abs };
    } catch (e) {
      return { fehler: `Die Datei ${abs} ist kein gültiges JSON: ${e.message}` };
    }
  }

  const pfadFeld = http ? {} : { pfad: z.string().optional().describe('Pfad einer Quelldatei in einem erlaubten Quellordner') };
  const quelleWahl = http ? '«quelle» als Objekt angeben.' : 'Genau eins von «quelle» oder «pfad» angeben.';

  server.registerTool('kurslab_vorgaben', {
    title: 'Didaktische Vorgaben',
    description: 'Liest die didaktischen Vorgaben. Ohne Zweck: Liste der Zwecke mit Typen. Mit Zweck: Text von «allgemein» und der Zweckdatei. Zuerst benutzen, bevor eine Quelle geschrieben wird.',
    inputSchema: z.object({ zweck: z.string().optional().describe('z. B. «verstaendnis-pruefen»; leer lässt die Liste ausgeben') }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ zweck }) => {
    try {
      if (!zweck) {
        const zeilen = vorgabenListe().map(v => `- ${v.zweck} (Typen: ${v.typen.length ? v.typen.join(', ') : '–'}) ${v.titel}`.trim());
        return text(`Zwecke:\n${zeilen.join('\n')}`);
      }
      return text(vorgabenText(zweck));
    } catch (e) {
      return fehlerAntwort(e.message);
    }
  });

  server.registerTool('kurslab_pruefen', {
    title: 'Quelle prüfen',
    description: `Prüft eine H5P-Quelle gegen die didaktischen Vorgaben (Metadaten, Rückmeldungen, Sie-Form, Eszett, Zeitmarken …). Vor jedem Bauen benutzen. ${quelleWahl}`,
    inputSchema: z.object({
      quelle: z.record(z.string(), z.unknown()).optional().describe('Die Quelle als Objekt'),
      ...pfadFeld,
      scorm: z.boolean().optional().describe('Auch SCORM-Regeln prüfen; Standard ja'),
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ quelle, pfad, scorm = true }) => {
    try {
      const q = quelleLaden({ quelle, pfad });
      if (q.fehler) return fehlerAntwort(q.fehler);
      const { fehler, warnungen } = pruefen(q.objekt, { scorm });
      const zeilen = [
        fehler.length ? `${fehler.length} Fehler, ${warnungen.length} Warnungen.` : `Keine Fehler, ${warnungen.length} Warnungen.`,
        ...befundZeilen('Fehler', fehler),
        ...befundZeilen('Warnungen', warnungen),
      ];
      return text(zeilen.join('\n'), { structuredContent: { ok: fehler.length === 0, fehler, warnungen } });
    } catch (e) {
      return fehlerAntwort(`Prüfen fehlgeschlagen: ${e.message}`);
    }
  });

  server.registerTool('kurslab_bauen', {
    title: 'Aktivität bauen',
    description: `Prüft die Quelle und baut daraus .h5p, SCORM-1.2-Zip (OLAT) und Standalone-Seite im Ausgabeordner, danach h5p-verify. Für OLAT/SCORM statt h5p_build benutzen. Nichts wird überschrieben. ${quelleWahl} Kann eine Minute dauern.${http ? ' Antwort nennt Verweise (/ausgabe/…) zum Herunterladen.' : ''}`,
    inputSchema: z.object({
      quelle: z.record(z.string(), z.unknown()).optional().describe('Die Quelle als Objekt; wird zuerst als <slug>.quelle.json in den Ausgabeordner gelegt'),
      ...pfadFeld,
      titel: z.string().optional().describe('Titel im SCORM-Paket; Standard: Titel der Quelle'),
      bestehen: z.number().optional().describe('Bestehensgrenze in Prozent; Standard aus den Vorgaben'),
      scorm: z.boolean().optional().describe('SCORM schreiben; Standard ja'),
      standalone: z.boolean().optional().describe('Standalone-Seite schreiben; Standard ja'),
      zwischenstand: z.boolean().optional().describe('SCORM meldet Punkte nach jeder Antwort; Standard ja (fällt weg, wo das Maximum unbekannt ist)'),
      trotzFehlern: z.boolean().optional().describe('Auch bei Prüffehlern bauen; nur auf ausdrücklichen Wunsch'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async ({ quelle, pfad, titel, bestehen, scorm, standalone, zwischenstand, trotzFehlern }) => {
    try {
      const q = quelleLaden({ quelle, pfad });
      if (q.fehler) return fehlerAntwort(q.fehler);
      return await einreihen(async () => {
        const quellDatei = q.pfad ?? quelleAblegen(q.objekt, ausgabeOrdner);
        const r = await bauenInAusgabe(quellDatei, ausgabeOrdner, { titel, bestehen, scorm, standalone, zwischenstand, trotzFehlern });
        if (r.fehlerText) return fehlerAntwort(r.fehlerText);
        const ohneFehler = r.status === 'ok' ? {} : { isError: true };
        if (http) {
          const e = bauErgebnisMitVerweisen(r, quellDatei, ausgabeOrdner);
          const zeilen = bauZeilen({ ...r, ...e, ziel: null, standalone: e.standalone, verify: e.verify }, e.quelle, p => p);
          return text(zeilen.join('\n'), { structuredContent: e, ...ohneFehler });
        }
        return text(bauZeilen(r, quellDatei).join('\n'), { structuredContent: { ...r, quelldatei: quellDatei }, ...ohneFehler });
      });
    } catch (e) {
      return fehlerAntwort(`Bauen fehlgeschlagen: ${e.message}`);
    }
  });

  // Einheiten und Kurse liegen als Dateien bei der Lehrperson; über HTTP gibt es sie nicht.
  if (!http) { const o = { arbeitsordner: resolve(arbeitsordner ?? process.cwd()), browser }; kursWerkzeuge(server, { ...o, ...einheitenWerkzeuge(server, o) }); sammlungWerkzeuge(server, o); }

  return { server };
}
