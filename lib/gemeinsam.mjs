// Gemeinsame Teile der Hüllen (stdio-MCP, HTTP): Pfadprüfung, Vorgaben, Ablegen und Bauen im
// Ausgabeordner, Textform der Befunde, Warteschlange. Regeln und Bau selbst stehen in
// vorgaben.mjs, pruefen.mjs und bauen.mjs.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vorgabe, vorgabenLesen } from './vorgaben.mjs';
import { bauen, slugVon } from './bauen.mjs';
import { buildPackage } from '@missing-elements/h5p-author';

// realpath des tiefsten vorhandenen Vorfahren, Rest unverändert angehängt
export function echterPfad(p) {
  const rest = [];
  let aktuell = resolve(p);
  while (!existsSync(aktuell)) {
    const eltern = dirname(aktuell);
    if (eltern === aktuell) break;
    rest.unshift(basename(aktuell));
    aktuell = eltern;
  }
  return join(realpathSync(aktuell), ...rest);
}

export function innerhalb(pfad, ordnerListe) {
  const echt = echterPfad(pfad);
  return ordnerListe.some(o => {
    const rel = relative(echterPfad(o), echt);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  });
}

export function befundZeilen(titel, liste) {
  if (!liste?.length) return [];
  return [`${titel} (${liste.length}):`, ...liste.map(b => `  [${b.regel}] ${b.pfad || '(Wurzel)'}: ${b.text}`)];
}

