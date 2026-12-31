#!/usr/bin/env node
// lms-kurslab: Quelle prüfen und zu .h5p, SCORM 1.2 und Standalone bauen.
import { parseArgs } from 'node:util';
import { dirname, resolve } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { vorgabenLesen, vorgabe } from '../lib/vorgaben.mjs';
import { pruefen } from '../lib/pruefen.mjs';
import { bauen } from '../lib/bauen.mjs';

const HILFE = `Aufruf: lms-kurslab <befehl> [optionen]

  Einheiten aus Bausteinen (Inhalt als YAML):
  bausteine [art]                  Liste; mit Art: Felder, Punkte und Beispiel
  rezepte [name]                   Liste; mit Name: Kapitel und Bausteine
  neu <rezept> <datei.yaml> [--ohne a,b] [--profil name]
                                   Gerüst schreiben; jedes TODO wird ersetzt
  einheit <datei.yaml> [--nur h5p|scorm] [--ohne-spiel]
                                   .h5p und SCORM bauen, beide durchspielen, Selbsthosting prüfen
                                   → ausgabe/v1, v2 … neben der Datei, mit BERICHT.md und Bildern
  werkstatt <datei.yaml> [--port n] [--ohne-browser]
                                   Vorschau im Browser, folgt jeder Änderung der Datei; speichert SCORM und .h5p
  rezept-aus <datei.yaml> <name> --zweck "…"
                                   aus einer Einheit einen eigenen Ablauf machen (im eigenen Rezeptordner)
  --rezepte <ordner>               eigener Rezeptordner neben dem eingebauten (Standard: ./rezepte)
  kurs-rezepte                     Abläufe für SCORM-Kurse aus freiem HTML
  kurs-neu <rezept> <ordner/kurs.yaml> --titel "…"
                                   Ordner mit einer HTML-Datei pro Lektion anlegen
  kurs <ordner/kurs.yaml>          SCORM bauen und im nachgebauten LMS durchspielen → ausgabe/v1, v2 …
  kurs-ansehen <ordner/kurs.yaml>  Werkstatt im Browser: folgt jeder Änderung, kommentieren, bearbeiten, speichern
  formate [name]                   Übungsformen für Kurse; mit Name: Aufbau und Beispiel
  format-pruefen <name> [--ziel <ordner>]
                                   ein Format im Browser prüfen; mit --ziel auch Bilder in jedem Layout
  layouts                          Gestaltungen für Kurse
  bilder suche "<Wörter>" [--anzahl n]
  bilder lade "File:Name.jpg" <medien/name>
                                   Bilder von Wikimedia Commons, nur mit freier Lizenz; der Nachweis liegt als .json daneben
  system                           prüft Node, Browser und Pakete auf diesem Gerät
  hosting <https-Adresse>          eine veröffentlichte Seite auf einer fremden Seite eingebettet prüfen

  Einzelne H5P-Quelle (JSON):
  vorgaben [zweck]                 ohne Zweck: Liste der Vorgaben; mit Zweck: Text ausgeben
  pruefe <quelle.json> [--ohne-scorm]
                                   Quelle gegen die Vorgaben prüfen; Exit 1 bei Fehlern
  bau <quelle.json> [--ziel <ordner>] [--titel …] [--bestehen <zahl>] [--ohne-scorm]
      [--ohne-standalone] [--ohne-zwischenstand] [--trotz-fehlern] [--verlinken]
                                   prüfen, .h5p bauen, h5p-verify, SCORM, Standalone
                                   --verlinken: Audio/Video mit Webadresse nicht ins Paket legen
                                   Exit 0 ok, 1 abgelehnt oder verify rot, 2 Aufruffehler
  --help                           diese Hilfe
`;

function befunde(titel, liste) {
  if (!liste.length) return;
  console.log(`${titel} (${liste.length}):`);
  for (const b of liste) console.log(`  [${b.regel}] ${b.pfad || '(Wurzel)'}: ${b.text}`);
}

function aufrufFehler(text) {
  console.error(text);
  console.error('Mehr: lms-kurslab --help');
  process.exit(2);
}

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      ziel: { type: 'string' },
      titel: { type: 'string' },
      bestehen: { type: 'string' },
      'ohne-scorm': { type: 'boolean' },
      'ohne-standalone': { type: 'boolean' },
      'ohne-zwischenstand': { type: 'boolean' },
      'trotz-fehlern': { type: 'boolean' },
      verlinken: { type: 'boolean' },
      ohne: { type: 'string' },
      profil: { type: 'string' },
      nur: { type: 'string' },
      'ohne-spiel': { type: 'boolean' },
      rezepte: { type: 'string' },
      zweck: { type: 'string' },
      port: { type: 'string' },
      anzahl: { type: 'string' },
      'ohne-browser': { type: 'boolean' },
    },
  });
} catch (e) {
  aufrufFehler(e.message);
}
const [befehl, arg, arg2] = args.positionals;
const o = args.values;

