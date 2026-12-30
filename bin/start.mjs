#!/usr/bin/env node
// Start als Plugin: prüft Node, installiert beim ersten Mal die Pakete, wählt den Arbeitsordner und startet den MCP-Server.
// Braucht selbst keine Pakete. stdout gehört dem Protokoll, alle Meldungen gehen nach stderr.
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arbeitsordnerWaehlen, paketeInstallieren } from '../lib/start.mjs';
import { nodeFehler } from '../lib/system.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), ende = t => { console.error(`lms-kurslab: ${t}`); process.exit(1); };
const alt = nodeFehler(); if (alt) ende(alt);
try { await paketeInstallieren(WURZEL); } catch (x) { ende(x.message); }
if (!process.argv.includes('--arbeitsordner')) {
  const echt = p => (existsSync(p) ? realpathSync(p) : resolve(p)), o = arbeitsordnerWaehlen({ wurzel: echt(WURZEL), cwd: echt(process.cwd()) });
  process.argv.push('--arbeitsordner', o, '--ausgabe', join(o, 'ausgabe'), '--quellen', join(o, 'quellen'));
}
await import('./lms-kurslab-mcp.mjs');
