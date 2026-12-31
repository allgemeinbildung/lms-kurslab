// SCORM-Kurse aus freiem HTML, ohne H5P: Ein Ordner mit kurs.yaml und einer HTML-Datei pro Lektion wird ein Paket mit einem
// Eintrag (SCO) pro Lektion. Der Chat schreibt das HTML, die Laufzeit scorm/kurslab.js meldet Punkte und Lernstand.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { ZipReader, ZipWriter, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js';
import { slugVon } from './bauen.mjs';
import { innerhalb } from './gemeinsam.mjs';
import { einfrieren, formate, formateIn, istGeprueft, zutaten } from './bibliothek.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LAUFZEIT = { 'kurslab.js': join(WURZEL, 'scorm', 'kurslab.js'), 'kurslab.css': join(WURZEL, 'scorm', 'kurslab.css') };
const OFFEN = 'TODO', rund = n => Math.round(n * 100) / 100;
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---- Rezepte: ein Ablauf pro Datei. Eigene liegen in <Arbeitsordner>/kursrezepte und ersetzen nie ein eingebautes. ----
const EINGEBAUT = join(WURZEL, 'kursrezepte');
export function kursrezeptPruefen(r) {
  if (!r || typeof r !== 'object') return ['Die Datei enthält kein Rezept.'];
  const f = ['name', 'zweck'].filter(k => typeof r[k] !== 'string' || !r[k].trim()).map(k => `«${k}» fehlt.`);
  if (!Array.isArray(r.lektionen) || !r.lektionen.length) return [...f, 'Das Rezept hat keine Lektionen.'];
  r.lektionen.forEach((l, i) => { for (const k of ['titel', 'auftrag']) if (typeof l?.[k] !== 'string' || !l[k].trim()) f.push(`Lektion ${i + 1}: «${k}» fehlt.`); });
  if (r.regeln !== undefined && (!Array.isArray(r.regeln) || r.regeln.some(x => typeof x !== 'string'))) f.push('«regeln» ist eine Liste von Sätzen.');
  return f;
}
export function kursrezepte(eigene) {
  const aus = [];
  for (const ordner of [EINGEBAUT, ...(eigene && resolve(eigene) !== EINGEBAUT ? [resolve(eigene)] : [])]) for (const d of existsSync(ordner) ? readdirSync(ordner).filter(d => d.endsWith('.yaml')).sort() : []) {
    const name = d.slice(0, -5); let inhalt = null, fehler;
    try { inhalt = parse(readFileSync(join(ordner, d), 'utf8')); fehler = kursrezeptPruefen(inhalt); } catch (x) { fehler = [`Kein gültiges YAML: ${x.message.split('\n')[0]}`]; }
    if (aus.some(r => r.name === name)) fehler = ['Es gibt schon ein eingebautes Rezept mit diesem Namen; bitte umbenennen.'];
    aus.push({ name, eigen: ordner !== EINGEBAUT, inhalt, fehler, zweck: inhalt?.zweck ?? '' });
  }
  return aus;
}
export function kursrezept(name, eigene) {
  const alle = kursrezepte(eigene), r = alle.find(r => r.name === name);
  if (!r) throw new Error(`Das Kursrezept «${name}» gibt es nicht. Vorhanden: ${alle.filter(r => !r.fehler.length).map(r => r.name).join(', ')}`);
  if (r.fehler.length) throw new Error(`Das Kursrezept «${name}» ist fehlerhaft: ${r.fehler.join(' ')}`);
  return r.inhalt;
}
export function kursrezeptSpeichern(r, eigene) {
  const fehler = kursrezeptPruefen(r); if (fehler.length) throw new Error(fehler.join(' '));
  const slug = slugVon(r.name); if (kursrezepte(eigene).some(x => x.name === slug)) throw new Error(`Das Kursrezept «${slug}» gibt es schon, nichts geschrieben.`);
  mkdirSync(eigene, { recursive: true }); const datei = join(eigene, `${slug}.yaml`); writeFileSync(datei, stringify(r, { lineWidth: 0 }), { flag: 'wx' }); return { slug, datei };
}