if (o.help || !befehl) {
  console.log(HILFE);
  process.exit(befehl || o.help ? 0 : 2);
}

if (befehl === 'vorgaben') {
  if (!arg) {
    for (const v of vorgabenLesen()) {
      console.log(`${v.zweck.padEnd(22)} ${v.datei.padEnd(28)} ${(v.kopf.typen ?? []).join(', ') || '—'}`);
    }
  } else {
    try { console.log(vorgabe(arg).text); } catch (e) { aufrufFehler(e.message); }
  }
  process.exit(0);
}

if (['bausteine', 'rezepte', 'neu', 'einheit', 'werkstatt', 'rezept-aus'].includes(befehl)) {
  const { BAUSTEINE, eigeneRezepte, eigenesProfil, einheitLesen, rezept, rezeptListe, rezeptSpeichern, geruest } = await import('../lib/einheit.mjs');
  const rezeptOrdner = resolve(o.rezepte ?? 'rezepte'); eigeneRezepte(rezeptOrdner); eigenesProfil('.');
  const { stringify } = await import('yaml');
  try {
    if (befehl === 'bausteine') {
      if (!arg) for (const b of Object.values(BAUSTEINE)) console.log(`${b.art.padEnd(16)} ${b.zweck}${b.export ? ` [Export: ${b.export}]` : ''}${b.erprobung ? ' [in Erprobung]' : ''}`);
      else {
        const b = BAUSTEINE[arg]; if (!b) aufrufFehler(`Den Baustein «${arg}» gibt es nicht. Vorhanden: ${Object.keys(BAUSTEINE).join(', ')}`);
        console.log(`${b.art}: ${b.zweck}\nH5P-Typen: ${b.typen.join(', ')}\nPunkte: ${b.punkte}`);
        for (const [k, t] of [['scorm', 'Bei SCORM'], ['netz', 'Braucht Netz'], ['export', 'Export'], ['vorgabe', 'Didaktische Vorgabe lesen']]) if (b[k]) console.log(`${t}: ${b[k]}`);
        console.log('\nFelder (* = nötig):'); for (const [k, t] of Object.entries(b.felder)) console.log(`  ${(k + (b.pflicht.includes(k) ? '*' : '')).padEnd(14)} ${t}`);
        console.log('\nBeispiel:\n' + stringify([{ art: b.art, ...b.beispiel }], { lineWidth: 0 }));
      }
    } else if (befehl === 'rezepte') {
      if (!arg) for (const r of rezeptListe()) console.log(`${r.name.padEnd(22)} ${r.fehler.length ? `FEHLER: ${r.fehler.join(' ')}` : r.zweck}${r.eigen ? ' [eigenes]' : ''}`);
      else console.log(stringify(rezept(arg), { lineWidth: 0 }));
    } else if (befehl === 'neu') {
      if (!arg || !arg2) aufrufFehler('Aufruf: lms-kurslab neu <rezept> <datei.yaml>');
      const text = geruest(arg, { ohne: o.ohne?.split(',').map(x => x.trim()) ?? [], profil: o.profil });
      mkdirSync(dirname(resolve(arg2)), { recursive: true }); writeFileSync(resolve(arg2), text, { flag: 'wx' }); console.log(`Gerüst geschrieben: ${resolve(arg2)}`);
    } else if (befehl === 'rezept-aus') {
      if (!arg || !arg2 || !o.zweck) aufrufFehler('Aufruf: lms-kurslab rezept-aus <datei.yaml> <name> --zweck "…"');
      const { e, fehler } = einheitLesen(arg); if (fehler) throw new Error(fehler[0].text);
      console.log(`Rezept geschrieben: ${rezeptSpeichern(e, rezeptOrdner, { name: arg2, zweck: o.zweck }).datei}`);
    } else if (befehl === 'werkstatt') {
      if (!arg) aufrufFehler('Es fehlt die Einheit: lms-kurslab werkstatt <datei.yaml>');
      const { werkstattStarten, browserOeffnen } = await import('../lib/werkstatt.mjs'), w = await werkstattStarten(arg, { port: Number(o.port ?? 0) });
      console.log(`Werkstatt: ${w.adresse}\nJede Änderung an ${w.datei} erscheint von selbst. Beenden mit Ctrl+C.`);
      if (!o['ohne-browser']) browserOeffnen(w.adresse);
      await new Promise(() => {});
    } else {
      if (!arg) aufrufFehler('Es fehlt die Einheit: lms-kurslab einheit <datei.yaml>');
      if (o.nur && !['h5p', 'scorm'].includes(o.nur)) aufrufFehler('--nur kennt h5p und scorm');
      const { einheitBauen } = await import('../lib/einheit-bau.mjs');
      process.exit((await einheitBauen(arg, { ziele: o.nur ? [o.nur] : undefined, spiel: !o['ohne-spiel'] })).ok ? 0 : 1);
    }
  } catch (e) { console.error(e.code === 'EEXIST' ? `${arg2} besteht schon, nichts geschrieben.` : e.message); process.exit(1); }
  process.exit(0);
}

