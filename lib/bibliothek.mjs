// Formate (Übungsformen) und Layouts (Aussehen) für SCORM-Kurse. Eingebaute liegen in formate/ und layouts/, eigene in denselben
// Ordnern im Arbeitsordner. Ein eigenes ersetzt nie ein eingebautes. Ein Kurs hält seine eigene Kopie: Sie gewinnt vor der Sammlung,
// darum ändert eine neue Fassung nie einen fertigen Kurs.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const EINGEBAUTE_TYPEN = ['auswahl', 'mehrfach', 'luecken', 'zuordnung', 'reihenfolge', 'markieren', 'paare', 'freitext'];
export const FORMATDATEIEN = ['format.yaml', 'format.js', 'format.css', 'beispiel.html'], LAYOUTDATEIEN = ['layout.yaml', 'layout.css', 'logo.svg', 'logo.png'];
let eigener = null;
export const eigeneBibliothek = ordner => { eigener = ordner && resolve(ordner) !== resolve(WURZEL) ? resolve(ordner) : null; };
export const nameGueltig = n => typeof n === 'string' && n.length <= 40 && NAME.test(n);
const satz = x => typeof x === 'string' && !!x.trim(), lies = p => (existsSync(p) ? readFileSync(p, 'utf8') : null);
const unterordner = o => (existsSync(o) ? readdirSync(o, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name).sort() : []);
function sammeln(art, pruefen) {
  const aus = [];
  for (const [wurzel, eigen] of [[WURZEL, false], ...(eigener ? [[eigener, true]] : [])]) for (const name of unterordner(join(wurzel, art))) {
    const ordner = join(wurzel, art, name), { inhalt, fehler } = pruefen(ordner, name);
    if (aus.some(x => x.name === name)) fehler.unshift('Es gibt schon ein eingebautes mit diesem Namen; bitte umbenennen.');
    aus.push({ name, eigen, ordner, inhalt, zweck: inhalt?.zweck ?? '', fehler });
  }
  return aus;
}
function finden(liste, name, was) {
  const x = liste.find(x => x.name === name); if (!x) throw new Error(`${was} «${name}» gibt es nicht. Vorhanden: ${liste.filter(x => !x.fehler.length).map(x => x.name).join(', ') || 'keines'}`);
  if (x.fehler.length) throw new Error(`${was} «${name}» ist fehlerhaft: ${x.fehler.join(' ')}`); return x;
}
function yamlLesen(p, felder, f) {
  const t = lies(p), datei = basename(p); if (t === null) { f.push(`${datei} fehlt.`); return null; }
  let i; try { i = parse(t); } catch (x) { f.push(`${datei}: kein gültiges YAML: ${x.message.split('\n')[0]}`); return null; }
  if (!i || typeof i !== 'object' || Array.isArray(i)) { f.push(`${datei} ist leer.`); return null; }
  for (const k of Object.keys(i)) if (!felder.includes(k)) f.push(`${datei}: Das Feld «${k}» gibt es nicht. Vorhanden: ${felder.join(', ')}.`);
  if (/ß/.test(t)) f.push(`${datei}: Schweizer Schreibweise, ss statt Eszett.`); return i;
}