const geruestHtml = (titel, auftrag, regeln) => `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${xml(titel)}</title>
<link rel="stylesheet" href="kurslab.css">
</head>
<body>
<main>
<h1>${xml(titel)}</h1>
<!-- ${OFFEN}: ${[auftrag, ...regeln].join('\n').replace(/--/g, '–').replace(/\n/g, '\n     ')}
     Diesen Kommentar am Schluss löschen. -->
</main>
</body>
</html>
`;
// Legt kurs.yaml und je Lektion eine Seite mit dem Auftrag aus dem Rezept an. Überschreibt nichts.
// Titel der Lehrperson ersetzen die des Rezepts; die Lektion mit «wiederholen» trägt die zusätzlichen.
export function kursAnlegen(datei, { titel, rezept: name, lektionen, layout }, eigene) {
  const ordner = dirname(resolve(datei)), r = kursrezept(name, eigene), vorlage = r.lektionen, w = vorlage.findIndex(l => l.wiederholen);
  if (existsSync(ordner) && readdirSync(ordner).some(d => d !== 'steckbrief.md')) throw new Error(`Der Ordner ${ordner} ist nicht leer, nichts geschrieben.`);
  const wahl = lektionen?.length ? lektionen : vorlage.map(l => l.titel), mehr = wahl.length - vorlage.length, muster = vorlage.map(l => l.titel).join(', ');
  if (mehr < 0) throw new Error(`Das Rezept «${name}» hat ${vorlage.length} Lektionen (${muster}), angegeben sind ${wahl.length} Titel.`);
  if (mehr > 0 && w < 0) throw new Error(`Das Rezept «${name}» hat genau ${vorlage.length === 1 ? 'eine Lektion' : `${vorlage.length} Lektionen`} (${muster}).`);
  const von = mehr ? [...vorlage.slice(0, w + 1), ...Array(mehr).fill(vorlage[w]), ...vorlage.slice(w + 1)] : vorlage;
  const liste = wahl.map((t, i) => ({ datei: `${String(i + 1).padStart(2, '0')}-${slugVon(t).slice(0, 40).replace(/-+$/, '')}.html`, titel: t, auftrag: von[i].auftrag }));
  mkdirSync(join(ordner, 'medien'), { recursive: true });
  writeFileSync(resolve(datei), stringify({ titel, rezept: name, bestehen: r.bestehen ?? 60, freitext_punkte: 1, ...(layout ? { layout } : {}), lektionen: liste.map(l => ({ datei: l.datei, titel: l.titel })) }, { lineWidth: 0 }), { flag: 'wx' });
  for (const l of liste) writeFileSync(join(ordner, l.datei), geruestHtml(l.titel, l.auftrag.trim(), r.regeln ?? []), { flag: 'wx' });
  return liste;
}

// ---- Lesen und prüfen (ohne Browser) ----
const FELDER = ['titel', 'rezept', 'bestehen', 'freitext_punkte', 'einzelantworten', 'layout', 'lektionen'], LFELDER = ['datei', 'titel', 'gewicht'];
export function kursLesen(datei) {
  const p = resolve(datei), ordner = dirname(p), fehler = [], f = t => fehler.push(`kurs.yaml: ${t}`); let k;
  try { k = parse(readFileSync(p, 'utf8')); } catch (x) { return { ordner, k: null, fehler: [x.code === 'ENOENT' ? `Die Datei ${p} gibt es nicht.` : `kurs.yaml ist nicht lesbar: ${x.message.split('\n')[0]}`] }; }
  if (!k || typeof k !== 'object' || Array.isArray(k)) return { ordner, k: null, fehler: ['kurs.yaml enthält keinen Kurs.'] };
  for (const x of Object.keys(k)) if (!FELDER.includes(x)) f(`Das Feld «${x}» gibt es nicht. Vorhanden: ${FELDER.join(', ')}`);
  if (typeof k.titel !== 'string' || !k.titel.trim()) { f('«titel» fehlt.'); k.titel = 'Kurs'; }
  const zahl = (w, name, bis) => { if (typeof w !== 'number' || !(w >= 0 && w <= bis)) f(`«${name}» braucht eine Zahl von 0 bis ${bis}.`); };
  k.bestehen ??= 60; k.freitext_punkte ??= 1; zahl(k.bestehen, 'bestehen', 100); zahl(k.freitext_punkte, 'freitext_punkte', 100);
  k.einzelantworten ??= true; if (typeof k.einzelantworten !== 'boolean') f('«einzelantworten» ist true oder false.');
  if (!Array.isArray(k.lektionen) || !k.lektionen.length) { f('«lektionen» fehlt.'); k.lektionen = []; }
  k.lektionen = k.lektionen.filter((l, i) => {
    const wo = `Lektion ${i + 1}`; if (!l || typeof l !== 'object') { f(`${wo}: braucht «datei» und «titel».`); return false; }
    for (const x of Object.keys(l)) if (!LFELDER.includes(x)) f(`${wo}: Das Feld «${x}» gibt es nicht. Vorhanden: ${LFELDER.join(', ')}`);
    if (typeof l.titel !== 'string' || !l.titel.trim()) { f(`${wo}: «titel» fehlt.`); l.titel = wo; }
    if (l.gewicht !== undefined) zahl(l.gewicht, `gewicht (${wo})`, 1000);
    if (typeof l.datei !== 'string' || !/^[a-z0-9][a-z0-9_-]*\.html$/.test(l.datei)) { f(`${wo}: «datei» braucht einen Namen wie 01-einstieg.html, direkt neben kurs.yaml.`); return false; }
    if (!existsSync(join(ordner, l.datei))) { f(`${wo}: ${l.datei} gibt es nicht.`); return false; }
    return true;
  });
  const namen = k.lektionen.map(l => l.datei); for (const n of new Set(namen.filter((x, i) => namen.indexOf(x) !== i))) f(`${n} steht zweimal in den Lektionen.`);
  const mit = k.lektionen.filter(l => l.gewicht !== undefined).length; if (mit && mit < k.lektionen.length) f('«gewicht» bei allen Lektionen angeben oder bei keiner.');
  return { ordner, k, fehler };
}

