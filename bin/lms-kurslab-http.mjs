#!/usr/bin/env node
// HTTP-Dienst für lms-kurslab: /mcp und einfache Aufrufe, nur mit Zugangstoken, Standard 127.0.0.1.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const HILFE = `Aufruf: lms-kurslab-http [--port <zahl>] [--host <adresse>] [--ausgabe <ordner>] [--zeitgrenze <sekunden>]

HTTP-Dienst. Token aus der Umgebungsvariable KURSLAB_TOKEN (mindestens 16 Zeichen); ohne Token
startet der Dienst nicht. Jede Anfrage ausser GET /gesund braucht «Authorization: Bearer <token>».

  POST /mcp                 MCP (Werkzeuge kurslab_vorgaben, kurslab_pruefen, kurslab_bauen)
  GET  /gesund              läuft? (ohne Token)
  GET  /vorgaben[/<zweck>]  Liste der Zwecke oder Text
  GET  /typen[/<Typ>]       Liste der H5P-Typen oder Typ-Doku von h5p-author
  POST /pruefen             { quelle, scorm?, bauprobe? }
  POST /bauen               { quelle, titel?, bestehen?, scorm?, standalone?, zwischenstand?, trotzFehlern? }
  GET  /ausgabe/<pfad>      gebaute Datei herunterladen

  --port <zahl>             Standard 8791; 0 wählt einen freien Port
  --host <adresse>          Standard 127.0.0.1; ein anderer Host nur, wenn ausdrücklich gewollt
  --ausgabe <ordner>        Ordner, in den gebaut wird (Standard: <projekt>/ausgabe)
  --zeitgrenze <sekunden>   höchstens so lange wartet eine Bau-Anfrage (Standard 300)
  --version
  -h, --help

Token erzeugen (PowerShell, nur für diese Sitzung):
  $env:KURSLAB_TOKEN = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
`;

let values;
try {
  ({ values } = parseArgs({
    options: {
      port: { type: 'string' },
      host: { type: 'string' },
      ausgabe: { type: 'string' },
      zeitgrenze: { type: 'string' },
      version: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  }));
} catch (e) {
  console.error(`lms-kurslab-http: ${e.message}\n\n${HILFE}`);
  process.exit(2);
}
if (values.help) { process.stdout.write(HILFE); process.exit(0); }
if (values.version) {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  process.stdout.write(`lms-kurslab-http ${version}\n`);
  process.exit(0);
}

const port = values.port === undefined ? 8791 : Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`lms-kurslab-http: ungültiger Port «${values.port}»`);
  process.exit(2);
}
const zeitgrenze = values.zeitgrenze === undefined ? 300 : Number(values.zeitgrenze);
if (!(zeitgrenze > 0)) {
  console.error(`lms-kurslab-http: ungültige Zeitgrenze «${values.zeitgrenze}»`);
  process.exit(2);
}

const { createKernHttp, TOKEN_MINDESTLAENGE } = await import('../lib/http.mjs');
const token = process.env.KURSLAB_TOKEN;
if (!token || token.length < TOKEN_MINDESTLAENGE) {
  console.error(`lms-kurslab-http: KURSLAB_TOKEN fehlt oder ist kürzer als ${TOKEN_MINDESTLAENGE} Zeichen; der Dienst startet nicht.\n\n${HILFE}`);
  process.exit(2);
}

const host = values.host ?? '127.0.0.1';
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
  console.error(`lms-kurslab-http: Achtung, Host ${host} ist nicht nur lokal erreichbar.`);
}

const dienst = createKernHttp({ token, host, ausgabe: values.ausgabe, zeitgrenzeMs: zeitgrenze * 1000 });
let adresse;
try {
  adresse = await dienst.listen(port);
} catch (e) {
  console.error(`lms-kurslab-http: Start fehlgeschlagen: ${e.message}`);
  process.exit(1);
}
const zeigeHost = adresse.host.includes(':') ? `[${adresse.host}]` : adresse.host;
console.error(`lms-kurslab-http läuft auf http://${zeigeHost}:${adresse.port} (Ausgabe: ${dienst.ausgabeOrdner})`);

let beendet = false;
const stop = async () => {
  if (beendet) return;
  beendet = true;
  await dienst.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
