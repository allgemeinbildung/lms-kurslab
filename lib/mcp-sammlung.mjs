// MCP-Werkzeuge für alles, was über einen einzelnen Kurs hinausgeht: Steckbrief vor dem Bauen, Formate, Layouts, die eigene
// Sammlung und der Vorschlag fürs gemeinsame Repo. Geschrieben wird nur im Arbeitsordner, verschickt wird nichts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { eigeneBibliothek, format, formate, istGeprueft, layoutAufloesen, layouts, sammlungSchreiben, vorschlagVorbereiten } from './bibliothek.mjs';
import { rezeptListe } from './einheit.mjs';
import { formatPruefen } from './format-probe.mjs';
import { innerhalb } from './gemeinsam.mjs';
import { kursrezepte } from './kurs.mjs';

const WARTE = 40000, steckbriefPfad = datei => join(dirname(datei), 'steckbrief.md');
export function steckbriefHinweis(datei) {
  const p = steckbriefPfad(datei); if (existsSync(p) && /^stand: abgemacht\r?$/m.test(readFileSync(p, 'utf8'))) return `Es gilt der Steckbrief ${p}.`;
  return 'Es gibt noch keinen abgemachten Steckbrief. Sind Ziel, Vorwissen und typische Denkfehler der Lernenden noch offen, vor dem Schreiben nachfragen (kurslab_vorgaben «interview») und mit kurslab_steckbrief festhalten.';
}

