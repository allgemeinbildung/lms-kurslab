// Direktes Bearbeiten in der Werkstatt: Texte und Listen eines Bausteins ändern, ohne den Chat.
// Einzelne Texte werden an Ort ersetzt: Kommentare und Schreibweise der übrigen Datei bleiben. Geschrieben wird hier nichts.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { parse, parseDocument } from 'yaml';
import { BAUSTEINE } from './einheit.mjs';
import { befundeVon, stelle } from './vorschau.mjs';

// Diese Felder steuern den Bau oder zeigen auf Dateien und fremde Adressen: Sie ändert der Chat.
export const GESPERRT = new Set(['art', 'bild', 'urn', 'mp3', 'adresse', 'ort', 'mitte', 'zu', 'hoehe', 'lizenz', 'urheber', 'quelle', 'autor', 'datei', 'auswahl', 'herunterladen', 'zeit', 'bis', 'zurueck', 'dauer', 'vorspulen', 'link']);
const LEER_ERLAUBT = new Set(['tipp', 'legende']);
const objekt = w => w !== null && typeof w === 'object' && !Array.isArray(w);
const form = w => (objekt(w) ? Object.keys(w).sort().join(',') : typeof w);
const summe = w => createHash('sha256').update(JSON.stringify(w)).digest('hex');
const gesperrtDarin = w => objekt(w) && Object.keys(w).some(k => GESPERRT.has(k));

// Leere Einträge zum Hinzufügen, abgeleitet aus dem Beispiel des Bausteins: { fragen: [{ titel: '', … }, …], falsch: [''] }
const leeren = w => (typeof w === 'string' ? '' : Array.isArray(w) ? w.map(leeren) : objekt(w) ? Object.fromEntries(Object.entries(w).map(([k, v]) => [k, leeren(v)])) : w);
export function vorlagen(art) {
  const aus = {};
  (function sammeln(w) {
    if (Array.isArray(w)) w.forEach(sammeln);
    else if (objekt(w)) for (const [k, v] of Object.entries(w)) {
      if (Array.isArray(v) && !GESPERRT.has(k)) for (const x of v) if (!gesperrtDarin(x) && !(aus[k] ??= []).some(y => form(y) === form(x))) aus[k].push(leeren(x));
      sammeln(v);
    }
  })(BAUSTEINE[art]?.beispiel);
  return aus;
}

// kapitel und baustein ab 0; ohne beide: die Titel der Einheit und ihrer Kapitel.
function holen(e, { kapitel, baustein } = {}) {
  if (kapitel == null) return { wert: { titel: String(e.titel ?? ''), kapitel: e.kapitel.map(k => String(k.titel ?? '')) }, pfad: null };
  const b = e.kapitel?.[kapitel]?.bausteine?.[baustein]; if (!objekt(b)) throw new Error('Diese Stelle gibt es nicht mehr.');
  return { wert: b, pfad: ['kapitel', kapitel, 'bausteine', baustein] };
}
export function bausteinLesen(text, ziel) {
  const e = parse(text), { wert, pfad } = holen(e, ziel);
  return { ...(pfad ? { kapitel: ziel.kapitel, baustein: ziel.baustein } : {}), wert, summe: summe(wert), gesperrt: [...GESPERRT], vorlagen: pfad ? vorlagen(wert.art) : {}, name: pfad ? stelle(e, pfad.join('.')) : 'Titel und Kapitel' };
}