{ const { eigeneBibliothek } = await import('../lib/bibliothek.mjs'); eigeneBibliothek('.'); }
if (['formate', 'format-pruefen', 'layouts'].includes(befehl)) {
  const { format, formate, layouts } = await import('../lib/bibliothek.mjs');
  try {
    if (befehl === 'format-pruefen') { if (!arg) aufrufFehler('Aufruf: lms-kurslab format-pruefen <name>'); const r = await (await import('../lib/format-probe.mjs')).formatPruefen(arg, { ziel: o.ziel && resolve(o.ziel) }); console.log(r.zeilen.join('\n')); process.exit(r.ok ? 0 : 1); }
    if (arg && befehl === 'formate') { const x = format(arg); console.log(readFileSync(resolve(x.ordner, 'format.yaml'), 'utf8') + '\n' + readFileSync(resolve(x.ordner, 'beispiel.html'), 'utf8')); }
    else for (const x of befehl === 'formate' ? formate() : layouts()) console.log(`${x.name.padEnd(22)} ${x.fehler.length ? `FEHLER: ${x.fehler.join(' ')}` : x.zweck}${x.eigen ? ' [eigenes]' : ''}`);
  } catch (e) { console.error(e.message); process.exit(1); }
  process.exit(0);
}

if (['kurs', 'kurs-neu', 'kurs-ansehen', 'kurs-rezepte'].includes(befehl)) {
  const { kursAnlegen, kursrezepte } = await import('../lib/kurs.mjs'), { kursBauen } = await import('../lib/kurs-probe.mjs'), eigene = resolve(o.rezepte ?? 'kursrezepte');
  try {
    if (befehl === 'kurs-rezepte') for (const r of kursrezepte(eigene)) console.log(`${r.name.padEnd(22)} ${r.fehler.length ? `FEHLER: ${r.fehler.join(' ')}` : r.zweck}${r.eigen ? ' [eigenes]' : ''}`);
    else if (befehl === 'kurs-neu') { if (!arg || !arg2 || !o.titel) aufrufFehler('Aufruf: lms-kurslab kurs-neu <rezept> <ordner/kurs.yaml> --titel "…"'); for (const l of kursAnlegen(arg2, { titel: o.titel, rezept: arg }, eigene)) console.log(l.datei); }
    else if (!arg) aufrufFehler('Es fehlt der Kurs, z. B. kurse/thema/kurs.yaml');
    else if (befehl === 'kurs-ansehen') { const v = await (await import('../lib/kurs-werkstatt.mjs')).kursWerkstattStarten(arg); console.log(`Werkstatt: ${v.adresse}\nBeenden mit Ctrl+C.`); if (!o['ohne-browser']) (await import('../lib/werkstatt.mjs')).browserOeffnen(v.adresse); await new Promise(() => {}); }
    else { const r = await kursBauen(arg, { melde: t => console.log(t) }); console.log(r.ok ? `\n${r.paket}\n${r.olat}` : '\nMit Fehlern, kein Paket geschrieben.'); process.exit(r.ok ? 0 : 1); }
  } catch (e) { console.error(e.message); process.exit(1); }
  process.exit(0);
}

