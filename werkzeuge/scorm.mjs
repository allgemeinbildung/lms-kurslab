// Dünner Aufruf von lib/scorm.mjs (scormSchreiben); die Logik steht dort.
// Aufruf: node werkzeuge/scorm.mjs <paket.h5p> <ziel.scorm.zip> [--titel "…"] [--bestehen 60] [--ohne-zwischenstand]
// Schreibt nie über eine bestehende Datei.
import { scormSchreiben } from '../lib/scorm.mjs';

const [, , h5p, aus, ...rest] = process.argv;
if (!h5p || !aus) {
  console.error('Aufruf: node werkzeuge/scorm.mjs <paket.h5p> <ziel.scorm.zip> [--titel "…"] [--bestehen 60] [--ohne-zwischenstand]');
  process.exit(2);
}
const opt = name => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const mitZwischenstand = !rest.includes('--ohne-zwischenstand');
try {
  const r = await scormSchreiben({ h5p, ziel: aus, titel: opt('--titel'), bestehen: opt('--bestehen'), zwischenstand: mitZwischenstand });
  console.log(`${aus} geschrieben: «${r.titel}», SCORM ${r.scormVersion}, Bestehensgrenze ${r.passMark ?? 'vom Inhalt'}, ` +
    `${r.bibliotheken} Bibliotheken, Player ${r.player}, reporting an` +
    (r.hinweis ? `, ${r.hinweis}` : '') + (r.zwischenstand ? `, Zwischenstand an (Maximum ${r.maximum} Punkte)` : ''));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