// ---- Formate ----
const FFELDER = ['name', 'zweck', 'einsatz', 'stufe', 'punkte', 'tastatur', 'aufbau', 'felder'];
const VERBOTEN = [[/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/, 'spricht mit einem Server'], [/\beval\s*\(|\bnew\s+Function\b|\bimport\s*\(/, 'führt Text als Code aus'], [/\b(localStorage|sessionStorage|indexedDB)\b|document\.cookie/, 'speichert am Lernstand vorbei'], [/\bLMS[A-Z]\w+|\bcmi\./, 'greift direkt auf das LMS zu'], [/\.(inner|outer)HTML\s*\+?=|insertAdjacentHTML|document\.write/, 'setzt Text als HTML ein (textContent benutzen)']];
// Kommas in Klammern, z. B. :is(a, b), trennen keine Selektoren.
function selektoren(sel) { const aus = ['']; let t = 0; for (const c of sel) { if (c === '(') t++; if (c === ')') t--; if (c === ',' && !t) aus.push(''); else aus[aus.length - 1] += c; } return aus.map(s => s.trim()).filter(Boolean); }
function formatLesen(ordner, name) {
  const fehler = [], inhalt = yamlLesen(join(ordner, 'format.yaml'), FFELDER, fehler), js = lies(join(ordner, 'format.js')), css = lies(join(ordner, 'format.css')), bsp = lies(join(ordner, 'beispiel.html'));
  if (!nameGueltig(name)) fehler.push('Der Ordner braucht einen Namen aus kleinen Buchstaben, Ziffern und Bindestrich.');
  if (EINGEBAUTE_TYPEN.includes(name)) fehler.push('So heisst schon ein fester Aufgabentyp.');
  if (inhalt) {
    for (const k of FFELDER) if (k !== 'felder' && !satz(inhalt[k])) fehler.push(`format.yaml: «${k}» fehlt.`);
    const f = inhalt.felder; if (f !== undefined && (!f || typeof f !== 'object' || Object.entries(f).some(([k, v]) => !/^data-[a-z-]+$/.test(k) || !satz(v)))) fehler.push('format.yaml: «felder» nennt Attribute und ihre Bezeichnung, z. B. data-ziel: Ziel in Franken.');
  }
  if (js === null) fehler.push('format.js fehlt.');
  else {
    if (!new RegExp(`Kurslab\\.typ\\(\\s*['"]${name}['"]`).test(js)) fehler.push(`format.js meldet das Format nicht an: Kurslab.typ('${name}', { … }).`);
    for (const [m, t] of VERBOTEN) if (m.test(js)) fehler.push(`format.js ${t}. Das ist nicht erlaubt.`);
  }
  if (bsp === null) fehler.push('beispiel.html fehlt.');
  else {
    if (!bsp.includes(`data-typ="${name}"`)) fehler.push(`beispiel.html benutzt data-typ="${name}" nicht.`);
    if (/<script\b|<html\b|<body\b/i.test(bsp)) fehler.push('beispiel.html enthält nur die Aufgabe, ohne <html>, <body> und <script>.');
  }
  if (css !== null) {
    const ohne = css.replace(/\/\*[\s\S]*?\*\//g, ''); if (/@import|url\(\s*['"]?(https?:)?\/\//i.test(ohne)) fehler.push('format.css lädt etwas von aussen.');
    // Jede Regel gilt nur im eigenen Format, sonst verändert ein Format den ganzen Kurs.
    const regeln = ohne.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@(media|supports|container)[^{]*\{/g, '');
    for (const [, sel] of regeln.matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const s of selektoren(sel)) if (!new RegExp(`\\[data-typ=["']?${name}["']?\\]`).test(s)) fehler.push(`format.css: «${s}» braucht [data-typ=${name}].`);
  }
  for (const [n, t] of [['format.js', js], ['beispiel.html', bsp]]) if (t && /ß/.test(t)) fehler.push(`${n}: Schweizer Schreibweise, ss statt Eszett.`);
  return { inhalt, fehler: [...new Set(fehler)] };
}
export const formate = () => sammeln('formate', formatLesen);
export const format = name => finden(formate(), name, 'Das Format');
// Welche Formate eine Lektion braucht, ohne die festen Typen und ohne Kommentare
export const formateIn = html => [...new Set([...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\sdata-typ\s*=\s*["']([^"']+)["']/g)].map(m => m[1]))].filter(n => nameGueltig(n) && !EINGEBAUTE_TYPEN.includes(n));

// ---- Layouts ----
const WERTE = ['farben', 'schrift', 'titelschrift', 'breite', 'ecken', 'logo', 'logo_alt', 'kopf', 'fuss'], LFELDER = ['name', 'zweck', 'basis', 'gesperrt', ...WERTE];
const STANDARD = Object.fromEntries([...readFileSync(join(WURZEL, 'scorm', 'kurslab.css'), 'utf8').matchAll(/--([a-z-]+): (#[0-9a-f]{3,6})/g)].map(m => [m[1], m[2]]));
export const FARBEN = Object.keys(STANDARD);
const hell = h => { const v = h.length === 4 ? [...h.slice(1)].map(c => c + c) : h.slice(1).match(/../g), [r, g, b] = v.map(x => { const c = parseInt(x, 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const kontrast = (a, b) => { const [x, y] = [hell(a), hell(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAARE = [['akzent-text', 'akzent'], ['akzent', 'flaeche'], ['akzent', 'grund'], ['akzent', 'akzent-hell'], ['text', 'flaeche'], ['text', 'grund'], ['text', 'akzent-hell'], ['text', 'gut-hell'], ['text', 'schlecht-hell'], ['leise', 'flaeche'], ['leise', 'grund'], ['gut', 'flaeche'], ['schlecht', 'flaeche']];
function layoutLesen(ordner, name) {
  const fehler = [], i = yamlLesen(join(ordner, 'layout.yaml'), LFELDER, fehler), css = lies(join(ordner, 'layout.css'));
  if (!nameGueltig(name)) fehler.push('Der Ordner braucht einen Namen aus kleinen Buchstaben, Ziffern und Bindestrich.'); if (!i) return { inhalt: i, fehler };
  for (const k of ['name', 'zweck']) if (!satz(i[k])) fehler.push(`«${k}» fehlt.`);
  if (i.farben !== undefined && (!i.farben || typeof i.farben !== 'object')) { fehler.push('«farben» ist eine Liste von Farbe: Wert.'); i.farben = {}; }
  for (const [k, v] of Object.entries(i.farben ?? {})) if (!FARBEN.includes(k)) fehler.push(`Die Farbe «${k}» gibt es nicht. Vorhanden: ${FARBEN.join(', ')}.`); else if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) fehler.push(`farben.${k} braucht einen Wert wie "#1f5f8b", in Anführungszeichen.`);
  for (const k of ['schrift', 'titelschrift']) if (i[k] !== undefined && !/^[\w\s,"'-]+$/.test(i[k])) fehler.push(`«${k}» nennt Schriften, mit Komma getrennt.`);
  for (const [k, von, bis] of [['breite', 480, 1400], ['ecken', 0, 32]]) if (i[k] !== undefined && !(typeof i[k] === 'number' && i[k] >= von && i[k] <= bis)) fehler.push(`«${k}» braucht eine Zahl von ${von} bis ${bis}.`);
  for (const k of ['logo_alt', 'kopf', 'fuss']) if (i[k] !== undefined && !satz(i[k])) fehler.push(`«${k}» ist ein Text.`);
  const sperrbar = [...WERTE, 'css', ...FARBEN.map(f => `farben.${f}`)];
  if (i.gesperrt !== undefined && (!Array.isArray(i.gesperrt) || i.gesperrt.some(k => !sperrbar.includes(k)))) { fehler.push('«gesperrt» nennt Felder, die ein abgeleitetes Layout nicht ändern darf, z. B. [logo, farben.akzent, css].'); i.gesperrt = []; }
  if (i.logo !== undefined) {
    if (!/^logo\.(svg|png)$/.test(i.logo) || !existsSync(join(ordner, i.logo))) fehler.push('«logo» ist logo.svg oder logo.png im Ordner des Layouts.');
    if (!satz(i.logo_alt)) fehler.push('«logo_alt» beschreibt das Logo, z. B. den Namen der Schule.');
  }
  const svg = lies(join(ordner, 'logo.svg')); if (svg && /<script|\son\w+\s*=|(?:href|src)\s*=\s*["'](?!#|data:image\/)/i.test(svg)) fehler.push('logo.svg enthält Skripte oder lädt etwas von aussen.');
  if (css && /@import|url\(\s*['"]?(https?:)?\/\//i.test(css)) fehler.push('layout.css lädt etwas von aussen.'); return { inhalt: i, fehler };
}
export const layouts = () => { const l = sammeln('layouts', layoutLesen); for (const x of l) if (!x.fehler.length) try { layoutAufloesen(x.name, l); } catch (e) { x.fehler.push(e.message); } return l; };
// Die Kette von der Schule bis zur Lehrperson: Spätere ändern frühere, ausser das Feld ist gesperrt.
export function layoutAufloesen(name, liste = sammeln('layouts', layoutLesen)) {
  const kette = [];
  for (let n = name; n; n = kette[0].inhalt.basis) {
    if (kette.some(x => x.name === n)) throw new Error(`Das Layout «${n}» baut auf sich selbst auf.`);
    if (kette.length > 4) throw new Error('Ein Layout hat höchstens fünf Ebenen.'); kette.unshift(finden(liste, n, 'Das Layout'));
  }
  const w = { farben: {} }, zu = new Map(); let css = '', logo = null;
  for (const x of kette) {
    const i = x.inhalt, eigenes = lies(join(x.ordner, 'layout.css')), setzt = [...WERTE.filter(k => i[k] !== undefined), ...Object.keys(i.farben ?? {}).map(f => `farben.${f}`), ...(eigenes ? ['css'] : [])];
    for (const k of setzt) if (zu.has(k)) throw new Error(`Das Layout «${zu.get(k)}» sperrt «${k}», «${x.name}» darf es nicht ändern.`);
    for (const k of WERTE) if (i[k] !== undefined) w[k] = k === 'farben' ? { ...w.farben, ...i.farben } : i[k];
    if (i.logo) logo = join(x.ordner, i.logo); if (eigenes) css += `\n/* ${x.name} */\n${eigenes.trim()}\n`; for (const k of i.gesperrt ?? []) zu.set(k, x.name);
  }
  const f = { ...STANDARD, ...w.farben }, schwach = PAARE.filter(([a, b]) => kontrast(f[a], f[b]) < 4.5);
  if (schwach.length) throw new Error(`Zu wenig Kontrast (mindestens 4,5 zu 1): ${schwach.map(([a, b]) => `${a} auf ${b} ${kontrast(f[a], f[b]).toFixed(1)}`).join(', ')}.`);
  const v = Object.entries(w.farben).map(([k, x]) => `--${k}: ${x}`);
  for (const k of ['schrift', 'titelschrift']) if (w[k]) v.push(`--${k}: ${w[k]}`); if (w.breite) v.push(`--breite: ${w.breite}px`); if (w.ecken !== undefined) v.push(`--ecken: ${w.ecken}px`, `--ecken-klein: ${Math.round(w.ecken * 0.75)}px`);
  const namen = kette.map(x => x.name);
  return { name, kette: namen, css: `/* Layout: ${namen.join(' → ')} */\n:root { ${v.join('; ')}; }\n${css}`, angaben: { kopf: w.kopf, fuss: w.fuss, ...(logo ? { logo: `logo${extname(logo)}`, logo_alt: w.logo_alt } : {}) }, logo };
}

// ---- Was ein Kurs davon braucht ----
// Rückgabe: { dateien: Map(Name im Paket → { pfad } oder { bytes }), formate: [Namen], layout: { name, angaben } | null, fehler }
export function zutaten(ordner, k, texte) {
  const dateien = new Map(), fehler = [], da = [], dazu = (n, p) => { if (existsSync(p)) dateien.set(n, { pfad: p }); };
  const gebraucht = [...new Set(texte.flatMap(formateIn))], sammlung = gebraucht.some(n => !existsSync(join(ordner, 'formate', n, 'format.js'))) ? formate() : [];
  for (const name of gebraucht) {
    let quelle = join(ordner, 'formate', name);
    if (!existsSync(join(quelle, 'format.js'))) { const x = sammlung.find(x => x.name === name); if (!x) continue; if (x.fehler.length) { fehler.push(`Das Format «${name}» ist fehlerhaft: ${x.fehler.join(' ')}`); continue; } quelle = x.ordner; }
    da.push(name); for (const d of ['format.js', 'format.css']) dazu(`formate/${name}/${d}`, join(quelle, d));
  }
  let layout = null; const l = k?.layout;
  if (l !== undefined && !nameGueltig(l)) fehler.push('kurs.yaml: «layout» braucht den Namen eines Layouts.');
  else if (l !== undefined) {
    const im = join(ordner, 'layouts', l), vor = `layouts/${l}/`;
    try {
      if (existsSync(join(im, 'angaben.json'))) { layout = { name: l, angaben: JSON.parse(readFileSync(join(im, 'angaben.json'), 'utf8')) }; for (const d of ['stil.css', 'angaben.json', 'logo.svg', 'logo.png']) dazu(vor + d, join(im, d)); }
      else {
        const x = layoutAufloesen(l); layout = { name: l, angaben: x.angaben };
        dateien.set(`${vor}stil.css`, { bytes: Buffer.from(x.css) }); dateien.set(`${vor}angaben.json`, { bytes: Buffer.from(JSON.stringify(x.angaben)) }); if (x.logo) dazu(vor + x.angaben.logo, x.logo);
      }
    } catch (x) { fehler.push(x.message); }
  }
  return { dateien, formate: da, layout, fehler };
}
// Legt die Kopien in den Kurs. Danach hängt er nicht mehr an der Sammlung.
export function einfrieren(ordner, z) { for (const [n, d] of z.dateien) { const p = join(ordner, n); if (existsSync(p)) continue; mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, d.bytes ?? readFileSync(d.pfad)); } }
// Wirft die Kopien weg, die es in der Sammlung gibt; beim nächsten Öffnen gilt deren neue Fassung.
export function auffrischen(ordner) {
  const neu = [];
  for (const [art, alle] of [['formate', formate()], ['layouts', layouts()]]) for (const n of unterordner(join(ordner, art))) if (alle.some(x => x.name === n && !x.fehler.length)) { rmSync(join(ordner, art, n), { recursive: true, force: true }); neu.push(n); }
  return neu;
}
// Verändert sich etwas in der Sammlung, soll die Werkstatt es zeigen.
export function sammlungMarke() {
  const t = []; for (const w of [WURZEL, eigener].filter(Boolean)) for (const a of ['formate', 'layouts']) for (const n of unterordner(join(w, a))) for (const d of [...FORMATDATEIEN, ...LAYOUTDATEIEN]) { const s = statSync(join(w, a, n, d), { throwIfNoEntry: false }); if (s) t.push(`${a}/${n}/${d}|${s.mtimeMs}|${s.size}`); }
  return t.join('\n');
}

// ---- Eigene Sammlung pflegen ----
const brauchtEigene = () => { if (!eigener) throw new Error('Es ist kein eigener Arbeitsordner gesetzt.'); };
export function sammlungSchreiben(art, name, datei, inhalt, ersetzen) {
  brauchtEigene(); const erlaubt = art === 'formate' ? FORMATDATEIEN : LAYOUTDATEIEN.filter(d => d !== 'logo.png');
  if (!nameGueltig(name) || !erlaubt.includes(datei)) throw new Error(`Name aus kleinen Buchstaben, Ziffern und Bindestrich; Dateien: ${erlaubt.join(', ')}.`);
  if (existsSync(join(WURZEL, art, name))) throw new Error(`«${name}» ist eingebaut. Unter einem eigenen Namen speichern.`);
  const p = join(eigener, art, name, datei); if (existsSync(p) && !ersetzen) throw new Error(`${p} besteht schon. Zuerst lesen, dann mit «ersetzen: true».`);
  mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, inhalt); return p;
}
const summe = ordner => { const h = createHash('sha256'); for (const n of FORMATDATEIEN) if (existsSync(join(ordner, n))) h.update(n).update(readFileSync(join(ordner, n))); return h.digest('hex').slice(0, 16); };
const zettel = () => join(eigener, 'formate', '.geprueft.json'), gemerkt = () => { try { return JSON.parse(readFileSync(zettel(), 'utf8')); } catch { return {}; } };
export const alsGeprueft = x => { if (x.eigen) writeFileSync(zettel(), `${JSON.stringify({ ...gemerkt(), [x.name]: summe(x.ordner) }, null, 1)}\n`); };
export const istGeprueft = x => !x.eigen || gemerkt()[x.name] === summe(x.ordner);

export const REPO = 'https://github.com/allgemeinbildung/lms-kurslab';
const ARTEN = { formate: 'Format', layouts: 'Layout', rezepte: 'Rezept', kursrezepte: 'Kursrezept' };
// Bereitet einen Vorschlag fürs gemeinsame Repo vor: ein Ordner zum Hochladen und der Text dazu. Verschickt wird hier nichts.
export function vorschlagVorbereiten(art, name, text) {
  brauchtEigene(); const rezept = /rezepte$/.test(art), quelle = join(eigener, art, rezept ? `${name}.yaml` : name);
  if (!ARTEN[art] || !nameGueltig(name) || !existsSync(quelle)) throw new Error(`In deiner Sammlung gibt es ${art}/${name} nicht.`);
  if (!rezept) { const x = finden(art === 'formate' ? formate() : layouts(), name, `Das ${ARTEN[art]}`); if (art === 'formate' && !istGeprueft(x)) throw new Error(`Das Format «${name}» ist in dieser Fassung noch nicht geprüft: zuerst kurslab_format_pruefen.`); }
  const ziel = join(eigener, 'zum-hochladen', `${art}-${name}`), hinein = rezept ? ziel : join(ziel, name); rmSync(ziel, { recursive: true, force: true }); mkdirSync(hinein, { recursive: true });
  if (rezept) cpSync(quelle, join(ziel, `${name}.yaml`)); else for (const d of art === 'formate' ? FORMATDATEIEN : LAYOUTDATEIEN) if (existsSync(join(quelle, d))) cpSync(join(quelle, d), join(hinein, d));
  const beschreibung = `${text.trim()}\n\n- Enthält keine Namen, Noten oder Texte von Lernenden\n- Eigener Text und eigener Code, einverstanden mit der MIT-Lizenz\n`;
  return { ziel, titel: `${ARTEN[art]}: ${name}`, beschreibung, adresse: `${REPO}/upload/main/${art}` };
}