export function sammlungWerkzeuge(server, { arbeitsordner }) {
  eigeneBibliothek(arbeitsordner);
  const nurLesen = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, schreibt = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const werkzeug = (name, title, description, felder, annotations, tun) => server.registerTool(name, { title, description, inputSchema: z.object(felder), annotations }, async a => {
    try { return { content: [{ type: 'text', text: await tun(a) }] }; } catch (x) { return { content: [{ type: 'text', text: x.message }], isError: true }; }
  });
  const zeile = x => `- ${x.name}${x.eigen ? ' (eigenes)' : ''}: ${x.fehler.length ? `fehlerhaft: ${x.fehler.join(' ')}` : x.zweck}`, zeileFormat = x => zeile(x) + (x.eigen && !x.fehler.length && !istGeprueft(x) ? ' [noch nicht geprüft]' : '');

  werkzeug('kurslab_steckbrief', 'Steckbrief lesen oder schreiben', 'Hält vor dem Bauen fest, was die Lehrperson im Gespräch gesagt hat: Ziel, Lernende, Kernaussagen mit Quelle, Denkfehler, Ablauf, Offenes. Ohne «inhalt»: lesen. Gilt für Kurse und Einheiten und kommt nie ins Paket. Zuerst kurslab_vorgaben «interview» lesen.',
    { datei: z.string().describe('Pfad der kurs.yaml oder der Einheit, auch wenn es sie noch nicht gibt, z. B. kurse/thema/kurs.yaml'), inhalt: z.string().max(20000).optional().describe('Markdown nach der Vorlage in «interview»'), stand: z.enum(['entwurf', 'abgemacht']).optional().describe('«abgemacht» erst, wenn die Lehrperson zugestimmt hat') }, schreibt, ({ datei, inhalt, stand = 'entwurf' }) => {
      const d = resolve(arbeitsordner, datei), p = steckbriefPfad(d);
      if (!/\.ya?ml$/i.test(d) || !innerhalb(p, [arbeitsordner]) || dirname(p) === resolve(arbeitsordner)) throw new Error(`Der Steckbrief gehört in den Ordner eines Kurses oder einer Einheit im Arbeitsordner ${arbeitsordner}.`);
      if (inhalt === undefined) return existsSync(p) ? readFileSync(p, 'utf8') : `Es gibt noch keinen Steckbrief (${p}).`;
      mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `---\nstand: ${stand}\n---\n\n${inhalt.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, '').trim()}\n`);
      return stand === 'abgemacht' ? `Steckbrief abgemacht: ${p}` : `Entwurf geschrieben: ${p}\nDer Lehrperson in wenigen Sätzen zeigen und fragen, was nicht stimmt. Nach der Zustimmung mit stand «abgemacht» speichern.`;
    });

  werkzeug('kurslab_formate', 'Formate nachschlagen', 'Übungsformen für SCORM-Kurse über die festen Typen hinaus, eingebaute und eigene. Mit «name»: Aufbau und Beispiel zum Übernehmen.', { name: z.string().optional() }, nurLesen, ({ name }) => {
    if (!name) return `${formate().map(zeileFormat).join('\n') || 'Noch keine.'}\n\nIn der Lektion benutzen: data-typ="<name>". Neues Format: kurslab_vorgaben «format-bauen».`;
    const x = format(name); return `${readFileSync(join(x.ordner, 'format.yaml'), 'utf8')}\nBeispiel:\n${readFileSync(join(x.ordner, 'beispiel.html'), 'utf8')}`;
  });
  const laeuft = new Map();
  werkzeug('kurslab_format_pruefen', 'Format prüfen', 'Löst das Beispiel eines Formats im Browser falsch und richtig, startet neu, prüft Bedienung, alle Layouts und das fertige Paket. Kommt «läuft noch», nochmals aufrufen.', { name: z.string() }, schreibt, async ({ name }) => {
    if (!laeuft.has(name)) laeuft.set(name, formatPruefen(name, { ziel: join(arbeitsordner, 'ausgabe', 'formate', format(name).name) }).catch(e => ({ ok: false, zeilen: [e.message], bilder: [] })));
    let uhr; const r = await Promise.race([laeuft.get(name), new Promise(o => { uhr = setTimeout(o, WARTE); })]); clearTimeout(uhr); if (!r) return 'Läuft noch. In einer halben Minute nochmals aufrufen.';
    laeuft.delete(name); return [r.ok ? 'In Ordnung.' : 'Mit Fehlern.', ...r.zeilen, ...(r.bilder.length ? [`Bilder zum Ansehen: ${dirname(r.bilder[0])}`] : [])].join('\n');
  });

  werkzeug('kurslab_layouts', 'Layouts nachschlagen', 'Gestaltungen für SCORM-Kurse. In kurs.yaml: layout: <name>. Mit «name»: Datei und Ebenen. Ein eigenes baut mit «basis» auf einem anderen auf; «gesperrt» schützt Vorgaben der Schule.', { name: z.string().optional() }, nurLesen, ({ name }) => {
    if (!name) return layouts().map(zeile).join('\n');
    const x = layouts().find(x => x.name === name); if (!x) throw new Error(`Das Layout «${name}» gibt es nicht.`); const yaml = join(x.ordner, 'layout.yaml'), css = join(x.ordner, 'layout.css');
    return `${x.fehler.length ? `Fehlerhaft: ${x.fehler.join(' ')}` : `Ebenen: ${layoutAufloesen(name).kette.join(' → ')}`}\n\n${existsSync(yaml) ? readFileSync(yaml, 'utf8') : ''}${existsSync(css) ? `\nlayout.css:\n${readFileSync(css, 'utf8')}` : ''}`;
  });

  werkzeug('kurslab_sammlung', 'Eigene Sammlung zeigen', 'Alles, was der Lehrperson gehört und in jedem neuen Kurs bereitsteht: Formate, Layouts, Rezepte, mit Fehlern und offenen Prüfungen.', {}, nurLesen, () => {
    const teile = [['Formate', formate(), zeileFormat], ['Layouts', layouts(), zeile], ['Kursrezepte', kursrezepte(join(arbeitsordner, 'kursrezepte')), zeile], ['Rezepte für H5P-Einheiten', rezeptListe(), zeile]];
    return [`Ordner: ${arbeitsordner}`, ...teile.map(([t, l, z]) => { const e = l.filter(x => x.eigen); return `${t}: ${e.length ? `\n${e.map(z).join('\n')}` : 'keine eigenen'}`; }), 'Das liegt nur auf diesem Gerät: Den Ordner regelmässig sichern. Teilen, wenn gewünscht: kurslab_vorschlag.'].join('\n');
  });
  werkzeug('kurslab_sammlung_schreiben', 'Format oder Layout schreiben', 'Schreibt eine Datei eines eigenen Formats (format.yaml, format.js, format.css, beispiel.html) oder Layouts (layout.yaml, layout.css, logo.svg). Vorher kurslab_vorgaben «format-bauen» oder «layout-bauen» lesen. Ersetzt nur mit «ersetzen».',
    { art: z.enum(['formate', 'layouts']), name: z.string(), datei: z.string(), inhalt: z.string().max(400000), ersetzen: z.boolean().optional() }, { ...schreibt, destructiveHint: true }, ({ art, name, datei, inhalt, ersetzen }) => {
      const p = sammlungSchreiben(art, name, datei, inhalt, ersetzen), x = (art === 'formate' ? formate() : layouts()).find(x => x.name === name && x.eigen);
      return `Geschrieben: ${p}\n${x.fehler.length ? `Noch offen: ${x.fehler.join(' ')}` : art === 'formate' ? 'Aufbau in Ordnung. Jetzt kurslab_format_pruefen.' : 'In Ordnung. In der Werkstatt eines Kurses unter «Layout» ansehen.'}`;
    });
  werkzeug('kurslab_vorschlag', 'Vorschlag vorbereiten', 'Macht aus einem eigenen Format, Layout, Rezept oder Kursrezept einen Ordner zum Hochladen und den Text dazu. Verschickt nichts. Nur wenn die Lehrperson teilen will; vorher kurslab_vorgaben «beitragen» lesen.',
    { art: z.enum(['formate', 'layouts', 'rezepte', 'kursrezepte']), name: z.string(), text: z.string().min(20).describe('Für eine Kollegin geschrieben: wofür, mit welcher Stufe gebraucht, was gut ging. Keine Namen') }, schreibt, ({ art, name, text }) => {
      const v = vorschlagVorbereiten(art, name, text);
      return `Bereit: ${v.ziel}\nSeite zum Hochladen: ${v.adresse}\nTitel: ${v.titel}\nBeschreibung:\n${v.beschreibung}\nEs ist noch nichts verschickt. Nach dem Absenden ist der Vorschlag öffentlich. Der Lehrperson die Schritte aus «beitragen» einzeln geben.`;
    });
}
