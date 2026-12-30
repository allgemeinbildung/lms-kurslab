// Liest PDF-Dateien mit PDFium (WebAssembly, läuft ohne weiteres Programm): Zahl der Seiten, Text und Seitenbild.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';

export const HOECHSTENS = 10; // Seiten pro Baustein: Jede ist ein Bild von einigen hundert Kilobyte
const gelesen = new Map(); // Pfad → { marke, seiten, texte }
const marke = d => { const s = statSync(d); return `${s.mtimeMs}|${s.size}`; };
let bibliothek;

async function oeffnen(datei, tun) {
  if (!existsSync(datei)) throw new Error(`Die Datei fehlt: ${datei}`);
  bibliothek ??= import('@hyzyla/pdfium').then(m => m.PDFiumLibrary.init());
  let d; try { d = await (await bibliothek).loadDocument(readFileSync(datei)); } catch (x) {
    throw new Error(`${basename(datei)}: ${/password/i.test(x.message) ? 'Das PDF ist mit einem Passwort geschützt.' : 'Das ist kein lesbares PDF.'}`);
  }
  try { return await tun(d); } finally { d.destroy(); }
}

export async function pdfLesen(datei) {
  if (existsSync(datei) && gelesen.get(datei)?.marke === marke(datei)) return gelesen.get(datei);
  const r = await oeffnen(datei, d => { const texte = []; for (const s of d.pages()) { texte.push(s.getText().replace(/\r\n?/g, '\n').replace(/\0/g, '').trim()); s.close(); } return { marke: marke(datei), seiten: texte.length, texte }; });
  gelesen.set(datei, r); return r;
}
// Was schon gelesen wurde, ohne zu warten; sonst null.
export const pdfBekannt = datei => (gelesen.get(datei)?.marke === marke(datei) ? gelesen.get(datei) : null);

// Eine Seite als Pixel (RGBA); nr ab 1, die lange Seite höchstens 2000 Pixel
export const pdfSeite = (datei, nr) => oeffnen(datei, async d => {
  const s = d.getPage(nr - 1); try {
    const { originalWidth: b, originalHeight: h } = s.getOriginalSize(), r = await s.render({ scale: 2000 / Math.max(b, h), render: 'bitmap', colorSpace: 'RGBA', renderFormFields: true });
    return { breite: r.width, hoehe: r.height, daten: Buffer.from(r.data) };
  } finally { s.close(); }
});

// Neues PDF nur mit den gewählten Seiten: So gelangt zum Beispiel die Lösungsseite nicht zu den Lernenden.
export const pdfAuszug = (datei, nummern) => oeffnen(datei, d => {
  const m = d.module, neu = m._FPDF_CreateNewDocument(), z = m._malloc(4 * nummern.length), w = m._malloc(8), teile = [];
  const f = m.addFunction((_, p, n) => { teile.push(Buffer.from(m.HEAPU8.slice(p, p + n))); return 1; }, 'iiii');
  try {
    nummern.forEach((n, i) => m.setValue(z + 4 * i, n - 1, 'i32')); m.setValue(w, 1, 'i32'); m.setValue(w + 4, f, 'i32');
    if (!m._FPDF_ImportPagesByIndex(neu, d.documentIdx, z, nummern.length, 0) || !m._FPDF_SaveAsCopy(neu, w, 0)) throw new Error(`${basename(datei)}: Die gewählten Seiten lassen sich nicht herauslösen.`);
    return Buffer.concat(teile);
  } finally { m._FPDF_CloseDocument(neu); m.removeFunction?.(f); m._free(z); m._free(w); }
});

// «2-4», «1, 3», 2 oder [1, 3] → [2, 3, 4]; null heisst alle Seiten. Wirft bei unklaren Angaben.
export function seitenwahl(w) {
  if (w === undefined || w === null || w === 'alle') return null;
  const aus = [];
  for (const t of (Array.isArray(w) ? w : String(w).split(',')).map(x => String(x).trim())) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(t), a = Number(m?.[1]), b = Number(m?.[2] ?? m?.[1]);
    if (!m || a < 1 || b < a || b - a > 500) throw new Error(`Die Seitenangabe «${t}» ist unklar. Beispiele: 2 · "2-4" · "1, 3"`);
    for (let i = a; i <= b; i++) if (!aus.includes(i)) aus.push(i);
  }
  return aus;
}

const sicher = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Text einer Seite als Absätze: Zeilen eines Absatzes zusammenziehen, Trennstriche am Zeilenende auflösen.
export function pdfAbsaetze(text) {
  const aus = [''], laengen = text.split('\n').map(x => x.trim().length).sort((a, b) => a - b), voll = laengen[Math.floor(laengen.length * 0.9)] ?? 0; let vorher = '';
  for (const z of text.split('\n').map(x => x.trim())) {
    if (!z) { if (aus.at(-1)) aus.push(''); continue; }
    // Neuer Absatz: nach einer kurzen Zeile (Titel, letzte Zeile eines Absatzes) oder vor einem Zwischentitel nach einem Satzende
    const kurz = vorher.length < voll * 0.6 && !/[-\u00ad\ufffe,]$/.test(vorher), titel = /[.:!?]$/.test(vorher) && z.length < voll * 0.6 && /^\p{Lu}.*[^.,;:!?]$/u.test(z);
    if (aus.at(-1) && (titel || (kurz && !/^\p{Ll}/u.test(z)))) aus.push('');
    aus[aus.length - 1] = /\p{Ll}[-\u00ad\ufffe]$/u.test(aus.at(-1)) && /^\p{Ll}/u.test(z) ? aus.at(-1).slice(0, -1) + z : `${aus.at(-1)} ${z}`.trim(); vorher = z;
  }
  return aus.filter(Boolean).map(a => `<p>${sicher(a)}</p>`).join('');
}
