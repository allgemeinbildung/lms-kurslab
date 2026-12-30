// Bilder auf Wikimedia Commons suchen und laden, mit Lizenznachweis. Gezeigt und geladen wird nur, was in einer Einheit erlaubt ist.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { lizenzErlaubt } from './einheit.mjs';

const ENDUNG = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const warten = ms => new Promise(ok => setTimeout(ok, ms));

// Mit Wartezeit, wenn Commons drosselt (429) oder überlastet ist (5xx); insgesamt höchstens rund 20 Sekunden.
async function holen(adresse, abruf) {
  for (let v = 0; ; v++) {
    let r; try { r = await abruf(adresse, { headers: { 'user-agent': 'commons-suche/1.0' }, signal: AbortSignal.timeout(20000) }); } catch (x) { throw new Error(`Wikimedia Commons ist nicht erreichbar (${x.message}).`); }
    if (r.ok) return r;
    if (![429, 500, 502, 503, 504].includes(r.status) || v === 3) throw new Error(`Wikimedia Commons antwortet mit ${r.status}. ${r.status === 429 ? 'Bitte in einer Minute nochmals versuchen.' : ''}`.trim());
    await warten(Math.min(8000, Number(r.headers.get('retry-after')) * 1000 || 1500 * 2 ** v));
  }
}
async function anfrage(felder, abruf, versuch = 0) {
  const d = await (await holen(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: '1280', ...felder })}`, abruf)).json();
  // Die Suche von Commons ist oft kurz überlastet und sagt es mit Status 200.
  if (/busy|lag|ratelimit/i.test(`${d.error?.code} ${d.error?.info}`) && versuch < 3) { await warten(2000 * 2 ** versuch); return anfrage(felder, abruf, versuch + 1); }
  if (d.error) throw new Error(`Wikimedia Commons meldet: ${d.error.info ?? 'Fehler'}`);
  return Object.values(d.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).filter(s => s.imageinfo?.[0]);
}
const ZEICHEN = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#039': "'" };
function nachweis(s) {
  const i = s.imageinfo[0], g = k => String(i.extmetadata?.[k]?.value ?? '').replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|nbsp|#039);/g, (_, z) => ZEICHEN[z]).replace(/\s+/g, ' ').trim();
  return { titel: s.title, lizenz: g('LicenseShortName'), urheber: g('Artist') || 'unbekannt', datum: g('DateTimeOriginal').slice(0, 30), quelle: i.descriptionurl, bild: i.thumburl ?? i.url, masse: `${i.width}x${i.height}` };
}

export async function bilderSuchen(suche, anzahl = 8, { abruf = fetch } = {}) {
  const n = Math.min(20, Math.max(1, Math.trunc(anzahl) || 8));
  // Mehr holen als gewünscht, weil unerlaubte Lizenzen wegfallen.
  return (await anfrage({ generator: 'search', gsrsearch: `${suche} filetype:bitmap`, gsrnamespace: '6', gsrlimit: String(Math.min(50, n * 2)) }, abruf)).map(nachweis).filter(x => lizenzErlaubt(x.lizenz)).slice(0, n);
}
export const trefferText = liste => (liste.length ? liste.map(x => `- ${x.titel} | ${x.lizenz} | ${x.urheber.slice(0, 60)} | ${x.datum} | ${x.masse}\n  ${x.quelle}`).join('\n') : 'Nichts mit freier Lizenz gefunden. Andere Suchwörter versuchen, oft hilft Englisch.');

// ziel ohne Endung; die Endung richtet sich nach dem Bild. Nichts wird überschrieben.
export async function bildLaden(titel, ziel, { abruf = fetch } = {}) {
  const [s] = await anfrage({ titles: /^(File|Datei):/i.test(titel) ? titel : `File:${titel}` }, abruf);
  if (!s) throw new Error(`«${titel}» gibt es auf Wikimedia Commons nicht.`);
  const n = nachweis(s); if (!lizenzErlaubt(n.lizenz)) throw new Error(`«${titel}»: Lizenz «${n.lizenz || 'unbekannt'}» ist nicht zugelassen (CC BY, CC BY-SA, CC0, Public domain).`);
  const r = await holen(n.bild, abruf), endung = ENDUNG[r.headers.get('content-type')?.split(';')[0]]; if (!endung) throw new Error(`«${titel}» ist kein Foto (jpg, png).`);
  const datei = ziel.replace(/\.(jpe?g|png|webp)$/i, '') + endung; if (existsSync(datei) || existsSync(`${datei}.json`)) throw new Error(`${datei} besteht schon, nichts geladen.`);
  const daten = Buffer.from(await r.arrayBuffer()); mkdirSync(dirname(datei), { recursive: true });
  writeFileSync(datei, daten, { flag: 'wx' }); writeFileSync(`${datei}.json`, JSON.stringify(n, null, 2), { flag: 'wx' });
  return { datei, nachweis: n };
}
