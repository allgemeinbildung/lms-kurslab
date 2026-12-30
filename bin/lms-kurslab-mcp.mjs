#!/usr/bin/env node
// MCP-Server (stdio) für lms-kurslab.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';

console.log = console.error;
console.info = console.error;

const HILFE = `Aufruf: lms-kurslab-mcp [--arbeitsordner <ordner>] [--ohne-browser] [--ausgabe <ordner>] [--quellen <ordner>]...

MCP-Server über stdin/stdout: Einheiten aus Bausteinen gestalten, in der Werkstatt ansehen, als SCORM speichern.

  --arbeitsordner <ordner>  hier liegen Einheiten und eigene Rezepte (rezepte/), nur hier werden sie geschrieben
                      (Standard: der Ordner, in dem das Programm den Server startet)
  --ohne-browser      die Werkstatt nicht von selbst im Browser öffnen

  Für einzelne H5P-Quellen (JSON):
  --ausgabe <ordner>  Ordner, in den gebaut werden darf (Standard: <projekt>/ausgabe)
  --quellen <ordner>  Ordner, aus denen Quellen gelesen werden dürfen; wiederholbar
                      (Standard: <projekt>/quellen)
  --version
  -h, --help
`;

let values;
try {
  ({ values } = parseArgs({
    options: {
      arbeitsordner: { type: 'string' },
      'ohne-browser': { type: 'boolean' },
      ausgabe: { type: 'string' },
      quellen: { type: 'string', multiple: true },
      version: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  }));
} catch (e) {
  console.error(`lms-kurslab-mcp: ${e.message}\n\n${HILFE}`);
  process.exit(2);
}
if (values.help) { process.stdout.write(HILFE); process.exit(0); }
if (values.version) {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  process.stdout.write(`lms-kurslab-mcp ${version}\n`);
  process.exit(0);
}

const { createKernServer } = await import('../lib/mcp.mjs');
const { server } = createKernServer({ ausgabe: values.ausgabe, quellen: values.quellen, arbeitsordner: values.arbeitsordner, browser: !values['ohne-browser'] });
const stop = () => process.exit(0);
process.stdin.on('end', stop);
process.stdin.on('close', stop);
await server.connect(new StdioServerTransport());