function leerPruefen(w, feld) {
  if (typeof w === 'string') { if (!w.replace(/<[^>]*>|&nbsp;/g, '').trim() && !LEER_ERLAUBT.has(feld)) throw new Error(`Das Feld «${feld}» ist leer.`); }
  else if (Array.isArray(w)) w.forEach(x => leerPruefen(x, feld));
  else if (objekt(w)) for (const [k, v] of Object.entries(w)) leerPruefen(v, k);
}
// Sammelt die Unterschiede in «aus»; wirft, wenn etwas geändert wurde, das hier nicht geändert werden darf.
function vergleichen(alt, neu, pfad, muster, aus) {
  if (isDeepStrictEqual(alt, neu)) return;
  const feld = pfad.findLast(p => typeof p === 'string'), gleich = (a, b) => isDeepStrictEqual(a, b);
  if (GESPERRT.has(feld)) throw new Error(`«${feld}» lässt sich hier nicht ändern. Schreiben Sie dafür einen Kommentar.`);
  if (Array.isArray(alt) && Array.isArray(neu)) {
    if (alt.length === neu.length && alt.every((a, i) => form(a) === form(neu[i]))) { alt.forEach((a, i) => vergleichen(a, neu[i], [...pfad, i], muster, aus)); return; }
    if (!neu.length) throw new Error(`«${feld}» braucht mindestens einen Eintrag.`);
    const formen = [...alt, ...(muster[feld] ?? [])];
    for (const n of neu) {
      if (!formen.some(a => form(a) === form(n))) throw new Error(`Ein Eintrag in «${feld}» hat eine unbekannte Form.`);
      if (gesperrtDarin(n)) for (const k of Object.keys(n)) if (GESPERRT.has(k) && !alt.some(a => gleich(a[k], n[k]))) throw new Error(`«${k}» lässt sich hier nicht ändern.`);
      leerPruefen(n, feld);
    }
    aus.push({ pfad, alt, neu, ganz: true }); return;
  }
  if (objekt(alt) && objekt(neu)) {
    if (form(alt) !== form(neu)) throw new Error('Der Baustein hat andere Felder als vorher.');
    for (const k of Object.keys(alt)) vergleichen(alt[k], neu[k], [...pfad, k], muster, aus);
    return;
  }
  const einfach = w => ['string', 'number', 'boolean'].includes(typeof w);
  if (!einfach(alt) || !einfach(neu) || (typeof alt === 'boolean') !== (typeof neu === 'boolean')) throw new Error(`«${feld}» hat eine unbekannte Form.`);
  leerPruefen(neu, feld); aus.push({ pfad, alt, neu });
}

const setzen = (w, [k, ...rest], neu) => { if (rest.length) setzen(w[k], rest, neu); else w[k] = neu; };
// Rückgabe: { text, aenderungen }, der neue Inhalt der Datei und was anders ist.
export function bausteinAendern(text, { kapitel, baustein, wert, summe: gelesen }, basis) {
  const e = parse(text), h = holen(e, { kapitel, baustein }), muster = h.pfad ? vorlagen(h.wert.art) : {}, aus = [];
  if (summe(h.wert) !== gelesen) throw new Error('Diese Stelle wurde inzwischen geändert, zum Beispiel vom Chat. Öffnen Sie sie neu; Ihr Text steht noch im Formular.');
  if (!h.pfad && wert?.kapitel?.length !== h.wert.kapitel.length) throw new Error('Kapitel kommen nur über den Chat dazu oder weg.');
  vergleichen(h.wert, wert, [], muster, aus); if (!aus.length) return { text, aenderungen: [] };
  const ganz = p => (h.pfad ? [...h.pfad, ...p] : p[0] === 'kapitel' ? [...p, 'titel'] : p), soll = structuredClone(e);
  for (const a of aus) setzen(soll, ganz(a.pfad), a.neu);

  let t = text; const doc = parseDocument(text);
  const orte = aus.filter(a => !a.ganz).map(a => ({ a, s: doc.getIn(ganz(a.pfad), true) })).sort((x, y) => y.s.range[0] - x.s.range[0]);
  for (const { a, s } of orte) t = t.slice(0, s.range[0]) + JSON.stringify(a.neu) + (s.type?.startsWith('BLOCK') ? '\n' : '') + t.slice(s.range[1]);
  // Einträge dazu oder weg: Dafür schreibt die YAML-Bibliothek die Datei neu; Kommentare bleiben, Umbrüche können sich ändern.
  if (aus.some(a => a.ganz)) { const d = parseDocument(t); for (const a of aus.filter(a => a.ganz)) d.setIn(ganz(a.pfad), d.createNode(a.neu)); t = d.toString({ lineWidth: 0 }); }
  let ist; try { ist = parse(t); } catch { /* gleich gemeldet */ }
  if (!isDeepStrictEqual(ist, soll)) throw new Error('Die Änderung liess sich nicht sauber in die Datei schreiben. Schreiben Sie dafür einen Kommentar.');

  // Nur neue Fehler halten das Speichern auf, nicht solche, die schon vorher da waren.
  const vorher = new Set(befundeVon(e, basis).fehler.map(f => f.text)), neu = befundeVon(ist, basis).fehler.filter(f => !vorher.has(f.text));
  if (neu.length) throw new Error(neu.map(f => f.text).join(' '));
  return { text: t, aenderungen: aus.map(({ pfad, alt, neu }) => ({ feld: pfad.map(p => (typeof p === 'number' ? p + 1 : p)).join(' '), alt, neu })) };
}