// Liste der Zwecke mit Typen und erster Überschrift
export function vorgabenListe() {
  return vorgabenLesen().map(v => ({
    zweck: v.zweck,
    typen: Array.isArray(v.kopf.typen) ? v.kopf.typen : [],
    titel: (/^#\s+(.+)$/m.exec(v.text)?.[1]) ?? '',
  }));
}

// Text für einen Zweck: «allgemein» allein, sonst «allgemein» plus Zweckdatei. Wirft bei unbekanntem Zweck.
export function vorgabenText(zweck) {
  const z1 = vorgabe(zweck);
  if (zweck === 'allgemein') return z1.text;
  return `${vorgabe('allgemein').text}\n\n=====\n\n${z1.text}`;
}

// Typ-Doku von h5p-author (references/types/<Typ>.md), über die Paket-Exporte gefunden
function typenOrdner() {
  return dirname(fileURLToPath(import.meta.resolve('@missing-elements/h5p-author/references/types/H5P.MultiChoice.md')));
}

export function typenListe() {
  return readdirSync(typenOrdner()).filter(d => /^H5P\.[A-Za-z]+\.md$/.test(d)).map(d => d.replace(/\.md$/, '')).sort();
}

// Text der Typ-Doku; null bei unbekanntem Typ
export function typDoku(typ) {
  if (!/^H5P\.[A-Za-z]+$/.test(String(typ)) || !typenListe().includes(typ)) return null;
  return readFileSync(join(typenOrdner(), `${typ}.md`), 'utf8');
}

// Bauprobe: h5p-author prüft die Quelle gegen die Bibliotheken (Felder, Pflichtfelder, Medien),
// schreibt aber kein Paket (check: true). Gelesen wird nur aus einem leeren Ordner: lokale
// Dateinamen sind darum Befunde, Webadressen werden geholt. Rückgabe: Befunde wie pruefen().
export async function bauprobe(quelle) {
  const leer = mkdtempSync(join(tmpdir(), 'lms-kurslab-probe-'));
  try {
    await buildPackage(quelle, undefined, { check: true, base: leer, within: [leer] });
    return [];
  } catch (e) {
    if (Array.isArray(e.problems)) return e.problems.map(p => ({ regel: 'h5p-author', pfad: p.path, text: p.message }));
    return [{ regel: 'h5p-author', pfad: '', text: e.message }];
  } finally {
    rmSync(leer, { recursive: true, force: true });
  }
}

// Legt eine Quelle als <slug>.quelle.json in den Ausgabeordner, ohne etwas zu überschreiben.
export function quelleAblegen(objekt, ausgabeOrdner) {
  mkdirSync(ausgabeOrdner, { recursive: true });
  const slug = slugVon(objekt.title);
  let n = 1;
  let kandidat = join(ausgabeOrdner, `${slug}.quelle.json`);
  while (existsSync(kandidat)) kandidat = join(ausgabeOrdner, `${slug}-${++n}.quelle.json`);
  writeFileSync(kandidat, JSON.stringify(objekt, null, 2) + '\n', { flag: 'wx' });
  return kandidat;
}

// Baut eine Quelldatei nach <ausgabe>/<slug>; Rückgabe wie bauen() oder { fehlerText }.
export async function bauenInAusgabe(quellDatei, ausgabeOrdner, optionen = {}) {
  mkdirSync(ausgabeOrdner, { recursive: true });
  const slugZiel = slugVon(basename(quellDatei, extname(quellDatei)).replace(/\.(source|quelle)$/, ''));
  const ziel = join(ausgabeOrdner, slugZiel);
  if (!innerhalb(ziel, [ausgabeOrdner])) return { fehlerText: `Das Ziel ${ziel} liegt ausserhalb des Ausgabeordners.` };
  const { titel, bestehen, scorm, standalone, zwischenstand, trotzFehlern } = optionen;
  return bauen(quellDatei, { ziel, titel, bestehen, scorm, standalone, zwischenstand, trotzFehlern });
}

// Textzeilen zum Bauergebnis; `zeige` macht aus einem lokalen Pfad die Darstellung (Pfad oder Verweis).
export function bauZeilen(r, quellDatei, zeige = p => p) {
  const zeilen = [`Status: ${r.status}`];
  zeilen.push(`Quelldatei: ${zeige(quellDatei)}`);
  if (r.ziel) zeilen.push(`Ordner: ${zeige(r.ziel)}`);
  if (r.h5p) zeilen.push(`H5P: ${zeige(r.h5p)}`);
  if (r.scorm) zeilen.push(`SCORM: ${zeige(r.scorm)}`);
  if (r.standalone) zeilen.push(`Standalone: ${zeige(r.standalone)}`);
  if (r.screenshot) zeilen.push(`Screenshot: ${zeige(r.screenshot)}`);
  if (r.scormHinweis) zeilen.push(r.scormHinweis);
  if (r.maximum != null) zeilen.push(`Maximale Punktzahl: ${r.maximum}`);
  if (r.verify) zeilen.push(`verify: ${r.verify.status}${r.verify.zusammenfassung ? '\n' + r.verify.zusammenfassung : ''}`);
  zeilen.push(...befundZeilen('Fehler', r.fehler), ...befundZeilen('Warnungen', r.warnungen));
  return zeilen;
}

// Verweis zum Herunterladen: /ausgabe/<relativer Pfad>, jedes Segment kodiert.
export function verweisFuer(abs, ausgabeOrdner) {
  const rel = relative(resolve(ausgabeOrdner), resolve(abs));
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null;
  return '/ausgabe/' + rel.split(sep).map(encodeURIComponent).join('/');
}

// Bauergebnis ohne lokale Pfade: Dateien als Verweise, Screenshot-Zeile aus h5p-verify ersetzt.
export function bauErgebnisMitVerweisen(r, quellDatei, ausgabeOrdner) {
  const v = p => (p ? verweisFuer(p, ausgabeOrdner) : null);
  const zeilen = (r.verify?.zusammenfassung ?? '').split('\n');
  const shotZeile = zeilen.find(z => /^\s*screenshot: /.test(z));
  const shotPfad = shotZeile ? shotZeile.replace(/^\s*screenshot: /, '').trim() : null;
  const screenshot = shotPfad && existsSync(shotPfad) && innerhalb(shotPfad, [ausgabeOrdner]) ? v(shotPfad) : null;
  const ergebnis = {
    status: r.status,
    ordner: r.ziel ? basename(r.ziel) : null,
    quelle: v(quellDatei),
    h5p: v(r.h5p),
    scorm: v(r.scorm),
    standalone: r.standalone ? v(join(r.standalone, 'index.html')) : null,
    screenshot,
    maximum: r.maximum ?? null,
    scormHinweis: r.scormHinweis ?? null,
    verify: r.verify ? {
      status: r.verify.status,
      zusammenfassung: zeilen.filter(z => z !== shotZeile).join('\n'),
    } : null,
    fehler: r.fehler ?? [],
    warnungen: r.warnungen ?? [],
  };
  return ergebnis;
}

// Führt Arbeiten nacheinander aus (h5p-verify startet einen Headless-Browser).
// Die Zeitgrenze trennt nur den Wartenden ab; ein laufender Bau läuft zu Ende, damit
// der nächste nicht neben ihm startet.
export function warteschlangeErstellen({ zeitgrenzeMs = 300000, maxWartend = 4 } = {}) {
  let kette = Promise.resolve();
  let offen = 0;
  return function einreihen(arbeit) {
    if (offen >= maxWartend) {
      const e = new Error(`Es laufen oder warten schon ${offen} Bauten; später erneut versuchen.`);
      e.code = 'VOLL';
      return Promise.reject(e);
    }
    offen++;
    const lauf = kette.then(() => arbeit());
    kette = lauf.catch(() => {}).finally(() => { offen--; });
    let uhr;
    const grenze = new Promise((_, nein) => {
      uhr = setTimeout(() => {
        const e = new Error(`Zeitgrenze von ${Math.round(zeitgrenzeMs / 1000)} s überschritten. Ein schon gestarteter Bau läuft im Hintergrund weiter; seine Dateien liegen danach im Ausgabeordner.`);
        e.code = 'ZEIT';
        nein(e);
      }, zeitgrenzeMs);
    });
    return Promise.race([lauf, grenze]).finally(() => clearTimeout(uhr));
  };
}
