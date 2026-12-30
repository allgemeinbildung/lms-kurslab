// Rückweg von der Lehrperson zum Chat, gemeinsam für die Werkstatt einer Einheit und eines Kurses: Kommentare, Wecken,
// Rückgängig und Gegenlesen nach direktem Bearbeiten, dazu die sichere Annahme der POST-Aufrufe der Seite.
import { readFileSync, writeFileSync } from 'node:fs';
import { localhostAllowedHostnames, localhostAllowedOrigins, validateHostHeader, validateOriginHeader } from '@modelcontextprotocol/server';
import { kommentareOeffnen } from './kommentare.mjs';
import { NACHRICHT, nachrichtSenden, perNachricht } from './wecken.mjs';

export const json = (r, status, o) => { r.statusCode = status; r.setHeader('content-type', 'application/json; charset=utf-8'); r.end(JSON.stringify(o)); };
// Genau die eigene Adresse: Eine andere Seite auf diesem Rechner darf hier nichts auslösen. Rückgabe false: schon beantwortet.
export function herkunftPruefen(q, r) {
  const h = validateHostHeader(q.headers.host, localhostAllowedHostnames()); if (!h.ok) { json(r, 403, { fehler: h.message }); return false; }
  const o = validateOriginHeader(q.headers.origin, localhostAllowedOrigins()); if (q.headers.origin && (!o.ok || new URL(q.headers.origin).host !== q.headers.host)) { json(r, 403, { fehler: 'Fremde Herkunft.' }); return false; }
  return true;
}

const inWorten = x => (typeof x === 'string' ? `«${x}»` : JSON.stringify(x));
// was: { art: 'Einheit' oder 'Kurs', der: 'Die Einheit' oder 'Der Kurs', des: 'der Einheit' oder 'des Kurses' }
// melden: zeigt der Seite den neuen Stand; geschrieben: nach jeder Änderung an einer Datei
export function rueckmeldungOeffnen(datei, { wecken = nachrichtSenden, melden, geschrieben, was }) {
  const kommentare = kommentareOeffnen(datei), wartende = new Set(), rueckweg = []; let chat = { art: 'keine' }, geweckt = null, letzte = null;
  // «arbeitet»: abgeholt, noch ohne Antwort. «geweckt»: Nachricht ist unterwegs. «bereit»: ein Klick weckt den Chat. «weg»: Die Lehrperson muss im Chat schreiben.
  const chatStand = () => (kommentare.zahl('abgeholt') ? 'arbeitet' : geweckt === false ? 'weg' : geweckt && kommentare.zahl('gesendet') ? 'geweckt' : wartende.size || perNachricht(chat) ? 'bereit' : 'weg');
  // Einmal pro Runde wecken: Was danach dazukommt, holt der Chat beim selben Abholen.
  function chatWecken() {
    if (!kommentare.zahl('gesendet')) return;
    if (wartende.size) { for (const r of wartende) r.end(`${NACHRICHT}\n${was.art}: ${datei}`); wartende.clear(); geweckt = true; return melden(); }
    if (geweckt || !perNachricht(chat)) return;
    geweckt = true; melden(); wecken(chat).then(ok => { if (!ok) { geweckt = false; melden(); } });
  }
  const BEFEHLE = {
    senden({ id }) { kommentare.senden(id); },
    antworten({ id, text }) { kommentare.antworten(id, text); },
    passt({ id }) { kommentare.passt(id); },
    loeschen({ id }) { kommentare.loeschen(id); },
    rueckgaengig() {
      const r = rueckweg.at(-1); if (!r) throw new Error('Es gibt nichts rückgängig zu machen.');
      if (readFileSync(r.pfad, 'utf8') !== r.nach) throw new Error(`${was.der} wurde seither anders geändert, zum Beispiel vom Chat. Rückgängig geht nicht mehr.`);
      rueckweg.pop(); letzte = null; writeFileSync(r.pfad, r.vor); geschrieben();
    },
    gegenlesen() {
      if (!letzte) throw new Error('Es gibt keine Änderung zum Gegenlesen.');
      kommentare.neu({ senden: true, ort: letzte.ort, text: `Ich habe das direkt geändert. Bitte gegenlesen: Passt es zum Rest ${was.des} (Zahlen, Antworten, Rückmeldungen)? Nur melden, noch nichts ändern.\n${letzte.aenderungen.map(x => `${x.feld}: ${inWorten(x.alt)} → ${inWorten(x.neu)}`).join('\n')}` });
      letzte = null;
    },
  };
  return {
    BEFEHLE, kommentieren: k => kommentare.neu(k),
    // Nach direktem Bearbeiten: schreibt die Datei und merkt sich den Weg zurück.
    geaendert({ pfad, vor, nach, aenderungen, ort }) { rueckweg.push({ pfad, vor, nach }); if (rueckweg.length > 30) rueckweg.shift(); letzte = { aenderungen, ort }; writeFileSync(pfad, nach); geschrieben(); },
    zustand: () => ({ kommentare: kommentare.liste().filter(k => k.status !== 'passt'), chat: chatStand(), zurueck: rueckweg.length > 0 }),
    // Nimmt POST /warten und POST /<Befehl> an. Rückgabe true: erledigt.
    annehmen(q, r, u, befehle) {
      if (q.method !== 'POST' || (u !== '/warten' && !Object.hasOwn(befehle, u.slice(1)))) return false;
      // Nur JSON: Eine fremde Seite kann das nicht ohne Vorabfrage schicken, und die lehnt der Server ab.
      if (!/^application\/json\b/.test(q.headers['content-type'] ?? '')) { json(r, 415, { fehler: 'JSON erwartet.' }); return true; }
      if (u === '/warten') {
        q.resume(); r.setHeader('content-type', 'text/plain; charset=utf-8'); r.flushHeaders(); wartende.add(r); r.on('close', () => { if (wartende.delete(r)) melden(); });
        geweckt = null; melden(); chatWecken(); return true;
      }
      let t = ''; q.setEncoding('utf8'); q.on('data', d => { t += d; if (t.length > 300000) q.destroy(); });
      q.on('end', () => { try { const a = befehle[u.slice(1)](JSON.parse(t)); melden(); chatWecken(); json(r, 200, { ok: true, ...a }); } catch (x) { json(r, 409, { fehler: x.message }); } }); return true;
    },
    chatSetzen(c) { if (c.art !== chat.art || c.sitzung !== chat.sitzung) { chat = c; geweckt = null; melden(); } },
    chatWartet: () => wartende.size > 0,
    abholen() { const l = kommentare.abholen(); geweckt = null; melden(); return l; },
    beantworten(id, status, t) { kommentare.beantworten(id, status, t); melden(); return kommentare.zahl('abgeholt') + kommentare.zahl('gesendet'); },
    schliessen() { for (const r of wartende) r.end(); },
  };
}