const NICHT = new Set(['kurs.yaml', 'kurs.kommentare.json', 'kurs.kommentare.json.neu', 'steckbrief.md', 'formate', 'layouts', 'ausgabe', 'node_modules', 'kurslab.js', 'imsmanifest.xml', 'Thumbs.db', 'desktop.ini']);
// Alle Dateien des Kurses. Eine eigene kurslab.css im Ordner ersetzt die mitgelieferte.
export function kursDateien(ordner) {
  const aus = [];
  (function gehe(o, tiefe) {
    for (const e of readdirSync(o, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.name.startsWith('.') || e.isSymbolicLink() || (!tiefe && NICHT.has(e.name))) continue;
      const p = join(o, e.name); if (!innerhalb(p, [ordner])) continue;
      if (e.isDirectory()) gehe(p, tiefe + 1); else aus.push({ name: relative(ordner, p).split('\\').join('/'), pfad: p, groesse: statSync(p).size });
    }
  })(ordner, 0);
  return aus;
}
// Formate und Layout eines Kurses, und alles zusammen, wie es ins Paket geht: Name → { pfad } oder { bytes }
export const kursZutaten = (ordner, k) => zutaten(ordner, k, (k?.lektionen ?? []).map(l => readFileSync(join(ordner, l.datei), 'utf8')));
export const kursInhalt = (ordner, k, zu = kursZutaten(ordner, k)) => new Map([...Object.entries(LAUFZEIT).map(([n, p]) => [n, { pfad: p }]), ...zu.dateien, ...kursDateien(ordner).map(d => [d.name, { pfad: d.pfad }])]);
export const inhaltLesen = d => d.bytes ?? readFileSync(d.pfad);
export function kursEinfrieren(datei) { const { ordner, k } = kursLesen(datei); if (k) einfrieren(ordner, kursZutaten(ordner, k)); }
const attr = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? m[1] ?? m[2] : null; };
const FREMD = /^(https?:)?\/\//i;
export function kursBefunde(datei) {
  const { ordner, k, fehler } = kursLesen(datei), hinweise = []; if (!k) return { ordner, k, fehler, hinweise };
  const dateien = kursDateien(ordner), lektionen = new Set(k.lektionen.map(l => l.datei)), texte = new Map(dateien.filter(d => /\.(html?|m?js|css|svg)$/i.test(d.name)).map(d => [d.name, readFileSync(d.pfad, 'utf8')]));
  const zu = kursZutaten(ordner, k); fehler.push(...zu.fehler);
  if (zu.formate.length) for (const x of formate()) if (zu.formate.includes(x.name) && !istGeprueft(x)) hinweise.push(`Das eigene Format «${x.name}» ist in dieser Fassung noch nicht geprüft: kurslab_format_pruefen.`);
  for (const [name, roh] of texte) {
    const f = t => fehler.push(`${name}: ${t}`), h = t => hinweise.push(`${name}: ${t}`), t = roh.replace(/<!--[\s\S]*?-->/g, ''), tags = n => [...t.matchAll(new RegExp(`<(?:${n})\\b[^>]*>`, 'gi'))].map(m => m[0]);
    if (/ß/.test(t)) f('Schweizer Schreibweise: ss statt Eszett.');
    if (roh.includes(OFFEN)) f('Hier steht noch ein TODO aus dem Gerüst.');
    if (/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|open)\s*\([^)]{0,40}['"`](https?|wss?):/.test(t.replace(/window\.open/g, ''))) f('Der Kurs darf nichts an fremde Server senden.');
    if (/\.css$/i.test(name) && /(@import|url\()\s*(url\()?['"]?(https?:)?\/\//i.test(t)) h('Der Stil lädt etwas von aussen. Schriften und Bilder in den Ordner legen.');
    if (/\.(css|svg)$/i.test(name)) continue;
    for (const tag of tags('script')) if (FREMD.test(attr(tag, 'src') ?? '')) f(`Fremdes Skript ${attr(tag, 'src')}. Skripte gehören in den Ordner des Kurses.`);
    if (!/\.html?$/i.test(name)) continue;
    if (!lektionen.has(name)) { h('Diese Seite steht nicht in kurs.yaml und wird keine Lektion.'); continue; }
    if (!tags('html').some(x => attr(x, 'lang'))) f('<html lang="de"> fehlt.');
    if (!tags('head').length || !/<\/head>/i.test(t)) f('<head> fehlt.');
    if (!tags('meta').some(x => attr(x, 'name') === 'viewport')) f('<meta name="viewport" …> fehlt, auf dem Handy ist sonst alles winzig.');
    if (!tags('h1').length) h('Es fehlt eine Überschrift <h1>.');
    for (const tag of tags('img')) if (attr(tag, 'alt') === null) f(`Bild ohne Alternativtext: ${attr(tag, 'src') ?? ''}`);
    for (const tag of tags('iframe')) if (!attr(tag, 'title')) f(`Eingebetteter Rahmen ohne «title»: ${attr(tag, 'src') ?? ''}`);
    // Wer im Rahmen des LMS weggeht, verliert die Verbindung: Nur neue Fenster und Sprünge auf derselben Seite sind erlaubt.
    for (const tag of tags('a')) {
      const z = attr(tag, 'href'); if (!z || z.startsWith('#') || /^(mailto|tel):/i.test(z) || attr(tag, 'target') === '_blank' || /\sdownload\b/i.test(tag)) continue;
      f(`Der Link auf ${z} beendet die Lektion. ${FREMD.test(z) ? 'target="_blank" setzen.' : 'Für eine Datei «download» setzen. Zwischen Lektionen wechselt das LMS; für Seiten in einer Lektion data-seite benutzen.'}`);
    }
    for (const tag of tags('img|audio|video|source')) if (FREMD.test(attr(tag, 'src') ?? '')) h(`${attr(tag, 'src')} bleibt beim Anbieter und braucht Netz.`);
  }
  const alles = [...texte.values()].join('\n');
  for (const d of dateien) {
    if (/[^A-Za-z0-9._/-]/.test(d.name)) fehler.push(`${d.name}: Dateinamen ohne Leerzeichen, Umlaute und Sonderzeichen.`);
    const lizenz = d.name.endsWith('.json') && dateien.some(x => x.name === d.name.slice(0, -5));
    if (!/\.html?$/i.test(d.name) && !lizenz && !alles.includes(basename(d.name))) hinweise.push(`${d.name} wird nirgends benutzt, geht aber ins Paket. Löschen, falls es Lösungen oder Entwürfe sind.`);
  }
  const mb = dateien.reduce((s, d) => s + d.groesse, 0) / 1e6; if (mb > 100) hinweise.push(`Der Kurs ist ${Math.round(mb)} MB gross. Filme besser verlinken.`);
  return { ordner, k, fehler, hinweise };
}

// ---- Packen ----
const kennung = k => `kurslab-${slugVon(k.titel).slice(0, 60)}`;
// Setzt die Angaben des Kurses und die Laufzeit als erstes Skript in eine Lektion.
export function lektionFertig(html, k, l, gewicht, zu = { formate: [], layout: null, dateien: new Map() }) {
  const metas = { id: `${kennung(k)}/${l.datei.slice(0, -5)}`, titel: l.titel, gewicht, bestehen: k.bestehen, freitext: k.freitext_punkte, lektionen: k.lektionen.length, einzelantworten: k.einzelantworten === false ? 0 : 1 }, y = zu.layout?.angaben;
  if (y) Object.assign(metas, { layout: zu.layout.name, ...(y.kopf ? { kopf: y.kopf } : {}), ...(y.fuss ? { fuss: y.fuss } : {}), ...(y.logo ? { logo: `layouts/${zu.layout.name}/${y.logo}`, 'logo-alt': y.logo_alt ?? '' } : {}) });
  const gebraucht = formateIn(html).filter(n => zu.formate.includes(n)), stil = n => (zu.dateien.has(n) ? `\n<link rel="stylesheet" href="${n}">` : '');
  const stile = (y ? stil(`layouts/${zu.layout.name}/stil.css`) : '') + gebraucht.map(n => stil(`formate/${n}/format.css`)).join(''), GRUND = /<link\b[^>]*\bhref=["']kurslab\.css["'][^>]*>/i, mit = GRUND.test(html);
  const kopf = Object.entries(metas).map(([n, w]) => `\n<meta name="kurslab-${n}" content="${xml(w)}">`).join('');
  // Layout und Formate kommen direkt nach dem Grundstil: Der eigene Stil einer Lektion gewinnt.
  return html.replace(GRUND, m => m + stile).replace(/<script\b[^>]*\bsrc=["'][^"']*kurslab\.js["'][^>]*>\s*<\/script>/gi, '').replace(/<head\b[^>]*>/i, m => `${m}\n<meta charset="utf-8">${kopf}${mit ? '' : stile}\n<script src="kurslab.js"></script>${gebraucht.map(n => `\n<script src="formate/${n}/format.js"></script>`).join('')}`);
}
// Punkte je Lektion → Anteile, die zusammen genau 100 ergeben: Jeder Punkt zählt im ganzen Kurs gleich viel, ausser kurs.yaml nennt «gewicht».
export function gewichte(k, maxima) {
  const roh = k.lektionen.map((l, i) => (maxima[i] > 0 ? l.gewicht ?? maxima[i] : 0)), summe = roh.reduce((a, b) => a + b, 0); if (!summe) return roh.map(() => 0);
  const g = roh.map(x => rund(x / summe * 100)), letzte = roh.findLastIndex(x => x > 0); g[letzte] = rund(g[letzte] + 100 - g.reduce((a, b) => a + b, 0)); return g;
}
export function manifest(k, g, namen) {
  const geteilt = namen.filter(n => !k.lektionen.some(l => l.datei === n));
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${kennung(k)}" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="kurs">
    <organization identifier="kurs">
      <title>${xml(k.titel)}</title>
${k.lektionen.map((l, i) => `      <item identifier="lektion${i + 1}" identifierref="sco${i + 1}" isvisible="true">
        <title>${xml(l.titel)}</title>${g[i] > 0 ? `\n        <adlcp:masteryscore>${rund(g[i] * k.bestehen / 100)}</adlcp:masteryscore>` : ''}
      </item>`).join('\n')}
    </organization>
  </organizations>
  <resources>
${k.lektionen.map((l, i) => `    <resource identifier="sco${i + 1}" type="webcontent" adlcp:scormtype="sco" href="${l.datei}">
      <file href="${l.datei}"/>
      <dependency identifierref="gemeinsam"/>
    </resource>`).join('\n')}
    <resource identifier="gemeinsam" type="webcontent" adlcp:scormtype="asset">
${geteilt.map(n => `      <file href="${xml(n)}"/>`).join('\n')}
    </resource>
  </resources>
</manifest>
`;
}
// Das Paket als Bytes: genau das, was danach geprüft und gespeichert wird.
export async function kursPacken({ ordner, k }, g) {
  const zu = kursZutaten(ordner, k), inhalt = new Map([...kursInhalt(ordner, k, zu)].map(([n, d]) => [n, inhaltLesen(d)]));
  k.lektionen.forEach((l, i) => inhalt.set(l.datei, Buffer.from(lektionFertig(inhalt.get(l.datei).toString('utf8'), k, l, g[i], zu))));
  const w = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await w.add('imsmanifest.xml', new Uint8ArrayReader(Buffer.from(manifest(k, g, [...inhalt.keys()]))));
  for (const [n, b] of inhalt) await w.add(n, new Uint8ArrayReader(b), /\.(jpe?g|png|webp|mp[34]|m4a|zip|docx|xlsx|pptx)$/i.test(n) ? { level: 0 } : {});
  return Buffer.from(await w.close());
}
export async function zipLesen(bytes) {
  const l = new ZipReader(new Uint8ArrayReader(new Uint8Array(bytes)), { useWebWorkers: false }), m = new Map();
  for (const e of await l.getEntries()) if (!e.directory) m.set(e.filename, Buffer.from(await e.getData(new Uint8ArrayWriter())));
  await l.close(); return m;
}
export const olatKurs = (k, punkte) => `In OLAT: Kursbaustein «SCORM 1.2», das Zip importieren. ${punkte ? `«Score übertragen», maximale Punktzahl 100, Punkte zum Bestehen ${k.bestehen}` : '«Passed übertragen» (der Kurs hat keine Punkte)'}. ${k.lektionen.length > 1 ? 'Modul-Menü und Navigationsknöpfe eingeschaltet lassen: Damit wechseln die Lernenden die Lektion.' : 'Modul-Menü und Navigationsknöpfe ausschalten, der Kurs hat eine Lektion.'}`;
