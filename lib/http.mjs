// HTTP-Hülle für lms-kurslab: /mcp (dieselben drei Werkzeuge wie über stdio) und einfache Aufrufe
// für Apps (Vorgaben, Prüfen, Bauen, Herunterladen). Alles hinter einem Zugangstoken, nur
// node:http, kein Web-Framework. Der Dienst ruft kein Sprachmodell auf.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMcpHandler, localhostAllowedHostnames, localhostAllowedOrigins,
  validateHostHeader, validateOriginHeader,
} from '@modelcontextprotocol/server';
import { createKernServer } from './mcp.mjs';
import { pruefen } from './pruefen.mjs';
import {
  bauenInAusgabe, bauErgebnisMitVerweisen, bauprobe, innerhalb, quelleAblegen, typDoku, typenListe,
  vorgabenListe, vorgabenText, warteschlangeErstellen,
} from './gemeinsam.mjs';
import { vorgabe } from './vorgaben.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8')).version;
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
export const TOKEN_MINDESTLAENGE = 16;

const ARTEN = {
  '.h5p': 'application/zip', '.zip': 'application/zip', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

class HttpFehler extends Error {
  constructor(status, text) { super(text); this.status = status; }
}

function digest(s) { return createHash('sha256').update(String(s), 'utf8').digest(); }

function json(res, status, objekt, extra = {}) {
  const body = JSON.stringify(objekt, null, 2) + '\n';
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}

function koerperLesen(req, grenze) {
  return new Promise((ok, nein) => {
    const laenge = Number(req.headers['content-length']);
    if (Number.isFinite(laenge) && laenge > grenze) { req.resume(); return nein(new HttpFehler(413, `Anfragekörper grösser als ${grenze} Bytes.`)); }
    const teile = [];
    let summe = 0;
    req.on('data', d => {
      summe += d.length;
      if (summe > grenze) { req.removeAllListeners('data'); req.resume(); nein(new HttpFehler(413, `Anfragekörper grösser als ${grenze} Bytes.`)); return; }
      teile.push(d);
    });
    req.on('end', () => ok(Buffer.concat(teile)));
    req.on('error', nein);
  });
}

async function jsonKoerper(req, grenze) {
  const art = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (art !== 'application/json') throw new HttpFehler(415, 'Content-Type muss application/json sein.');
  const roh = await koerperLesen(req, grenze);
  let daten;
  try { daten = JSON.parse(roh.toString('utf8')); } catch (e) { throw new HttpFehler(400, `Kein gültiges JSON: ${e.message}`); }
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) throw new HttpFehler(400, 'Der Körper muss ein JSON-Objekt sein.');
  return daten;
}

function quellePruefen(daten) {
  const q = daten.quelle;
  if (!q || typeof q !== 'object' || Array.isArray(q)) throw new HttpFehler(400, '«quelle» muss ein Objekt sein (über HTTP gibt es keinen «pfad»).');
  return q;
}

function optional(daten, feld, art) {
  const w = daten[feld];
  if (w === undefined || w === null) return undefined;
  if (typeof w !== art) throw new HttpFehler(400, `«${feld}» muss vom Typ ${art} sein.`);
  return w;
}

