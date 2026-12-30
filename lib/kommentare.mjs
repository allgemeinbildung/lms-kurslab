// Kommentare der Lehrperson zu einer Einheit oder einem Kurs. Sie liegen als <name>.kommentare.json neben der YAML-Datei, nie im Paket.
import { readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { uebersetzen } from './einheit.mjs';
import { stelle } from './vorschau.mjs';

export const kommentarDatei = einheit => `${einheit.replace(/\.ya?ml$/i, '')}.kommentare.json`;
const ohneTags = t => String(t).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const kurz = (t, n) => String(t ?? '').slice(0, n);

// Wie viele Blöcke jeder Baustein im Player ergibt (Video und Hörbeitrag bringen zum Beispiel einen Ausweich-Link mit).
export function bloeckeZaehlen(e, datei) {
  return e.kapitel.map(k => k.bausteine.map(b => {
    try { return uebersetzen({ ...e, kapitel: [{ titel: k.titel, bausteine: [b] }] }, { basis: dirname(datei), ziel: 'scorm' }).quelle.params.chapters[0].params.content.length; } catch { return 1; }
  }));
}
// Aus Kapitel und Block im Player wird die Stelle in der YAML-Datei. «e» und «bloecke» gehören zur gezeigten Fassung.
export function stelleFinden(e, bloecke, { kapitel, block, baustein, zitat } = {}) {
  const k = Number.isInteger(kapitel) ? e?.kapitel?.[kapitel] : null; if (!k) return { text: kapitel == null ? 'Ganze Einheit' : 'Zusammenfassung am Schluss' };
  let i = Number.isInteger(baustein) && k.bausteine[baustein] ? baustein : -1;
  if (i < 0 && Number.isInteger(block) && block >= 0) { let n = 0; i = (bloecke[kapitel] ?? []).findIndex(x => block < (n += x)); }
  if (i < 0) return { kapitel, text: stelle(e, `kapitel.${kapitel}`) };
  const pfad = `kapitel.${kapitel}.bausteine.${i}`, z = ohneTags(zitat ?? '');
  const suche = (w, p) => {
    if (typeof w === 'string') return z && ohneTags(w).includes(z) ? p : null;
    if (w && typeof w === 'object') for (const [a, x] of Object.entries(w)) { const r = suche(x, `${p}.${a}`); if (r) return r; }
    return null;
  };
  const feld = suche(k.bausteine[i], pfad); return { kapitel, baustein: i, ...(feld ? { feld } : {}), text: stelle(e, feld ?? pfad) };
}

export function kommentareOeffnen(einheit) {
  const datei = kommentarDatei(einheit); let liste = [], gelesen = 0;
  // Dieselbe Einheit kann in zwei Programmen offen sein: vor jedem Zugriff nachsehen, ob die Datei neuer ist.
  function lesen() {
    const zeit = statSync(datei, { throwIfNoEntry: false })?.mtimeMs ?? 0; if (zeit === gelesen) return; gelesen = zeit; if (!zeit) { liste = []; return; }
    try { liste = JSON.parse(readFileSync(datei, 'utf8')); if (!Array.isArray(liste)) throw new Error('keine Liste'); } catch (x) { throw new Error(`${datei} ist nicht lesbar (${x.message}). Umbenennen oder löschen, dann die Werkstatt neu öffnen.`); }
  }
  lesen();
  const tun = f => { lesen(); const r = f(); writeFileSync(`${datei}.neu`, `${JSON.stringify(liste, null, 2)}\n`); renameSync(`${datei}.neu`, datei); gelesen = statSync(datei).mtimeMs; return r; };
  const finden = id => { const k = liste.find(x => x.id === id); if (!k) throw new Error(`Den Kommentar «${id}» gibt es nicht.`); return k; };
  const inhalt = t => { const s = kurz(t, 4000).trim(); if (!s) throw new Error('Der Kommentar ist leer.'); return s; };
  // Stand: gesammelt → gesendet → abgeholt → erledigt oder rueckfrage → passt
  return {
    liste: () => { lesen(); return liste; },
    zahl: status => liste.filter(k => k.status === status).length,
    neu: ({ text, senden, zitat, ort }) => tun(() => { liste.push({ id: `K${1 + Math.max(0, ...liste.map(x => Number(x.id.slice(1))))}`, status: senden ? 'gesendet' : 'gesammelt', ort, zitat: kurz(zitat, 800), verlauf: [{ von: 'lehrperson', text: inhalt(text) }] }); }),
    senden: id => tun(() => { for (const k of id ? [finden(id)] : liste) if (k.status === 'gesammelt') k.status = 'gesendet'; }),
    antworten: (id, text) => tun(() => { const k = finden(id); k.verlauf.push({ von: 'lehrperson', text: inhalt(text) }); k.status = 'gesendet'; }),
    passt: id => tun(() => { const k = finden(id); if (k.status !== 'erledigt') throw new Error('Dieser Kommentar ist noch nicht erledigt.'); k.status = 'passt'; }),
    loeschen: id => tun(() => { if (finden(id).status !== 'gesammelt') throw new Error('Dieser Kommentar ist schon gesendet.'); liste = liste.filter(k => k.id !== id); }),
    // Auch schon abgeholte, aber unbeantwortete kommen nochmals: Der Chat kann unterbrochen worden sein.
    abholen: () => { lesen(); const l = liste.filter(k => k.status === 'gesendet' || k.status === 'abgeholt'); if (l.length) tun(() => { for (const k of l) k.status = 'abgeholt'; }); return l; },
    beantworten: (id, status, text) => tun(() => { const k = finden(id); if (k.status === 'gesammelt') throw new Error(`«${id}» ist noch nicht gesendet.`); k.verlauf.push({ von: 'chat', text: inhalt(text) }); k.status = status; }),
  };
}
