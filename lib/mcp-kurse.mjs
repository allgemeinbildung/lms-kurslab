// MCP-Werkzeuge für SCORM-Kurse aus freiem HTML. Dünn über kurs.mjs und kurs-probe.mjs; geschrieben wird nur im Arbeitsordner.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { stringify } from 'yaml';
import { auffrischen } from './bibliothek.mjs';
import { innerhalb } from './gemeinsam.mjs';
import { kursAnlegen, kursLesen, kursrezept, kursrezepte, kursrezeptSpeichern } from './kurs.mjs';
import { kursBauen } from './kurs-probe.mjs';
import { steckbriefHinweis } from './mcp-sammlung.mjs';
import { browserOeffnen } from './werkstatt.mjs';

const WARTE = 40000; // Programme brechen einen Aufruf nach einer Zeitgrenze ab (Codex: 60 Sekunden)

// werkstatt(p), weiter(w), chatMerken(ctx), offen: aus mcp-einheiten.mjs, damit Kommentare aus beiden Werkstätten denselben Weg nehmen
export function kursWerkzeuge(server, { arbeitsordner, browser, werkstatt, weiter, chatMerken, offen }) {
  const eigene = join(arbeitsordner, 'kursrezepte');
  function pfad(datei, { neu = false } = {}) {
    const p = resolve(arbeitsordner, datei);
    if (basename(p) !== 'kurs.yaml') throw new Error('Den Pfad der kurs.yaml angeben, z. B. kurse/thema/kurs.yaml.');
    if (!innerhalb(p, [arbeitsordner]) || dirname(p) === resolve(arbeitsordner)) throw new Error(`Ein Kurs braucht einen eigenen Ordner im Arbeitsordner ${arbeitsordner}.`);
    if (!neu && !existsSync(p)) throw new Error(`Die Datei ${p} gibt es nicht. Neuer Kurs: kurslab_kurs_anlegen.`);
    return p;
  }
  const datei = z.string().describe(`Pfad der kurs.yaml, relativ zum Arbeitsordner ${arbeitsordner}, z. B. kurse/thema/kurs.yaml`);
  const nurLesen = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, schreibt = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const werkzeug = (name, title, description, felder, annotations, tun) => server.registerTool(name, { title, description, inputSchema: z.object(felder), annotations }, async (a, ctx) => {
    chatMerken(ctx);
    try { return { content: [{ type: 'text', text: await tun(a) }] }; } catch (x) { return { content: [{ type: 'text', text: x.message }], isError: true }; }
  });

  werkzeug('kurslab_kurs_rezepte', 'Kursrezepte nachschlagen', 'Abläufe für SCORM-Kurse aus freiem HTML (ohne H5P), eingebaute und eigene. Mit «name»: Lektionen mit Auftrag und Regeln.', { name: z.string().optional() }, nurLesen,
    ({ name }) => (name ? stringify(kursrezept(name, eigene), { lineWidth: 0 }) : kursrezepte(eigene).map(r => `- ${r.name}${r.eigen ? ' (eigenes)' : ''}: ${r.fehler.length ? `fehlerhaft: ${r.fehler.join(' ')}` : r.zweck}`).join('\n')));

  werkzeug('kurslab_kurs_anlegen', 'Kurs anlegen', 'Legt den Ordner eines SCORM-Kurses an: kurs.yaml und eine HTML-Datei pro Lektion mit dem Auftrag aus dem Rezept. Vorher kurslab_vorgaben mit «scorm-kurs» lesen.',
    { datei, titel: z.string().min(1), rezept: z.string(), lektionen: z.array(z.string().min(1)).optional().describe('Titel der Lektionen; ohne Angabe die des Rezepts. Zusätzliche gehen, wo das Rezept «wiederholen» sagt'), layout: z.string().optional().describe('Name aus kurslab_layouts') }, schreibt, ({ datei, ...o }) => {
      const p = pfad(datei, { neu: true }), l = kursAnlegen(p, o, eigene);
      return `Angelegt: ${p}\n${steckbriefHinweis(p)}\n${l.map(x => `\n${join(dirname(p), x.datei)} («${x.titel}»)\n${x.auftrag.trim()}`).join('\n')}\n\nJetzt jede Lektion schreiben, mit den eigenen Dateiwerkzeugen oder kurslab_kurs_datei_schreiben, und die TODO-Kommentare löschen.`;
    });

  werkzeug('kurslab_kurs_datei_schreiben', 'Datei des Kurses schreiben', 'Schreibt eine ganze Textdatei eines Kurses (HTML, CSS, JS, SVG oder kurs.yaml). Nur nötig, wenn die eigenen Dateiwerkzeuge den Ordner nicht erreichen. Ersetzt eine bestehende Datei nur mit «ersetzen».',
    { datei, name: z.string().regex(/^(kurs\.yaml|(medien\/)?[a-z0-9][a-z0-9_-]*\.(html|css|js|svg))$/).describe('z. B. 01-einstieg.html, stil.css, medien/schema.svg, kurs.yaml'), inhalt: z.string().max(2000000), ersetzen: z.boolean().optional() }, { ...schreibt, destructiveHint: true },
    ({ datei, name, inhalt, ersetzen }) => {
      const p = pfad(datei), ziel = join(dirname(p), name); if (!innerhalb(ziel, [dirname(p)])) throw new Error('Das Ziel liegt ausserhalb des Kurses.');
      if (existsSync(ziel) && !ersetzen) throw new Error(`${ziel} besteht schon. Zuerst lesen, dann mit «ersetzen: true».`);
      mkdirSync(dirname(ziel), { recursive: true }); writeFileSync(ziel, inhalt); return `Geschrieben: ${ziel}`;
    });

  werkzeug('kurslab_kurs_datei_lesen', 'Datei des Kurses lesen', 'Gibt eine Textdatei eines Kurses zurück.', { datei, name: z.string().regex(/^(medien\/)?[a-z0-9][a-z0-9_-]*\.(html|css|js|svg|yaml)$/) }, nurLesen, ({ datei, name }) => {
    const o = dirname(pfad(datei)), p = join(o, name); if (!innerhalb(p, [o]) || !existsSync(p)) throw new Error(`Die Datei ${p} gibt es nicht.`); return readFileSync(p, 'utf8');
  });

  werkzeug('kurslab_kurs_ansehen', 'Werkstatt des Kurses öffnen', 'Öffnet die Vorschau des Kurses im Browser und gibt die Adresse zurück. Sie folgt jeder Änderung. Die Lehrperson kann dort Stellen markieren und kommentieren, Texte selbst ändern und das Paket speichern.', { datei }, schreibt, async ({ datei }) => {
    const p = pfad(datei), neu = !offen.has(p), w = await werkstatt(p); if (browser && neu) browserOeffnen(w.adresse);
    return `Werkstatt: ${w.adresse}\nEine einzelne Lektion ohne Rahmen: ${kursLesen(p).k?.lektionen.map(l => `${w.adresse}k/${l.datei}`).join(', ') || 'noch keine'}\nMit eigenen Browser- oder Bildwerkzeugen selbst ansehen, auch auf Handybreite.\nDie Lehrperson kann dort Stellen markieren und kommentieren oder Texte selbst ändern. Darum jede Datei vor dem Ändern neu lesen.\n${weiter(w)}`;
  });

  const bericht = r => [r.ok ? 'Keine Fehler.' : `${r.zeilen.filter(t => t.startsWith('FEHLER')).length} Fehler:`, ...r.zeilen].join('\n');
  werkzeug('kurslab_kurs_pruefen', 'Kurs prüfen', 'Prüft alle Lektionen im Browser: Aufbau der Aufgaben, Punkte, Skriptfehler, fehlende Dateien, Handybreite. Schreibt nichts. Nach jeder grösseren Änderung benutzen.', { datei }, nurLesen, async ({ datei }) => bericht(await kursBauen(pfad(datei), { nurPruefen: true })));

  werkzeug('kurslab_kurs_auffrischen', 'Formate und Layout auffrischen', 'Ein gespeicherter Kurs hält Kopien seiner Formate und seines Layouts. Dieses Werkzeug wirft die Kopien weg, damit die neue Fassung aus der Sammlung gilt. Danach prüfen.', { datei }, { ...schreibt, destructiveHint: true }, ({ datei }) => { const n = auffrischen(dirname(pfad(datei))); return n.length ? `Aufgefrischt: ${n.join(', ')}. Jetzt kurslab_kurs_pruefen.` : 'Der Kurs hat keine Kopien, es gilt schon die Sammlung.'; });

  function standText(a) {
    if (!a) return 'Es wurde noch kein Paket gespeichert.';
    if (a.laeuft) return `Läuft noch (${a.zeilen.at(-1) ?? 'startet'}). In einer Weile kurslab_kurs_stand aufrufen.`;
    if (!a.ok) return `Kein Paket geschrieben.\n${bericht(a)}`;
    return [`Gespeichert und geprüft: ${a.paket} (${Math.max(1, Math.round(a.groesse / 1000))} kB)`, `Bericht und Bilder: ${a.ordner}`, ...a.zeilen, a.olat, ...(a.veraltet ? ['Der Kurs wurde seither geändert, das Paket ist nicht mehr aktuell.'] : [])].join('\n');
  }
  werkzeug('kurslab_kurs_speichern', 'Kurs als SCORM speichern', 'Baut das SCORM-1.2-Paket, spielt es in einem nachgebauten LMS durch (Punkte, Neustart, Download) und legt es unter ausgabe/ ab. Kommt «läuft noch», danach kurslab_kurs_stand aufrufen.', { datei }, schreibt, async ({ datei }) => {
    const w = await werkstatt(pfad(datei)); w.speichern(); return standText(await w.auftragFertig(WARTE));
  });
  werkzeug('kurslab_kurs_stand', 'Stand des Kurspakets', 'Wartet bis zu 40 Sekunden auf das Paket und sagt, wo es liegt und wie man es in OLAT einstellt.', { datei }, nurLesen, async ({ datei }) => { const w = offen.get(pfad(datei)); return standText(w && await w.auftragFertig(WARTE)); });

  werkzeug('kurslab_kurs_rezept_speichern', 'Kursrezept speichern', 'Hält einen bewährten Ablauf fest, ohne Inhalt: pro Lektion ein Auftrag, der auch zu einem anderen Thema passt. Name und Zweck vorher mit der Lehrperson abmachen. Keine Namen von Klassen oder Personen.',
    { name: z.string().min(1), zweck: z.string().min(1).describe('Ein Satz: wofür, wie lange'), lektionen: z.array(z.object({ titel: z.string().min(1), auftrag: z.string().min(1).describe('Was in die Lektion gehört: Seiten, Übungsformen, Umfang'), wiederholen: z.boolean().optional().describe('true bei der Lektion, die mehrmals vorkommen darf') })).min(1), regeln: z.array(z.string()).optional().describe('gilt für alle Lektionen, auch Gestaltung') }, schreibt,
    r => { const s = kursrezeptSpeichern(r, eigene); return `Kursrezept «${s.slug}» gespeichert: ${s.datei}`; });
}
