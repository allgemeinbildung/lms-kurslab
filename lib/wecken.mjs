// Weckt den Chat, wenn die Lehrperson in der Werkstatt auf «Senden» klickt. Solange niemand klickt, läuft kein Modell.
// Claude Code und Antigravity: bin/warten.mjs hängt im Hintergrund am Server und endet beim Klick. Codex und OpenCode: Nachricht an die laufende Sitzung.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WARTEN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'warten.mjs').replaceAll('\\', '/');
// Fester Wortlaut ohne Text der Lehrperson: Er geht durch eine Shell und als Nachricht an ein Modell.
export const NACHRICHT = 'Neue Kommentare aus der Werkstatt. Bitte kurslab_kommentare_abholen aufrufen und umsetzen.';

// Welches Programm ruft auf, und in welcher Sitzung? { art: 'hintergrund' | 'codex' | 'opencode' | 'keine', sitzung }
export function chatErkennen(name = '', meta = {}) {
  const gut = s => (typeof s === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(s) ? s : null), oc = gut(meta?.['ai.opencode/sessionID']), cx = gut(meta?.threadId);
  if (oc) return { art: 'opencode', sitzung: oc };
  if (cx && /codex/i.test(name)) return { art: 'codex', sitzung: cx };
  return { art: /claude|antigravity|agy/i.test(name) ? 'hintergrund' : 'keine' };
}
export const perNachricht = chat => ['codex', 'opencode'].includes(chat.art);
export function befehl(chat, windows = process.platform === 'win32') {
  if (chat.art === 'codex') return `codex queue --thread ${chat.sitzung} --message "${NACHRICHT}"`;
  if (chat.art !== 'opencode') return null;
  const json = JSON.stringify({ text: NACHRICHT });
  return `opencode api post /api/session/${chat.sitzung}/prompt --data ${windows ? `"${json.replaceAll('"', '\\"')}"` : `'${json}'`}`;
}
export function nachrichtSenden(chat, { grenze = 30000 } = {}) {
  const b = befehl(chat); if (!b) return Promise.resolve(false);
  return new Promise(ok => {
    // Beide Programme sind unter Windows .cmd-Dateien und brauchen die Shell.
    const kind = spawn(b, { shell: true, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }); let grund = '';
    const uhr = setTimeout(() => { kind.kill(); ok(false); }, grenze); kind.stderr.on('data', d => { grund = (grund + d).slice(-500); });
    kind.on('error', () => { clearTimeout(uhr); ok(false); });
    kind.on('close', c => { clearTimeout(uhr); if (c) console.error(`lms-kurslab: Der Chat liess sich nicht wecken: ${grund.trim()}`); ok(c === 0); });
  });
}
// Was der Chat nach dem Öffnen und nach jeder Runde tun soll
export function warteText(chat, adresse, wartet) {
  if (perNachricht(chat)) return 'Kommentare aus der Werkstatt kommen von selbst als Nachricht. Nicht darauf warten.';
  if (chat.art === 'keine') return 'Der Lehrperson sagen: Nach dem Senden im Chat «Kommentare holen» schreiben.';
  return wartet ? 'Das Warten auf Kommentare läuft schon im Hintergrund.' : `Damit ein Klick auf «Senden» dich weckt, jetzt diesen Befehl als Hintergrundbefehl starten (nicht darauf warten, nicht nachfragen): node "${WARTEN}" ${new URL(adresse).port}`;
}
