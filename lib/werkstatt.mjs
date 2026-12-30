// Werkstatt: eine Einheit im Browser ansehen, während sie im Chat oder im Editor entsteht, und als geprüftes Paket speichern.
// Die Lehrperson kommentiert Stellen für den Chat oder ändert Texte selbst. Der Server läuft nur auf 127.0.0.1, Wahrheit ist immer die YAML-Datei.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bausteinAendern, bausteinLesen } from './bearbeiten.mjs';
import { einheitLesen } from './einheit.mjs';
import { einheitBauen } from './einheit-bau.mjs';
import { warteschlangeErstellen } from './gemeinsam.mjs';
import { bloeckeZaehlen, stelleFinden } from './kommentare.mjs';
import { herkunftPruefen, json, rueckmeldungOeffnen } from './rueckmeldung.mjs';
import { dateiSenden } from './spielen.mjs';
import { playerSeite, stelle, vorschauBauen } from './vorschau.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SEITEN = { '/': ['werkstatt.html', 'text/html'], '/leiste.mjs': ['leiste.mjs', 'text/javascript'], '/leiste.css': ['leiste.css', 'text/css'] };
const FORMATE = { scorm: 'SCORM 1.2', h5p: 'H5P für Lumi und Moodle' };
export const olatEinstellungen = (bestehen = 60) => `In OLAT: Kursbaustein «SCORM 1.2», «Score übertragen», maximale Punktzahl 100, Punkte zum Bestehen ${bestehen}.`;
// Das Prüfen startet einen Browser: ein Paket nach dem andern, auch über mehrere Werkstätten.
const einreihen = warteschlangeErstellen({ zeitgrenzeMs: 1800000, maxWartend: 4 });

function bildDateien(w, basis, aus = []) {
  if (w && typeof w === 'object') for (const [k, v] of Object.entries(w)) if ((k === 'bild' || k === 'datei') && typeof v === 'string') aus.push(resolve(basis, v), resolve(basis, `${v}.json`)); else bildDateien(v, basis, aus);
  return aus;
}
const marke = liste => liste.map(d => { try { const s = statSync(d); return `${d}|${s.mtimeMs}|${s.size}`; } catch { return `${d}|fehlt`; } }).join('\n');

export function browserOeffnen(adresse) {
  const [b, a] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', adresse]] : process.platform === 'darwin' ? ['open', [adresse]] : ['xdg-open', [adresse]];
  const kind = spawn(b, a, { stdio: 'ignore', detached: true }); kind.on('error', () => {}); kind.unref();
}

