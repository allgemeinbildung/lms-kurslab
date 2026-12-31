// Jedes eingebaute Format durchläuft dieselbe Prüfung wie ein eigenes, siehe lib/format-probe.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formate } from '../lib/bibliothek.mjs';
import { formatPruefen } from '../lib/format-probe.mjs';

for (const { name } of formate()) test(`Format ${name}`, { timeout: 180000 }, async () => { const r = await formatPruefen(name); assert.ok(r.ok, r.zeilen.join('\n')); assert.ok(!r.zeilen.some(z => /^FEHLER/.test(z))); });
