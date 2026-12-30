// Hilfen für bin/start.mjs, ohne Pakete.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, parse, resolve, sep } from 'node:path';

// Der geöffnete Projektordner, wenn das Programm ihn nennt oder dort startet. Startet es im Plugin, im Benutzerordner oder in einem
// Systemordner, liegt alles unter ~/lms-kurslab: ein Ort, den man wiederfindet.
export function arbeitsordnerWaehlen({ wurzel, cwd, umgebung = process.env, heim = homedir() }) {
  const gross = p => (process.platform === 'win32' ? p.toLowerCase() : p), in_ = (p, o) => gross(resolve(p) + sep).startsWith(gross(resolve(o).replace(/[\\/]+$/, '') + sep));
  const system = [umgebung.SystemRoot, umgebung.ProgramFiles, umgebung.LOCALAPPDATA && join(umgebung.LOCALAPPDATA, 'Programs')].filter(Boolean);
  const passt = p => p && existsSync(p) && !in_(p, wurzel) && gross(resolve(p)) !== gross(resolve(heim)) && resolve(p) !== parse(resolve(p)).root && !system.some(s => in_(p, s)) && !/[\\/]\.(claude|codex|gemini|config)([\\/]|$)/i.test(p);
  if (umgebung.KURSLAB_ARBEITSORDNER) return resolve(umgebung.KURSLAB_ARBEITSORDNER);
  return [umgebung.CLAUDE_PROJECT_DIR, cwd].find(passt) ?? join(heim, 'lms-kurslab');
}

const warten = ms => new Promise(ok => setTimeout(ok, ms));
// npm schreibt node_modules/.package-lock.json erst am Schluss: Fehlt sie, wurde nie oder nur halb installiert.
export async function paketeInstallieren(wurzel, { npm = npmCi, takt = 500, grenze = 300000 } = {}) {
  const fertig = () => existsSync(join(wurzel, 'node_modules', '.package-lock.json')), sperre = join(wurzel, '.installation');
  for (const start = Date.now(); !fertig(); await warten(takt)) {
    try { mkdirSync(sperre); } catch (x) {
      if (x.code !== 'EEXIST') throw new Error(`Der Ordner ${wurzel} ist nicht beschreibbar (${x.code}).`);
      // Ein zweites Programm installiert gerade; eine liegengebliebene Sperre gilt nach zehn Minuten nicht mehr.
      try { if (Date.now() - statSync(sperre).mtimeMs > 600000) rmSync(sperre, { recursive: true, force: true }); } catch { /* gerade weg */ }
      if (Date.now() - start > grenze) throw new Error(`Die Installation in ${wurzel} wird nicht fertig. Programm schliessen, den Ordner .installation löschen, neu starten.`);
      continue;
    }
    try { if (!fertig()) { console.error('lms-kurslab: Erster Start, die Pakete werden geladen (rund 100 MB) …'); await npm(wurzel); if (!fertig()) throw new Error('npm hat nichts installiert.'); } } finally { rmSync(sperre, { recursive: true, force: true }); }
  }
}
function npmCi(wurzel) {
  return new Promise((ok, nein) => {
    // npm schreibt nach stdout, das gehört hier dem Protokoll: beides nach stderr (2). Unter Windows ist npm eine .cmd-Datei und braucht die Shell.
    const kind = spawn('npm ci --ignore-scripts --omit=dev --no-audit --no-fund', { cwd: wurzel, shell: true, windowsHide: true, stdio: ['ignore', 2, 2] });
    kind.on('error', x => nein(new Error(`npm lässt sich nicht starten: ${x.message}`)));
    kind.on('close', c => (c ? nein(new Error('Die Pakete liessen sich nicht laden. Internet prüfen, dann das Programm neu starten.')) : ok()));
  });
}
