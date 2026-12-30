// Einheit (YAML: Inhalt) → H5P-Quelle (JSON). Bausteine liegen in bausteine/, Rezepte in rezepte/, Profile in profile/.
// Dieselbe Einheit ergibt zwei Quellen: ziel «h5p» (Lumi, Moodle, eigener Server) und «scorm» (OLAT).
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, stringify } from 'yaml';
import { slugVon } from './bauen.mjs';
import { bilderZeichnen } from './bilder.mjs';
import { HOECHSTENS, pdfAuszug, pdfBekannt, pdfLesen, seitenwahl } from './pdf.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');

export const BAUSTEINE = {};
for (const d of readdirSync(join(WURZEL, 'bausteine')).filter(d => d.endsWith('.mjs')).sort()) {
  for (const [name, b] of Object.entries(await import(pathToFileURL(join(WURZEL, 'bausteine', d))))) {
    const art = b.art ?? name;
    if (BAUSTEINE[art]) throw new Error(`Baustein «${art}» gibt es doppelt`);
    BAUSTEINE[art] = { ...b, art };
  }
}

const liste = ordner => readdirSync(join(WURZEL, ordner)).filter(d => d.endsWith('.yaml')).map(d => d.slice(0, -5)).sort();
export const profile = () => [...new Set([...liste('profile'), ...eigeneProfile()])];
function lesen(ordner, name) {
  if (!liste(ordner).includes(name)) throw new Error(`«${name}» gibt es in ${ordner}/ nicht. Vorhanden: ${liste(ordner).join(', ')}`);
  return parse(readFileSync(join(WURZEL, ordner, `${name}.yaml`), 'utf8'));
}