export function createKernHttp({
  token, ausgabe, host = '127.0.0.1', zeitgrenzeMs = 300000, maxWartend = 4, maxKoerper = 2 * 1024 * 1024,
  protokoll = (zeile) => process.stderr.write(zeile + '\n'),
} = {}) {
  if (typeof token !== 'string' || token.length < TOKEN_MINDESTLAENGE) {
    throw new Error(`Ein Zugangstoken mit mindestens ${TOKEN_MINDESTLAENGE} Zeichen ist Pflicht.`);
  }
  const tokenDigest = digest(token);
  const ausgabeOrdner = resolve(ausgabe ?? join(WURZEL, 'ausgabe'));
  const nurLokal = LOOPBACK.has(host);
  const warteschlange = warteschlangeErstellen({ zeitgrenzeMs, maxWartend });

  const mcp = createMcpHandler(
    () => createKernServer({ ausgabe: ausgabeOrdner, http: { warteschlange } }).server,
    { legacy: 'stateless', maxRequestBodySize: maxKoerper, onerror: e => protokoll(`mcp: ${e.message}`) },
  );

  function tokenOk(req) {
    const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization ?? ''));
    if (!m) return false;
    return timingSafeEqual(digest(m[1].trim()), tokenDigest);
  }

  async function mcpWeiterreichen(req, res) {
    const koerper = req.method === 'POST' ? await koerperLesen(req, maxKoerper) : undefined;
    const kopf = new Headers();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i];
      if (name.toLowerCase() === 'authorization') continue; // Token bleibt beim Tor
      kopf.append(name, req.rawHeaders[i + 1]);
    }
    const abbruch = new AbortController();
    res.on('close', () => { if (!res.writableEnded) abbruch.abort(); });
    const webReq = new Request(`http://${req.headers.host ?? '127.0.0.1'}${req.url}`, {
      method: req.method, headers: kopf, body: koerper?.length ? koerper : undefined, signal: abbruch.signal,
    });
    const antwort = await mcp.fetch(webReq);
    const ausKopf = {};
    antwort.headers.forEach((w, n) => { ausKopf[n] = w; });
    res.writeHead(antwort.status, ausKopf);
    if (!antwort.body) { res.end(); return; }
    const leser = antwort.body.getReader();
    try {
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        if (!res.write(value)) await new Promise(ok => res.once('drain', ok));
      }
    } finally {
      res.end();
    }
  }

  function herunterladen(res, pfadTeil) {
    let segmente;
    try { segmente = pfadTeil.split('/').map(decodeURIComponent); } catch { throw new HttpFehler(400, 'Ungültiger Pfad.'); }
    if (!segmente.length || segmente.some(s => !s || s === '.' || s === '..' || /[\\/\0:]/.test(s))) {
      throw new HttpFehler(400, 'Ungültiger Pfad.');
    }
    const abs = join(ausgabeOrdner, ...segmente);
    if (!innerhalb(abs, [ausgabeOrdner])) throw new HttpFehler(403, 'Nur Dateien im Ausgabeordner.');
    let info;
    try { info = statSync(abs); } catch { throw new HttpFehler(404, 'Datei nicht gefunden.'); }
    if (!info.isFile()) throw new HttpFehler(404, 'Datei nicht gefunden.');
    const endung = extname(abs).toLowerCase();
    const kopf = {
      'Content-Type': ARTEN[endung] ?? 'application/octet-stream', 'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
    };
    if (endung === '.h5p' || endung === '.zip') kopf['Content-Disposition'] = `attachment; filename="${segmente.at(-1).replace(/"/g, '')}"`;
    res.writeHead(200, kopf);
    createReadStream(abs).pipe(res);
  }

  async function bauenAufruf(daten) {
    const quelle = quellePruefen(daten);
    const optionen = {
      titel: optional(daten, 'titel', 'string'),
      bestehen: optional(daten, 'bestehen', 'number'),
      scorm: optional(daten, 'scorm', 'boolean'),
      standalone: optional(daten, 'standalone', 'boolean'),
      zwischenstand: optional(daten, 'zwischenstand', 'boolean'),
      trotzFehlern: optional(daten, 'trotzFehlern', 'boolean'),
    };
    if (optionen.bestehen !== undefined && (optionen.bestehen < 0 || optionen.bestehen > 100)) throw new HttpFehler(400, '«bestehen» liegt zwischen 0 und 100.');
    return warteschlange(async () => {
      // Abgelehnte Quellen nicht ablegen: erst prüfen, dann schreiben
      const vorab = pruefen(quelle, { scorm: optionen.scorm ?? true });
      if (vorab.fehler.length && !optionen.trotzFehlern) {
        return { status: 'abgelehnt', fehler: vorab.fehler, warnungen: vorab.warnungen };
      }
      const quellDatei = quelleAblegen(quelle, ausgabeOrdner);
      const r = await bauenInAusgabe(quellDatei, ausgabeOrdner, optionen);
      if (r.fehlerText) throw new HttpFehler(500, r.fehlerText);
      return bauErgebnisMitVerweisen(r, quellDatei, ausgabeOrdner);
    });
  }

  async function bearbeiten(req, res) {
    const url = new URL(req.url, 'http://lms-kurslab.invalid');
    const pfad = url.pathname;

    if (nurLokal) {
      const h = validateHostHeader(req.headers.host, localhostAllowedHostnames());
      if (!h.ok) return json(res, 403, { fehler: h.message });
    }
    const o = validateOriginHeader(req.headers.origin, nurLokal ? localhostAllowedOrigins() : []);
    if (req.headers.origin && !o.ok) return json(res, 403, { fehler: o.message });

    if (pfad === '/gesund') {
      if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur GET.' }, { Allow: 'GET' });
      return json(res, 200, { status: 'läuft', name: 'lms-kurslab', version: VERSION });
    }

    if (!tokenOk(req)) return json(res, 401, { fehler: 'Zugangstoken fehlt oder ist falsch (Authorization: Bearer <token>).' }, { 'WWW-Authenticate': 'Bearer' });

    if (pfad === '/mcp') return mcpWeiterreichen(req, res);

    if (pfad === '/vorgaben' || pfad.startsWith('/vorgaben/')) {
      if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur GET.' }, { Allow: 'GET' });
      if (pfad === '/vorgaben' || pfad === '/vorgaben/') return json(res, 200, { zwecke: vorgabenListe() });
      const zweck = decodeURIComponent(pfad.slice('/vorgaben/'.length));
      try {
        return json(res, 200, { zweck, kopf: vorgabe(zweck).kopf, text: vorgabenText(zweck) });
      } catch (e) {
        return json(res, 404, { fehler: e.message });
      }
    }

    if (pfad === '/typen' || pfad.startsWith('/typen/')) {
      if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur GET.' }, { Allow: 'GET' });
      if (pfad === '/typen' || pfad === '/typen/') return json(res, 200, { typen: typenListe() });
      const typ = decodeURIComponent(pfad.slice('/typen/'.length));
      const text = typDoku(typ);
      if (text === null) return json(res, 404, { fehler: `Unbekannter Typ «${typ}».` });
      return json(res, 200, { typ, text });
    }

    if (pfad === '/pruefen') {
      if (req.method !== 'POST') return json(res, 405, { fehler: 'Nur POST.' }, { Allow: 'POST' });
      const daten = await jsonKoerper(req, maxKoerper);
      const quelle = quellePruefen(daten);
      const scorm = optional(daten, 'scorm', 'boolean') ?? true;
      const { fehler, warnungen } = pruefen(quelle, { scorm });
      if (optional(daten, 'bauprobe', 'boolean')) fehler.push(...await bauprobe(quelle));
      return json(res, 200, { ok: fehler.length === 0, fehler, warnungen });
    }

    if (pfad === '/bauen') {
      if (req.method !== 'POST') return json(res, 405, { fehler: 'Nur POST.' }, { Allow: 'POST' });
      const daten = await jsonKoerper(req, maxKoerper);
      let e;
      try {
        e = await bauenAufruf(daten);
      } catch (f) {
        if (f.code === 'VOLL') throw new HttpFehler(503, f.message);
        if (f.code === 'ZEIT') throw new HttpFehler(504, f.message);
        throw f;
      }
      return json(res, e.status === 'ok' ? 200 : 422, e);
    }

    if (pfad.startsWith('/ausgabe/')) {
      if (req.method !== 'GET') return json(res, 405, { fehler: 'Nur GET.' }, { Allow: 'GET' });
      // Roh aus req.url, damit kodierte Segmente (%2e%2e, %2F) nicht vorher zusammenfallen
      const roh = req.url.split('?')[0].slice('/ausgabe/'.length);
      return herunterladen(res, roh);
    }

    return json(res, 404, { fehler: `Unbekannter Pfad ${pfad}.` });
  }

  const server = createServer((req, res) => {
    const start = Date.now();
    res.on('finish', () => protokoll(`${req.method} ${req.url.split('?')[0]} ${res.statusCode} ${Date.now() - start} ms`));
    bearbeiten(req, res).catch(e => {
      const status = e instanceof HttpFehler ? e.status : 500;
      if (status === 500) protokoll(`Fehler: ${e.stack ?? e.message}`);
      if (res.headersSent) { res.destroy(); return; }
      json(res, status, { fehler: status === 500 && !(e instanceof HttpFehler) ? `Interner Fehler: ${e.message}` : e.message },
        status === 413 ? { Connection: 'close' } : {});
    });
  });

  return {
    server,
    ausgabeOrdner,
    listen(port = 8791) {
      return new Promise((ok, nein) => {
        server.once('error', nein);
        server.listen(port, host, () => {
          server.off('error', nein);
          const a = server.address();
          ok({ host: a.address, port: a.port });
        });
      });
    },
    async close() {
      await mcp.close();
      const zu = new Promise(ok => server.close(() => ok()));
      server.closeAllConnections?.();
      await zu;
    },
  };
}
