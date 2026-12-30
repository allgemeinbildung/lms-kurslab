// Schnelle Vorschau einer Einheit (OLAT-Fassung). Das Paket enthält nur Inhalt und Medien, die Bibliotheken liegen in der
// Standalone-Seite. So entfällt das Umpacken in h5p-author, das bei jedem Paket mit Medien 4 bis 5 Sekunden kostet.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPackage } from '@missing-elements/h5p-author';
import { buildSite } from '@missing-elements/h5p-embed';
import { ZipWriter, Uint8ArrayReader, Uint8ArrayWriter, TextReader } from '@zip.js/zip.js';
import { einheitLesen, einheitPruefen, einheitSchreiben, uebersetzen } from './einheit.mjs';
import { oberflaecheDeutsch } from './oberflaeche.mjs';
import { pruefen } from './pruefen.mjs';

const WEB = /^https?:/i;

// Abrufe (Audio, Angaben zu YouTube) einmal machen und behalten; nur Gelungenes, damit ein Ausfall nicht hängen bleibt.
const abrufe = new Map();
async function holen(adresse, optionen) {
  const k = String(adresse?.url ?? adresse);
  if (!abrufe.has(k)) {
    const r = await fetch(adresse, optionen); if (!r.ok) return r;
    abrufe.set(k, { daten: await r.arrayBuffer(), status: r.status, kopf: [...r.headers].filter(([n]) => !/encoding|length/.test(n)), url: r.url });
  }
  const x = abrufe.get(k), r = new Response(x.daten.slice(0), { status: x.status, headers: x.kopf });
  Object.defineProperty(r, 'url', { value: x.url }); return r;
}

// Quelle und fertiger Inhalt haben denselben Aufbau: Webadressen zurücksetzen, lokale Dateien einsammeln.
function medienZuordnen(quelle, inhalt, basis, dateien) {
  if (!quelle || !inhalt || typeof quelle !== 'object' || typeof inhalt !== 'object') return;
  for (const [k, q] of Object.entries(quelle)) {
    const c = inhalt[k];
    if (typeof q?.path === 'string' && typeof c?.path === 'string') { if (WEB.test(q.path)) c.path = q.path; else dateien.set(c.path, resolve(basis, q.path)); } else medienZuordnen(q, c, basis, dateien);
  }
}

// Rückgabe { titel, fehler, warnungen, hinweise, paket }; paket (Bytes) nur ohne Fehler.
export async function vorschauBauen(datei) {
  const u = await einheitSchreiben(datei, { ziel: 'scorm', ordner: 'vorschau' });
  const aus = { titel: u.e?.titel ?? basename(datei), fehler: u.fehler, warnungen: u.warnungen, hinweise: u.hinweise ?? [], bestehen: u.profil?.bestehen, dateien: u.dateien ?? [], paket: null, e: u.e };
  if (!u.quelle) return aus;
  const p = pruefen(u.quelle, { scorm: true }); aus.fehler = [...u.fehler, ...p.fehler]; aus.warnungen = [...u.warnungen, ...p.warnungen];
  if (p.fehler.length) return aus;
  const basis = dirname(u.json), dateien = new Map(); let r;
  try { r = await buildPackage(oberflaecheDeutsch(u.quelle), undefined, { check: true, base: basis, within: [basis], fetch: holen }); } catch (x) {
    aus.fehler = x.problems?.length ? x.problems.map(p => ({ regel: 'h5p-author', pfad: p.path, text: p.message })) : [{ regel: 'h5p-author', pfad: '', text: x.message }]; return aus;
  }
  medienZuordnen(u.quelle.params, r.content, basis, dateien);
  const w = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await w.add('h5p.json', new TextReader(JSON.stringify(r.manifest)));
  await w.add('content/content.json', new TextReader(JSON.stringify(r.content)));
  for (const [n, d] of dateien) if (r.media.includes(n)) await w.add(`content/${n}`, new Uint8ArrayReader(readFileSync(d)), { level: 0 });
  aus.paket = Buffer.from(await w.close());
  return aus;
}

// Prüft eine Einheit, ohne etwas zu bauen oder zu schreiben.
export function einheitBefunde(datei) {
  const { e, fehler } = einheitLesen(datei); return fehler ? { fehler, warnungen: [], hinweise: [] } : befundeVon(e, dirname(resolve(datei)));
}
export function befundeVon(e, basis) {
  const { fehler, warnungen } = einheitPruefen(e); if (fehler.length) return { e, fehler, warnungen, hinweise: [] };
  try {
    const u = uebersetzen(e, { basis, ziel: 'scorm' }), p = pruefen(u.quelle, { scorm: true });
    return { e, fehler: p.fehler, warnungen: [...warnungen, ...p.warnungen], hinweise: u.hinweise };
  } catch (x) { return { e, fehler: [{ regel: 'einheit', pfad: '', text: x.message }], warnungen, hinweise: [] }; }
}

// Macht aus «kapitel.1.bausteine.2.fragen.0» eine Stelle, die man in der Einheit findet.
export function stelle(e, pfad) {
  const teile = String(pfad ?? '').replace(/\[(\d+)\]/g, '.$1').split('.'), buch = teile[0] === 'params' && teile[1] === 'chapters';
  const n = buch ? teile[2] : teile[0] === 'kapitel' ? teile[1] : undefined, k = e?.kapitel?.[n];
  if (!k) return pfad ?? '';
  const aus = [`Kapitel ${+n + 1} «${k.titel ?? 'ohne Titel'}»`]; if (buch) { const f = teile.indexOf('questions'); return f > 0 ? `${aus[0]}, Frage ${+teile[f + 1] + 1}` : aus[0]; }
  const b = k.bausteine?.[teile[3]]; if (teile[2] !== 'bausteine' || !b) return aus[0];
  aus.push(`Baustein ${+teile[3] + 1} (${b.art})`);
  if (teile.length > 4) aus.push(teile.slice(4).map(t => (/^\d+$/.test(t) ? `Nr. ${+t + 1}` : `«${t}»`)).join(' '));
  return aus.join(', ');
}

// Die Seite mit Player und Bibliotheken (37 MB) entsteht einmal pro Fassung der Pakete und liegt im Benutzerordner.
export async function playerSeite() {
  const v = p => { let o = dirname(fileURLToPath(import.meta.resolve(p))); while (!existsSync(join(o, 'package.json'))) o = dirname(o); return JSON.parse(readFileSync(join(o, 'package.json'), 'utf8')).version; };
  const lager = join(homedir(), '.cache', 'lms-kurslab'), ziel = join(lager, `player-${['h5p-embed', 'h5p-runtime/package.json', 'h5p-offline-player/plan', 'h5p-libraries/package.json'].map(p => v(`@missing-elements/${p}`)).join('-')}`);
  if (existsSync(ziel)) return ziel;
  mkdirSync(lager, { recursive: true }); const neu = mkdtempSync(join(lager, 'neu-'));
  await buildSite({ out: join(neu, 'seite') });
  try { renameSync(join(neu, 'seite'), ziel); } catch (x) { if (!existsSync(ziel)) throw x; } // ein zweiter Start war schneller
  rmSync(neu, { recursive: true, force: true });
  return ziel;
}