// Rezepte: die eingebauten und dazu eigene aus einem zweiten Ordner. Ein eigenes ersetzt nie ein eingebautes.
let eigener = null;
export const eigeneRezepte = ordner => { eigener = ordner && resolve(ordner) !== join(WURZEL, 'rezepte') ? resolve(ordner) : null; };
export function rezeptPruefen(r) {
  const f = [];
  if (!r || typeof r !== 'object') return ['Die Datei enthält kein Rezept.'];
  if (!r.name) f.push('«name» fehlt.');
  if (!r.zweck) f.push('«zweck» fehlt.');
  if (!Array.isArray(r.kapitel) || !r.kapitel.length) return [...f, 'Das Rezept hat keine Kapitel.'];
  r.kapitel.forEach((k, i) => {
    if (!k?.titel) f.push(`Kapitel ${i + 1} hat keinen Titel.`);
    if (!Array.isArray(k?.bausteine) || !k.bausteine.length) f.push(`Kapitel ${i + 1} hat keine Bausteine.`);
    else for (const b of k.bausteine) if (!BAUSTEINE[b?.art]) f.push(`Kapitel ${i + 1}: Den Baustein «${b?.art}» gibt es nicht.`);
  });
  return f;
}
// Alle Rezepte mit Herkunft; ein fehlerhaftes steht mit «fehler» in der Liste und hält die anderen nicht auf.
export function rezeptListe() {
  const aus = [];
  for (const ordner of [join(WURZEL, 'rezepte'), eigener]) {
    if (!ordner || !existsSync(ordner)) continue;
    for (const d of readdirSync(ordner).filter(d => d.endsWith('.yaml')).sort()) {
      const name = d.slice(0, -5), eigen = ordner === eigener; let inhalt = null, fehler = [];
      try { inhalt = parse(readFileSync(join(ordner, d), 'utf8')); fehler = rezeptPruefen(inhalt); } catch (x) { fehler = [`Kein gültiges YAML: ${x.message.split('\n')[0]}`]; }
      if (aus.some(r => r.name === name)) fehler = ['Es gibt schon ein eingebautes Rezept mit diesem Namen; bitte umbenennen.'];
      aus.push({ name, eigen, datei: join(ordner, d), inhalt, fehler, zweck: inhalt?.zweck ?? '' });
    }
  }
  return aus;
}
export const rezepte = () => rezeptListe().filter(r => !r.fehler.length).map(r => r.name);
export function rezept(name) {
  const alle = rezeptListe(), r = alle.find(r => r.name === name);
  if (!r) throw new Error(`Das Rezept «${name}» gibt es nicht. Vorhanden: ${alle.filter(r => !r.fehler.length).map(r => r.name).join(', ')}`);
  if (r.fehler.length) throw new Error(`Das Rezept «${name}» ist fehlerhaft: ${r.fehler.join(' ')}`);
  return r.inhalt;
}
// Aus einer Einheit wird ein Ablauf: Kapitel und Bausteine, ohne den Inhalt.
export function rezeptAus(e, { name, zweck }) {
  return { name, zweck, kapitel: e.kapitel.map(k => ({ titel: k.titel, bausteine: k.bausteine.map(b => ({ art: b.art, ...(b.zu ? { vorgabe: { zu: b.zu } } : {}) })) })) };
}
export function rezeptSpeichern(e, ordner, { name, zweck }) {
  const slug = slugVon(name), r = rezeptAus(e, { name, zweck }), fehler = rezeptPruefen(r);
  if (fehler.length) throw new Error(fehler.join(' '));
  if (rezeptListe().some(x => x.name === slug)) throw new Error(`Das Rezept «${slug}» gibt es schon, nichts geschrieben.`);
  mkdirSync(ordner, { recursive: true });
  const datei = join(ordner, `${slug}.yaml`); writeFileSync(datei, stringify(r, { lineWidth: 0 }), { flag: 'wx' });
  return { slug, datei };
}
// Persönliche Angaben der Lehrperson: <Arbeitsordner>/profil.yaml. Reihenfolge: standard, persönlich, dann das Profil der Einheit.
const PERSOENLICH = { autor: w => (w.trim() ? null : 'ist leer'), farbe: w => (/^#[0-9a-f]{6}$/i.test(w) ? null : 'braucht die Form #002f6c') };
let eigenes = null, profilOrdner = null;
export const eigenesProfil = ordner => { eigenes = ordner ? join(resolve(ordner), 'profil.yaml') : null; profilOrdner = ordner ? join(resolve(ordner), 'profile') : null; };
// Eigene Gestaltungen (z. B. für eine Serie) liegen in <Arbeitsordner>/profile/<name>.yaml. Ein eingebautes geht vor.
const eigeneProfile = () => (profilOrdner && existsSync(profilOrdner) ? readdirSync(profilOrdner).filter(d => d.endsWith('.yaml')).map(d => d.slice(0, -5)) : []);
function profilLesen(name) {
  if (liste('profile').includes(name) || !eigeneProfile().includes(name)) return { ...lesen('profile', name), ordner: join(WURZEL, 'profile') };
  try { return { ...parse(readFileSync(join(profilOrdner, `${name}.yaml`), 'utf8')), ordner: profilOrdner }; } catch (x) { throw new Error(`Das Profil «${name}» ist nicht lesbar: ${x.message.split('\n')[0]}`); }
}
export function persoenlich() {
  if (!eigenes || !existsSync(eigenes)) return {};
  let p; try { p = parse(readFileSync(eigenes, 'utf8')) ?? {}; } catch (x) { throw new Error(`${eigenes} ist nicht lesbar: ${x.message.split('\n')[0]}`); }
  return persoenlichPruefen(p);
}
function persoenlichPruefen(p) {
  if (typeof p !== 'object' || Array.isArray(p)) throw new Error('profil.yaml: Es braucht Zeilen wie «autor: Vorname Name».');
  for (const [k, w] of Object.entries(p)) {
    if (!Object.hasOwn(PERSOENLICH, k)) throw new Error(`profil.yaml: Das Feld «${k}» gibt es nicht. Vorhanden: ${Object.keys(PERSOENLICH).join(', ')}`);
    const f = typeof w === 'string' ? PERSOENLICH[k](w) : 'braucht einen Text (Farbe in Anführungszeichen)'; if (f) throw new Error(`profil.yaml: «${k}» ${f}.`);
  }
  return p;
}
export function persoenlichSpeichern(neu) {
  const p = persoenlichPruefen({ ...persoenlich(), ...neu }); mkdirSync(dirname(eigenes), { recursive: true });
  writeFileSync(eigenes, `# Persönliche Angaben für lms-kurslab; stehen in jeder Einheit aus diesem Ordner.\n${stringify(p)}`); return { datei: eigenes, profil: p };
}
export const profil = name => ({ ...lesen('profile', 'standard'), ...persoenlich(), ...(name && name !== 'standard' ? profilLesen(name) : {}) });

const OFFEN = 'TODO: ';
// Diese Felder steuern den Bau und bekommen im Gerüst kein TODO.
const FEST = new Set(['art', 'zu', 'gewicht', 'zeilen', 'hoehe', 'mitte', 'wahr', 'start', 'pflicht', 'zeigen', 'mindestens', 'auswahl', 'lesetext', 'herunterladen', 'zeit', 'bis', 'zurueck', 'dauer']);
const mitTodo = (w, k) => (FEST.has(k) ? w : typeof w === 'string' ? OFFEN + w : Array.isArray(w) ? w.map(x => mitTodo(x)) : w && typeof w === 'object' ? Object.fromEntries(Object.entries(w).map(([a, b]) => [a, mitTodo(b, a)])) : w);

// Gerüst einer neuen Einheit: jedes Feld ist mit einem Beispiel gefüllt, das ersetzt werden muss.
export function geruest(name, { ohne = [], profil: p = 'standard' } = {}) {
  const r = rezept(name);
  const arten = r.kapitel.flatMap(k => k.bausteine.map(b => b.art));
  for (const o of ohne) if (!arten.includes(o) && !r.kapitel.some(k => k.titel === o)) throw new Error(`«${o}» kommt im Rezept «${name}» nicht vor`);
  const kapitel = r.kapitel.filter(k => !ohne.includes(k.titel)).map(k => ({
    titel: k.titel,
    bausteine: k.bausteine.filter(b => !ohne.includes(b.art)).map(b => ({ art: b.art, ...mitTodo({ ...BAUSTEINE[b.art].beispiel }), ...(b.vorgabe ?? {}) })),
  })).filter(k => k.bausteine.length);
  return stringify({ titel: OFFEN + 'Titel der Einheit', profil: p, rezept: name, ...(ohne.length ? { ohne } : {}), kapitel }, { lineWidth: 0 });
}

export function einheitPruefen(e) {
  const fehler = [], warnungen = [];
  const f = (pfad, text) => fehler.push({ regel: 'einheit', pfad, text });
  if (!e || typeof e !== 'object') return { fehler: [{ regel: 'einheit', pfad: '', text: 'Die Datei enthält keine Einheit.' }], warnungen };
  for (const k of Object.keys(e)) if (!['titel', 'profil', 'rezept', 'ohne', 'deckblatt', 'kapitel'].includes(k)) f(k, `Unbekanntes Feld «${k}».`);
  if (!e.titel) f('titel', 'Der Titel fehlt.');
  if (!Array.isArray(e.kapitel) || !e.kapitel.length) f('kapitel', 'Die Einheit hat keine Kapitel.');
  (function offen(w, pfad) {
    if (typeof w === 'string') { if (w.includes(OFFEN.trim())) f(pfad, 'Hier steht noch das Beispiel aus dem Gerüst (TODO).'); }
    else if (w && typeof w === 'object') for (const [k, v] of Object.entries(w)) offen(v, pfad ? `${pfad}.${k}` : k);
  })(e, '');
  // «{ frage: Was tun, wenn … }» zerfällt in YAML am Komma: es bleibt ein Feld ohne Wert.
  (function leer(w, pfad) {
    if (w === null) f(pfad, 'Das Feld ist leer. Steht ein Komma oder Doppelpunkt im Text? Dann den Text in Anführungszeichen setzen.');
    else if (w && typeof w === 'object') for (const [k, v] of Object.entries(w)) leer(v, pfad ? `${pfad}.${k}` : k);
  })(e, '');
  (Array.isArray(e.kapitel) ? e.kapitel : []).forEach((k, i) => {
    if (!k.titel) f(`kapitel.${i}`, 'Das Kapitel hat keinen Titel.');
    if (!Array.isArray(k.bausteine) || !k.bausteine.length) { f(`kapitel.${i}`, 'Das Kapitel hat keine Bausteine.'); return; }
    k.bausteine.forEach((b, j) => {
      const pfad = `kapitel.${i}.bausteine.${j}`, def = BAUSTEINE[b?.art];
      if (!def) { f(pfad, `Den Baustein «${b?.art}» gibt es nicht. Vorhanden: ${Object.keys(BAUSTEINE).join(', ')}`); return; }
      for (const feld of Object.keys(b)) if (feld !== 'art' && !(feld in def.felder)) f(`${pfad}.${feld}`, `«${b.art}» kennt das Feld «${feld}» nicht. Vorhanden: ${Object.keys(def.felder).join(', ')}`);
      const fehlt = def.pflicht.filter(p => b[p] === undefined || b[p] === null || b[p] === '' || (Array.isArray(b[p]) && !b[p].length));
      for (const p of fehlt) f(`${pfad}.${p}`, `«${b.art}» braucht das Feld «${p}».`);
      if (!fehlt.length && !JSON.stringify(b).includes(OFFEN.trim())) for (const t of def.fehler?.(b) ?? []) f(pfad, `«${b.art}»: ${t}`);
      if (def.erprobung) warnungen.push({ regel: 'erprobung', pfad, text: `Der Baustein «${b.art}» ist in Erprobung.` });
    });
  });
  for (const def of Object.values(BAUSTEINE).filter(d => d.einmalig)) {
    const n = (Array.isArray(e.kapitel) ? e.kapitel : []).flatMap(k => k.bausteine ?? []).filter(b => b?.art === def.art).length;
    if (n > 1) f('kapitel', `«${def.art}» geht nur einmal pro Einheit, hier steht es ${n} mal.`);
  }
  if (e.rezept && !fehler.length) {
    let r; try { r = rezept(e.rezept); } catch (x) { warnungen.push({ regel: 'rezept', pfad: 'rezept', text: `${x.message} Die Einheit wird ohne Vergleich mit dem Rezept gebaut.` }); return { fehler, warnungen }; }
    const da = e.kapitel.flatMap(k => k.bausteine);
    for (const k of r.kapitel) for (const b of k.bausteine) {
      if (b.wahlfrei || e.ohne?.includes(b.art) || e.ohne?.includes(k.titel)) continue;
      const treffer = da.filter(x => x.art === b.art);
      if (!treffer.length) warnungen.push({ regel: 'rezept', pfad: k.titel, text: `Das Rezept «${e.rezept}» sieht hier «${b.art}» vor (gewollt? dann unter «ohne» eintragen).` });
      for (const [feld, n] of Object.entries(b.anzahl ?? {})) if (treffer.length && !treffer.some(x => x[feld]?.length === n)) warnungen.push({ regel: 'rezept', pfad: k.titel, text: `Das Rezept verlangt bei «${b.art}» ${n} mal «${feld}».` });
    }
  }
  return { fehler, warnungen };
}

const istSvg = p => extname(p).toLowerCase() === '.svg';
const LIZENZ = [['CC BY-SA', 'CC BY-SA'], ['CC BY', 'CC BY'], ['Public domain', 'PD'], ['CC0', 'CC0 1.0']];
// Der Name muss ganz stimmen: «CC BY-NC» ist nicht «CC BY».
const lizenzVon = t => LIZENZ.find(([a]) => t === a || String(t).startsWith(`${a} `)) ?? [];
export const lizenzErlaubt = t => lizenzVon(t).length > 0;
function nachweis(k, bildpfad) {
  const daneben = bildpfad + '.json';
  if (!existsSync(daneben) && !k.lizenz) throw new Error(`${k.bild}: Lizenz fehlt (weder ${basename(daneben)} noch «lizenz», «urheber», «quelle»)`);
  const q = k.lizenz ? { titel: k.name, lizenz: k.lizenz, urheber: k.urheber, quelle: k.quelle, datum: '' } : JSON.parse(readFileSync(daneben, 'utf8'));
  const [kurz, code] = lizenzVon(q.lizenz);
  if (!kurz) throw new Error(`${k.bild}: Lizenz «${q.lizenz}» ist nicht zugelassen (CC BY, CC BY-SA, CC0, Public domain)`);
  const c = { license: code, title: q.titel.replace(/^File:/, ''), author: q.urheber };
  // H5P nimmt als Quelle nur eine Webadresse; «eigene Darstellung» steht schon beim Urheber.
  if (/^https?:/i.test(q.quelle ?? '')) c.source = q.quelle;
  const jahr = /(?:18|19|20)[0-9]{2}/.exec(q.datum)?.[0]; if (jahr) c.year = jahr;
  if (kurz.startsWith('CC BY')) c.version = q.lizenz.slice(kurz.length).trim().split(' ')[0];
  return c;
}

// Dateien zum Herunterladen: nur Dokumente, nichts Ausführbares und keine Webseiten
export const DATEIARTEN = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', odt: 'OpenDocument Text', ods: 'OpenDocument Tabelle', odp: 'OpenDocument Präsentation', txt: 'Text', csv: 'CSV', zip: 'ZIP' };
const GRENZE_MB = 20;
function rechte(b, autor) {
  if (b.lizenz === 'eigenes Material' || b.lizenz === 'mit Erlaubnis') return { license: 'C', title: b.titel, author: b.urheber ?? autor ?? 'Ohne Angabe', ...(/^https?:/i.test(b.quelle ?? '') ? { source: b.quelle } : {}) };
  if (!lizenzErlaubt(b.lizenz)) throw new Error(`${b.datei}: «lizenz» kennt «eigenes Material», «mit Erlaubnis», CC BY, CC BY-SA, CC0 und Public domain, nicht «${b.lizenz}».`);
  return nachweis({ ...b, bild: b.datei, name: b.titel }, b.datei);
}

// Übersetzt eine Einheit. basis: Ordner der YAML-Datei. Rückgabe: { quelle, bilder, dateien, hinweise, profil }.
// Den Text aus PDF kennt sie nur, wenn pdfVorbereiten vorher lief.
export function uebersetzen(e, { basis = process.cwd(), ziel = 'h5p' } = {}) {
  const p = profil(e.profil), bilder = [], dateien = [], hinweise = [];
  if (!p.autor) hinweise.push('Der Name der Autorin oder des Autors fehlt, im Paket steht «Ohne Angabe». Einmal im Arbeitsordner in profil.yaml eintragen: autor: Vorname Name');
  const ctx = {
    ziel, profil: p, hinweis: t => hinweise.push(t),
    bild(k) {
      const von = resolve(basis, k.bild), stamm = basename(k.bild, extname(k.bild)), nach = `${stamm}.jpg`;
      if (!existsSync(von)) throw new Error(`Bild fehlt: ${von}`);
      if (istSvg(von)) throw new Error(`${k.bild}: SVG geht nur in «bild» und «bildpunkte», hier braucht es ein Foto (jpg, png)`);
      bilder.push({ art: 'ausschnitt', von, nach, mitte: k.mitte ?? [0.5, 0.5] });
      return { pfad: `bilder/${nach}`, stamm, copyright: nachweis(k, von) };
    },
    // Ganzes Bild, nicht zugeschnitten; eigener Name, weil dasselbe Bild auch als Ausschnitt vorkommen kann.
    vollbild(k) {
      const von = resolve(basis, k.bild), svg = istSvg(von), nach = `${basename(k.bild, extname(k.bild))}-ganz.${svg ? 'png' : 'jpg'}`;
      if (!existsSync(von)) throw new Error(`Bild fehlt: ${von}`);
      if (svg) bilder.push({ art: 'svg', von, nach });
      return { path: svg ? `bilder/${nach}` : ctx.kopie(k.bild, nach, basis), copyright: nachweis(k, von) };
    },
    pdfSeiten(b) {
      const von = resolve(basis, b.datei); if (!existsSync(von)) throw new Error(`Datei fehlt: ${von}`);
      const d = pdfBekannt(von), wahl = seitenwahl(b.auswahl) ?? Array.from({ length: d?.seiten ?? 1 }, (_, i) => i + 1), copyright = rechte(b, p.autor);
      if (d) for (const nr of wahl) if (nr > d.seiten) throw new Error(`${b.datei}: Seite ${nr} gibt es nicht, das PDF hat ${d.seiten}.`);
      if (wahl.length > HOECHSTENS) throw new Error(`${b.datei}: ${wahl.length} Seiten sind zu viele, höchstens ${HOECHSTENS}. Mit «auswahl» die wichtigen wählen und das Ganze mit «herunterladen: true» anbieten.`);
      if (d && b.lesetext !== false && wahl.some(nr => !d.texte[nr - 1])) hinweise.push(`${b.datei}: Ohne lesbaren Text auf Seite ${wahl.filter(nr => !d.texte[nr - 1]).join(', ')} (Scan?). Mit Screenreader ist die Seite nicht zugänglich.`);
      // Zwei PDF mit demselben Namen aus verschiedenen Ordnern dürfen sich nicht überschreiben.
      const andere = [...new Set(bilder.filter(x => x.art === 'pdf').map(x => x.von))].filter(v => v !== von && slugVon(basename(v, extname(v))) === slugVon(basename(von, extname(von)))).length;
      return wahl.map(nr => { const nach = `${slugVon(basename(b.datei, extname(b.datei)))}${andere ? `-${andere + 1}` : ''}-seite-${nr}.jpg`; if (!bilder.some(x => x.nach === nach && x.von === von)) bilder.push({ art: 'pdf', von, seite: nr, nach }); return { nr, text: d?.texte[nr - 1] ?? '', file: { path: `bilder/${nach}`, copyright } }; });
    },
    // Rückgabe { href, art, groesse, imPaket }, oder null, wenn die Datei in diesem Format nicht mitkommt.
    // nummern: nur diese Seiten eines PDF mitgeben; der Auszug entsteht in einheitSchreiben.
    datei(b, nummern = null) {
      const von = resolve(basis, b.datei), endung = extname(b.datei).slice(1).toLowerCase(), art = DATEIARTEN[endung]; if (!existsSync(von)) throw new Error(`Datei fehlt: ${von}`);
      if (!art) throw new Error(`${b.datei}: Diese Dateiart geht nicht. Erlaubt: ${Object.keys(DATEIARTEN).join(', ')}`);
      rechte(b, p.autor); const groesse = statSync(von).size; if (groesse > GRENZE_MB * 1e6) throw new Error(`${b.datei}: ${Math.round(groesse / 1e6)} MB sind zu gross, höchstens ${GRENZE_MB} MB.`);
      if (b.adresse !== undefined && !/^https:\/\/[^\s"<>]+$/.test(b.adresse)) throw new Error(`${b.datei}: «adresse» braucht eine https-Adresse.`);
      if (ziel !== 'scorm') {
        if (b.adresse) return { href: b.adresse, art, groesse: 0, imPaket: false };
        hinweise.push(`${b.datei}: In der .h5p gibt es keinen Download (H5P sieht das nicht vor). Mit «adresse» auf eine Datei im Netz verweisen oder sie in Moodle daneben legen.`); return null;
      }
      const alle = pdfBekannt(von)?.seiten, auszug = nummern && alle && nummern.length < alle ? nummern : null, gleich = d => d.von === von && String(d.auszug) === String(auszug);
      const stamm = slugVon(basename(b.datei, extname(b.datei))); let name = `${stamm}.${endung}`;
      for (let n = 2; dateien.some(d => d.name === name && !gleich(d)); n++) name = `${stamm}-${n}.${endung}`;
      if (!dateien.some(d => d.name === name)) dateien.push({ von, name, auszug });
      // Der Inhalt läuft im Player unter h5p/frame/…: Zwei Stufen höher liegt der Ordner des Pakets.
      return { href: `../../dateien/${name}`, art, groesse: auszug ? 0 : groesse, imPaket: true };
    },
    textkarte(satz, nach) { bilder.push({ art: 'textkarte', satz, nach, farbe: p.farbe }); return `bilder/${nach}`; },
    kopie(datei, nach, ordner = p.ordner ?? join(WURZEL, 'profile')) { bilder.push({ art: 'kopie', von: resolve(ordner, datei), nach }); return `bilder/${nach}`; },
  };
  const chapters = e.kapitel.map(k => ({ library: 'H5P.Column', metadata: { title: k.titel }, params: { content: k.bausteine.flatMap(b => BAUSTEINE[b.art].bauen(b, ctx)) } }));
  const deck = e.deckblatt && ziel !== 'scorm';
  if (e.deckblatt && !deck) hinweise.push('Deckblatt entfällt für SCORM (Buch bleibt in OLAT nach einem Neustart sonst leer)');
  const quelle = {
    type: 'H5P.InteractiveBook', title: e.titel, language: 'de', license: p.lizenz, licenseVersion: String(p.lizenz_version), authors: [{ name: p.autor ?? 'Ohne Angabe', role: 'Author' }],
    params: {
      showCoverPage: !!deck,
      ...(deck ? { bookCover: { coverDescription: `<h2>${e.deckblatt.text ?? e.titel}</h2>`, ...(e.deckblatt.bild ? { coverMedium: { library: 'H5P.Image', metadata: { title: 'Titelbild' }, params: { file: { path: ctx.kopie(e.deckblatt.bild, basename(e.deckblatt.bild), basis) }, alt: e.deckblatt.alt ?? e.titel } } } : {}) } } : {}),
      behaviour: { baseColor: p.farbe, defaultTableOfContents: !!p.inhaltsverzeichnis_offen, displaySummary: true },
      chapters,
    },
  };
  return { quelle, bilder, dateien, hinweise, profil: p };
}

// Liest eine Einheit. Rückgabe { e } oder { fehler } in Klartext.
export function einheitLesen(datei) {
  try { return einheitParsen(readFileSync(resolve(datei), 'utf8')); } catch (x) { return { fehler: [{ regel: 'datei', pfad: '', text: x.code === 'ENOENT' ? `Die Datei ${resolve(datei)} gibt es nicht.` : x.message }] }; }
}
export function einheitParsen(text) {
  try { return { e: parse(text) }; } catch (x) {
    const z = x.linePos?.[0]?.line;
    return { fehler: [{ regel: 'yaml', pfad: '', text: `Die Datei ist nicht lesbar${z ? ` (Zeile ${z})` : ''}. Oft fehlt eine Einrückung, oder im Text steht ein Doppelpunkt: Dann den Text in Anführungszeichen setzen. [${x.message.split('\n')[0]}]` }] };
  }
}

// Liest die PDF einer Einheit, damit uebersetzen ihren Text und ihre Seiten kennt.
export async function pdfVorbereiten(e, basis) {
  for (const b of (e?.kapitel ?? []).flatMap(k => k?.bausteine ?? [])) if (b?.art === 'pdf' && typeof b.datei === 'string' && /\.pdf$/i.test(b.datei)) await pdfLesen(resolve(basis, b.datei));
}

// Erzeugt nur, was fehlt oder sich geändert hat: Neben jedem Bild liegt der Auftrag, aus dem es entstand.
async function bilderErzeugen(auftraege, ordner) {
  const marke = a => JSON.stringify({ ...a, ...(a.von ? (s => ({ zeit: s.mtimeMs, groesse: s.size }))(statSync(a.von)) : {}) });
  const offen = auftraege.map(a => ({ a, m: marke(a), ziel: join(ordner, a.nach) })).filter(x => !(existsSync(x.ziel) && existsSync(`${x.ziel}.auftrag`) && readFileSync(`${x.ziel}.auftrag`, 'utf8') === x.m));
  if (offen.length) await bilderZeichnen(offen.map(x => ({ ...x.a, nach: x.ziel })));
  for (const x of offen) writeFileSync(`${x.ziel}.auftrag`, x.m);
}

// Liest, prüft und schreibt <ordner der Einheit>/erzeugt/<ordner>/<slug>.json samt Bildern. Der Ordner ist ein Bauprodukt.
export async function einheitSchreiben(datei, { ziel = 'h5p', ordner: name = ziel } = {}) {
  const pfad = resolve(datei), basis = dirname(pfad), { e, fehler: lesefehler } = einheitLesen(pfad);
  if (lesefehler) return { fehler: lesefehler, warnungen: [] };
  const { fehler, warnungen } = einheitPruefen(e);
  if (fehler.length) return { e, fehler, warnungen };
  const ordner = join(basis, 'erzeugt', name), slug = slugVon(basename(pfad, extname(pfad)));
  let u;
  try {
    await pdfVorbereiten(e, basis); u = uebersetzen(e, { basis, ziel }); mkdirSync(join(ordner, 'bilder'), { recursive: true });
    if (u.bilder.length) await bilderErzeugen(u.bilder, join(ordner, 'bilder'));
    for (const d of u.dateien.filter(d => d.auszug)) { const o = join(ordner, 'dateien'), daten = await pdfAuszug(d.von, d.auszug); mkdirSync(o, { recursive: true }); d.von = join(o, d.name); writeFileSync(d.von, daten); }
  } catch (x) { return { e, fehler: [{ regel: 'einheit', pfad: '', text: x.message }], warnungen }; }
  const json = join(ordner, `${slug}.json`);
  writeFileSync(json, JSON.stringify(u.quelle, null, 2) + '\n');
  return { e, fehler, warnungen, json, slug, basis, ...u };
}
