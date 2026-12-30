// Werkstatt: eine Einheit im Browser ansehen, während sie im Chat oder im Editor entsteht, und als geprüftes Paket speichern.
// Die Lehrperson kommentiert Stellen für den Chat oder ändert Texte selbst. Der Server läuft nur auf 127.0.0.1, Wahrheit ist immer die YAML-Datei.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localhostAllowedHostnames, localhostAllowedOrigins, validateHostHeader, validateOriginHeader } from '@modelcontextprotocol/server';
import { bausteinAendern, bausteinLesen } from './bearbeiten.mjs';
import { einheitLesen } from './einheit.mjs';
import { einheitBauen } from './einheit-bau.mjs';
import { warteschlangeErstellen } from './gemeinsam.mjs';
import { bloeckeZaehlen, kommentareOeffnen, stelleFinden } from './kommentare.mjs';
import { dateiSenden } from './spielen.mjs';
import { playerSeite, stelle, vorschauBauen } from './vorschau.mjs';
import { NACHRICHT, nachrichtSenden, perNachricht } from './wecken.mjs';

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

export async function werkstattStarten(einheit, { port = 0, takt = 300, bau = einheitBauen, wecken = nachrichtSenden } = {}) {
  const datei = resolve(einheit), basis = dirname(datei); if (!existsSync(datei)) throw new Error(`Die Datei ${datei} gibt es nicht.`);
  const player = await playerSeite(), hoerer = new Set(), wartend = new Set(), pakete = new Map();
  const z = { datei: basename(datei), ordner: basis, titel: basename(datei), stand: 'baut', fassung: 0, paket: null, bauzeit: null, fehler: [], warnungen: [], hinweise: [], auftrag: null, gliederung: [], kommentare: [], chat: 'weg', zurueck: false };
  const kommentare = kommentareOeffnen(datei), wartende = new Set(), rueckweg = [];
  let chat = { art: 'keine' }, geweckt = null, letzte = null;
  let gesehen = '', dateien = [datei], baut = false, nochmal = false, zu = false, auftragNr = 0, bestehen = 60;
  // «arbeitet»: abgeholt, noch ohne Antwort. «geweckt»: Nachricht ist unterwegs. «bereit»: ein Klick weckt den Chat. «weg»: Die Lehrperson muss im Chat schreiben.
  const chatStand = () => (kommentare.zahl('abgeholt') ? 'arbeitet' : geweckt === false ? 'weg' : geweckt && kommentare.zahl('gesendet') ? 'geweckt' : wartende.size || perNachricht(chat) ? 'bereit' : 'weg');
  const melden = () => { z.kommentare = kommentare.liste().filter(k => k.status !== 'passt'); z.chat = chatStand(); z.zurueck = rueckweg.length > 0; const t = `data: ${JSON.stringify(z)}\n\n`; for (const r of hoerer) r.write(t); for (const f of [...wartend]) f(); };
  const befund = e => b => ({ regel: b.regel, ort: stelle(e, b.pfad), text: b.text });

  // Einmal pro Runde wecken: Was danach dazukommt, holt der Chat beim selben Abholen.
  function chatWecken() {
    if (!kommentare.zahl('gesendet')) return;
    if (wartende.size) { for (const r of wartende) r.end(`${NACHRICHT}\nEinheit: ${datei}`); wartende.clear(); geweckt = true; return melden(); }
    if (geweckt || !perNachricht(chat)) return;
    geweckt = true; melden(); wecken(chat).then(ok => { if (!ok) { geweckt = false; melden(); } });
  }
  const schreiben = t => { writeFileSync(datei, t); erneuern(); };
  function ortVon(s = {}) { const g = pakete.get(s.paket) ?? [...pakete.values()].at(-1) ?? { e: einheitLesen(datei).e, bloecke: [] }; return stelleFinden(g.e, g.bloecke, s); }
  const inWorten = x => (typeof x === 'string' ? `«${x}»` : JSON.stringify(x));
  // Was die Seite auslösen darf (POST /<name>). Die Rückgabe geht als JSON zurück.
  const BEFEHLE = {
    speichern({ format }) { speichern(format); },
    kommentar({ text, senden, stelle: s }) { kommentare.neu({ text, senden: !!senden, zitat: s?.zitat, ort: ortVon(s) }); },
    senden({ id }) { kommentare.senden(id); },
    antworten({ id, text }) { kommentare.antworten(id, text); },
    passt({ id }) { kommentare.passt(id); },
    loeschen({ id }) { kommentare.loeschen(id); },
    oeffnen(s) {
      const o = ortVon(s); if (s.kapitel != null && o.baustein == null) throw new Error('Hier gibt es nichts zum Bearbeiten. Wählen Sie eine Stelle in einem Kapitel.');
      return bausteinLesen(readFileSync(datei, 'utf8'), o);
    },
    bearbeiten(a) {
      const vor = readFileSync(datei, 'utf8'), r = bausteinAendern(vor, a, basis); if (!r.aenderungen.length) return { geaendert: 0 };
      rueckweg.push({ vor, nach: r.text }); if (rueckweg.length > 30) rueckweg.shift();
      letzte = { aenderungen: r.aenderungen, ort: ortVon({ kapitel: a.kapitel, baustein: a.baustein }) }; schreiben(r.text); return { geaendert: r.aenderungen.length };
    },
    rueckgaengig() {
      const r = rueckweg.at(-1); if (!r) throw new Error('Es gibt nichts rückgängig zu machen.');
      if (readFileSync(datei, 'utf8') !== r.nach) throw new Error('Die Einheit wurde seither anders geändert, zum Beispiel vom Chat. Rückgängig geht nicht mehr.');
      rueckweg.pop(); letzte = null; schreiben(r.vor);
    },
    gegenlesen() {
      if (!letzte) throw new Error('Es gibt keine Änderung zum Gegenlesen.');
      kommentare.neu({ senden: true, ort: letzte.ort, text: `Ich habe das direkt geändert. Bitte gegenlesen: Passt es zum Rest der Einheit (Zahlen, Antworten, Rückmeldungen)? Nur melden, noch nichts ändern.\n${letzte.aenderungen.map(x => `${x.feld}: ${inWorten(x.alt)} → ${inWorten(x.neu)}`).join('\n')}` }); letzte = null;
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

  const json = (r, status, o) => { r.statusCode = status; r.setHeader('content-type', 'application/json; charset=utf-8'); r.end(JSON.stringify(o)); };
  const srv = http.createServer((q, r) => {
    try {
      const h = validateHostHeader(q.headers.host, localhostAllowedHostnames()); if (!h.ok) return json(r, 403, { fehler: h.message });
      // Genau die eigene Adresse: Eine andere Seite auf diesem Rechner darf hier nichts auslösen.
      const o = validateOriginHeader(q.headers.origin, localhostAllowedOrigins()); if (q.headers.origin && (!o.ok || new URL(q.headers.origin).host !== q.headers.host)) return json(r, 403, { fehler: 'Fremde Herkunft.' });
      r.setHeader('Cache-Control', 'no-store'); r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
      const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (q.method === 'POST' && (u === '/warten' || Object.hasOwn(BEFEHLE, u.slice(1)))) {
        // Nur JSON: Eine fremde Seite kann das nicht ohne Vorabfrage schicken, und die lehnt der Server ab.
        if (!/^application\/json\b/.test(q.headers['content-type'] ?? '')) return json(r, 415, { fehler: 'JSON erwartet.' });
        if (u === '/warten') {
          q.resume(); r.setHeader('content-type', 'text/plain; charset=utf-8'); r.flushHeaders(); wartende.add(r); r.on('close', () => { if (wartende.delete(r)) melden(); });
          geweckt = null; melden(); return chatWecken();
        }
        let t = ''; q.setEncoding('utf8'); q.on('data', d => { t += d; if (t.length > 300000) q.destroy(); });
        q.on('end', () => { try { const a = BEFEHLE[u.slice(1)](JSON.parse(t)); melden(); chatWecken(); json(r, 200, { ok: true, ...a }); } catch (x) { json(r, 409, { fehler: x.message }); } }); return;
      }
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
    chatSetzen(c) { if (c.art !== chat.art || c.sitzung !== chat.sitzung) { chat = c; geweckt = null; melden(); } },
    chatWartet: () => wartende.size > 0,
    abholen() { const l = kommentare.abholen(); geweckt = null; melden(); return l; },
    beantworten(id, status, t) { kommentare.beantworten(id, status, t); melden(); return kommentare.zahl('abgeholt') + kommentare.zahl('gesendet'); },
    schliessen() { zu = true; clearInterval(uhr); for (const r of [...hoerer, ...wartende]) r.end(); srv.closeAllConnections?.(); srv.close(); },
  };
}
