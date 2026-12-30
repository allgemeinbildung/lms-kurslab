// Setzt die Fassung überall gleich: node werkzeuge/fassung.mjs 0.1.1
// Ohne neue Fassung bekommen Programme mit installiertem Plugin die Änderungen nicht.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const v = process.argv[2]; if (!/^\d+\.\d+\.\d+$/.test(v ?? '')) { console.error('Aufruf: node werkzeuge/fassung.mjs 0.1.1'); process.exit(2); }
for (const d of ['package.json', 'package-lock.json', '.claude-plugin/plugin.json', '.codex-plugin/plugin.json', '.antigravity-plugin/plugin.json']) {
  const p = fileURLToPath(new URL(`../${d}`, import.meta.url)), j = JSON.parse(readFileSync(p, 'utf8')); j.version = v; if (j.packages?.['']) j.packages[''].version = v;
  writeFileSync(p, JSON.stringify(j, null, 2) + '\n'); console.log(`${d}: ${v}`);
}