if (befehl === 'bilder') {
  const { bilderSuchen, bildLaden, trefferText } = await import('../lib/commons.mjs');
  try {
    if (arg === 'suche' && arg2) console.log(trefferText(await bilderSuchen(arg2, Number(o.anzahl ?? 8))));
    else if (arg === 'lade' && arg2 && args.positionals[3]) { const r = await bildLaden(arg2, resolve(args.positionals[3])); console.log(`${r.datei}\n${trefferText([r.nachweis])}`); }
    else aufrufFehler('Aufruf: lms-kurslab bilder suche "<Wörter>" oder lms-kurslab bilder lade "File:Name.jpg" <medien/name>');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}

if (befehl === 'system') {
  const { systemPruefen } = await import('../lib/system.mjs'), r = await systemPruefen();
  for (const b of r) console.log(`${b.ok ? 'ok     ' : 'FEHLT  '} ${b.text}`);
  process.exit(r.every(b => b.ok) ? 0 : 1);
}

if (befehl === 'hosting') {
  if (!/^https?:\/\//.test(arg ?? '')) aufrufFehler('Aufruf: lms-kurslab hosting <https-Adresse der Seite mit ?src=…>');
  const { hostingPruefen } = await import('../lib/hosting.mjs'), r = await hostingPruefen({ adresse: arg });
  for (const b of r.befunde) console.log(`${b.ok === false ? 'FEHLER ' : b.ok === null ? 'Hinweis' : 'ok     '} ${b.text}`);
  process.exit(r.ok ? 0 : 1);
}

if (befehl === 'pruefe') {
  if (!arg) aufrufFehler('Es fehlt die Quelle: lms-kurslab pruefe <quelle.json>');
  let quelle;
  try { quelle = JSON.parse(readFileSync(resolve(arg), 'utf8')); } catch (e) { aufrufFehler(`Quelle nicht lesbar: ${e.message}`); }
  const { fehler, warnungen } = pruefen(quelle, { scorm: !o['ohne-scorm'] });
  befunde('Fehler', fehler);
  befunde('Warnungen', warnungen);
  console.log(`${fehler.length} Fehler, ${warnungen.length} Warnungen`);
  process.exit(fehler.length ? 1 : 0);
}

if (befehl === 'bau') {
  if (!arg) aufrufFehler('Es fehlt die Quelle: lms-kurslab bau <quelle.json>');
  let bestehen;
  if (o.bestehen !== undefined) {
    bestehen = Number(o.bestehen);
    if (!Number.isFinite(bestehen)) aufrufFehler('--bestehen braucht eine Zahl');
  }
  let r;
  try {
    r = await bauen(resolve(arg), {
      ziel: o.ziel, titel: o.titel, bestehen,
      scorm: !o['ohne-scorm'], standalone: !o['ohne-standalone'],
      zwischenstand: !o['ohne-zwischenstand'], trotzFehlern: !!o['trotz-fehlern'], verlinken: !!o.verlinken,
    });
  } catch (e) {
    console.error(`Bau gescheitert: ${e.message}`);
    process.exit(1);
  }
  befunde('Fehler', r.fehler);
  befunde('Warnungen', r.warnungen);
  if (r.status === 'abgelehnt') {
    console.log('Abgelehnt: die Quelle hat Fehler, nichts gebaut (--trotz-fehlern baut trotzdem).');
    process.exit(1);
  }
  if (r.status === 'quelle-ungueltig') {
    console.log('h5p-author lehnt die Quelle ab (siehe Fehler [h5p-author]), nichts gebaut.');
    process.exit(1);
  }
  console.log(`Prüfung: ${r.fehler.length} Fehler, ${r.warnungen.length} Warnungen`);
  console.log(`.h5p gebaut: ${r.h5p}`);
  console.log(`h5p-verify: ${r.verify.zusammenfassung.split('\n')[0]}`);
  if (r.status === 'verify-fehlgeschlagen') {
    console.log(r.verify.zusammenfassung);
    console.log('Verify nicht bestanden, kein SCORM und kein Standalone.');
    process.exit(1);
  }
  if (r.scormHinweis) console.log(r.scormHinweis);
  if (r.scorm) console.log(`SCORM 1.2 geschrieben (Maximum ${r.maximum ?? '—'} Punkte): ${r.scorm}`);
  if (r.standalone) console.log(`Standalone geschrieben: ${r.standalone}`);
  console.log(`Fertig. Zielordner: ${r.ziel}`);
  process.exit(0);
}

// «bilder» endet ohne process.exit: Direkt nach einem Abruf bricht Node das unter Windows mit einer Fehlermeldung ab.
if (befehl !== 'bilder') aufrufFehler(`Unbekannter Befehl «${befehl}»`);