export async function werkstattStarten(einheit, { port = 0, takt = 300, bau = einheitBauen, wecken } = {}) {
  const datei = resolve(einheit), basis = dirname(datei); if (!existsSync(datei)) throw new Error(`Die Datei ${datei} gibt es nicht.`);
  const player = await playerSeite(), hoerer = new Set(), wartend = new Set(), pakete = new Map();
  const z = { datei: basename(datei), ordner: basis, titel: basename(datei), stand: 'baut', fassung: 0, paket: null, bauzeit: null, fehler: [], warnungen: [], hinweise: [], auftrag: null, gliederung: [], kommentare: [], chat: 'weg', zurueck: false };
  let gesehen = '', dateien = [datei], baut = false, nochmal = false, zu = false, auftragNr = 0, bestehen = 60;
  const melden = () => { Object.assign(z, rueck.zustand()); const t = `data: ${JSON.stringify(z)}\n\n`; for (const r of hoerer) r.write(t); for (const f of [...wartend]) f(); };
  const rueck = rueckmeldungOeffnen(datei, { wecken, melden, geschrieben: () => erneuern(), was: { art: 'Einheit', der: 'Die Einheit', des: 'der Einheit' } });
  const befund = e => b => ({ regel: b.regel, ort: stelle(e, b.pfad), text: b.text });

  function ortVon(s = {}) { const g = pakete.get(s.paket) ?? [...pakete.values()].at(-1) ?? { e: einheitLesen(datei).e, bloecke: [] }; return stelleFinden(g.e, g.bloecke, s); }
  // Was die Seite auslösen darf (POST /<name>). Die Rückgabe geht als JSON zurück.
  const BEFEHLE = {
    ...rueck.BEFEHLE,
    speichern({ format }) { speichern(format); },
    kommentar({ text, senden, stelle: s }) { rueck.kommentieren({ text, senden: !!senden, zitat: s?.zitat, ort: ortVon(s) }); },
    oeffnen(s) {
      const o = ortVon(s); if (s.kapitel != null && o.baustein == null) throw new Error('Hier gibt es nichts zum Bearbeiten. Wählen Sie eine Stelle in einem Kapitel.');
      return bausteinLesen(readFileSync(datei, 'utf8'), o);
    },
    bearbeiten(a) {
      const vor = readFileSync(datei, 'utf8'), r = bausteinAendern(vor, a, basis); if (!r.aenderungen.length) return { geaendert: 0 };
      rueck.geaendert({ pfad: datei, vor, nach: r.text, aenderungen: r.aenderungen, ort: ortVon({ kapitel: a.kapitel, baustein: a.baustein }) }); return { geaendert: r.aenderungen.length };
    },
  };

  async function erneuern() {
    if (baut) { nochmal = true; return; }
    baut = true;
    do {
      nochmal = false; z.stand = 'baut'; melden();
      // Marke vor dem Bau nehmen: Was sich während des Baus ändert, löst den nächsten aus.
      dateien = [datei, ...new Set(bildDateien(einheitLesen(datei).e, basis))]; gesehen = marke(dateien);
      if (z.auftrag) z.auftrag.veraltet = z.auftrag.marke !== gesehen;
      const t = Date.now(); let r;
      try { r = await vorschauBauen(datei); } catch (x) { r = { titel: z.titel, fehler: [{ regel: 'bau', pfad: '', text: x.message }], warnungen: [], hinweise: [] }; }
      if (zu) return;
      z.fassung++; z.bauzeit = Date.now() - t; z.titel = String(r.titel); bestehen = r.bestehen ?? bestehen;
      z.fehler = r.fehler.map(befund(r.e)); z.warnungen = r.warnungen.map(befund(r.e)); z.hinweise = r.hinweise; z.stand = r.paket ? 'aktuell' : 'fehler';
      if (r.paket) { z.paket = `${Date.now().toString(36)}-${z.fassung}.h5p`; pakete.set(z.paket, { bytes: r.paket, dateien: r.dateien, e: r.e, bloecke: bloeckeZaehlen(r.e, datei) }); z.gliederung = r.e.kapitel.map(k => ({ titel: k.titel, bausteine: k.bausteine.map(b => ({ art: b.art, titel: b.titel ?? '' })) })); if (pakete.size > 3) pakete.delete(pakete.keys().next().value); }
    } while (nochmal);
    baut = false; melden();
  }

  function speichern(format) {
    if (!Object.hasOwn(FORMATE, format)) throw new Error(`Format «${format}» gibt es nicht. Vorhanden: ${Object.keys(FORMATE).join(', ')}`);
    if (z.auftrag?.laeuft) throw new Error('Es wird schon ein Paket gespeichert.');
    const a = z.auftrag = { nr: ++auftragNr, format, name: FORMATE[format], laeuft: true, ok: null, zeilen: [], paket: null, ordner: null, olat: null, veraltet: false, marke: marke(dateien) };
    einreihen(() => { a.marke = marke(dateien); return bau(datei, { ziele: [format], melde: t => { a.zeilen.push(...String(t).split('\n').map(x => x.trim()).filter(Boolean)); melden(); } }); })
      .then(r => { a.ok = r.ok; a.ordner = r.ziel; a.paket = r.pakete?.[format] ?? null; if (format === 'scorm') a.olat = olatEinstellungen(bestehen); }, x => { a.ok = false; a.zeilen.push(`FEHLER  ${x.message}`); })
      .finally(() => { a.laeuft = false; a.veraltet = a.marke !== marke(dateien); melden(); });
    melden(); return a;
  }

  // Wartet, bis die Bedingung gilt oder die Zeit um ist.
  const warten = (bedingung, ms) => new Promise(ok => {
    const pruefe = () => { if (bedingung()) fertig(); }, fertig = () => { clearTimeout(uhr); wartend.delete(pruefe); ok(); }, uhr = setTimeout(fertig, ms); wartend.add(pruefe); pruefe();
  });

  const srv = http.createServer((q, r) => {
    try {
      if (!herkunftPruefen(q, r)) return;
      r.setHeader('Cache-Control', 'no-store'); r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
      const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (rueck.annehmen(q, r, u, BEFEHLE)) return;
      if (q.method !== 'GET' && q.method !== 'HEAD') return json(r, 405, { fehler: 'Nicht erlaubt.' });
      if (Object.hasOwn(SEITEN, u)) { r.setHeader('content-type', `${SEITEN[u][1]}; charset=utf-8`); return r.end(readFileSync(join(HIER, SEITEN[u][0]))); }
      if (u === '/ereignisse') {
        r.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' }); r.write(`retry: 1500\ndata: ${JSON.stringify(z)}\n\n`); hoerer.add(r); q.on('close', () => hoerer.delete(r)); return;
      }
      if (u.startsWith('/paket/')) { const p = pakete.get(u.slice(7))?.bytes; if (!p) return json(r, 404, { fehler: 'Veraltet.' }); r.setHeader('content-type', 'application/zip'); r.setHeader('content-length', p.length); return r.end(q.method === 'HEAD' ? undefined : p); }
      if (u === '/datei' && z.auftrag?.paket && existsSync(z.auftrag.paket)) {
        r.setHeader('content-type', 'application/zip'); r.setHeader('content-disposition', `attachment; filename="${basename(z.auftrag.paket)}"`); return createReadStream(z.auftrag.paket).pipe(r);
      }
      if (u.startsWith('/player/dateien/')) {
        const d = [...pakete.values()].at(-1)?.dateien.find(d => d.name === u.slice(16)); if (!d || !existsSync(d.von)) return json(r, 404, { fehler: 'Gibt es nicht.' });
        r.setHeader('content-type', 'application/octet-stream'); r.setHeader('content-disposition', `attachment; filename="${d.name}"`); return createReadStream(d.von).pipe(r);
      }
      // Der Player ändert sich nie: Er darf im Zwischenspeicher bleiben, das macht jede Vorschau schneller.
      if (u.startsWith('/player/') && dateiSenden(player, u.slice(8), r, { 'Cache-Control': 'max-age=86400' })) return;
      json(r, 404, { fehler: 'Gibt es nicht.' });
    } catch (x) { if (!r.headersSent) json(r, 400, { fehler: x.message }); else r.destroy(); }
  });
  await new Promise((ok, nein) => { srv.once('error', nein); srv.listen(port, '127.0.0.1', ok); });
  // Nachsehen statt fs.watch: geht auf jedem System gleich und auch, wenn ein Editor die Datei ersetzt.
  const uhr = setInterval(() => { if (!baut && marke(dateien) !== gesehen) erneuern(); }, takt);
  erneuern();
  return {
    adresse: `http://127.0.0.1:${srv.address().port}/`, datei, zustand: () => z, speichern,
    // Bis die Vorschau dem jetzigen Stand der Datei entspricht
    async bereit(ms = 30000) { if (!baut && marke(dateien) !== gesehen) erneuern(); await warten(() => !baut && z.stand !== 'baut', ms); return z; },
    async auftragFertig(ms) { await warten(() => !z.auftrag?.laeuft, ms); return z.auftrag; },
    chatSetzen: rueck.chatSetzen, chatWartet: rueck.chatWartet, abholen: rueck.abholen, beantworten: rueck.beantworten,
    schliessen() { zu = true; clearInterval(uhr); rueck.schliessen(); for (const r of hoerer) r.end(); srv.closeAllConnections?.(); srv.close(); },
  };
}
