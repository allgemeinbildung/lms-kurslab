// Erzeugt die Bilder einer Einheit im Browser (Chrome oder Edge), ohne Python und ohne weitere Bibliothek:
// Ausschnitt 600×600, Textkarte, Kopie bis 1200 Pixel, Seite aus einem PDF, SVG als PNG (H5P nimmt in Inhalten kein SVG an).
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { browserStarten } from './browser.mjs';
import { pdfSeite } from './pdf.mjs';

const TYP = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// Läuft in der Seite. Fotos stehen nach EXIF richtig, durchsichtige Stellen werden weiss.
async function zeichnen({ art, daten, mitte, satz, farbe, typ, breite: b0, hoehe: h0 }) {
  const flaeche = (b, h) => { const c = new OffscreenCanvas(b, h), z = c.getContext('2d'); z.fillStyle = '#fff'; z.fillRect(0, 0, b, h); return [c, z]; };
  let c, z;
  if (art === 'textkarte') {
    [c, z] = flaeche(600, 600); z.fillStyle = z.strokeStyle = farbe; z.textAlign = 'center';
    let zeilen, groesse = 66;
    const breite = t => z.measureText(t).width;
    do {
      groesse -= 2; z.font = `bold ${groesse}px Arial, "Liberation Sans", "DejaVu Sans", sans-serif`; zeilen = []; let zeile = '';
      for (const wort of satz.split(/\s+/).filter(Boolean)) { const neu = `${zeile} ${wort}`.trim(); if (zeile && breite(neu) > 520) { zeilen.push(zeile); zeile = wort; } else zeile = neu; }
      zeilen.push(zeile);
    } while (groesse > 24 && (zeilen.length * groesse * 1.25 > 500 || Math.max(...zeilen.map(breite)) > 520));
    const { fontBoundingBoxAscent: auf, fontBoundingBoxDescent: ab } = z.measureText('A'), schritt = auf + groesse * 0.25;
    zeilen.forEach((t, i) => z.fillText(t, 300, 300 + (i - (zeilen.length - 1) / 2) * schritt + (auf - ab) / 2));
    z.lineWidth = 10; z.strokeRect(5, 5, 590, 590);
  } else if (art === 'pdf') {
    c = new OffscreenCanvas(b0, h0); c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(atob(daten), x => x.charCodeAt(0)), b0, h0), 0, 0);
  } else {
    const bytes = Uint8Array.from(atob(daten), x => x.charCodeAt(0));
    let b; try { b = await createImageBitmap(new Blob([bytes])); } catch { return { fehler: 'nicht lesbar' }; }
    let [x, y, w, h] = [0, 0, b.width, b.height], bb, hh;
    if (art === 'ausschnitt') { const s = Math.min(w, h); x = Math.round((w - s) * mitte[0]); y = Math.round((h - s) * mitte[1]); w = h = s; bb = hh = 600; }
    else { const k = Math.min(1, 1200 / w, 1200 / h); bb = Math.max(1, Math.round(w * k)); hh = Math.max(1, Math.round(h * k)); }
    [c, z] = flaeche(bb, hh); z.drawImage(await createImageBitmap(b, x, y, w, h, { resizeWidth: bb, resizeHeight: hh, resizeQuality: 'high' }), 0, 0);
  }
  const aus = new Uint8Array(await (await c.convertToBlob({ type: typ, quality: 0.88 })).arrayBuffer());
  let t = ''; for (let i = 0; i < aus.length; i += 32768) t += String.fromCharCode(...aus.subarray(i, i + 32768));
  return { daten: btoa(t) };
}

// Als <img> geladen, darum ohne Skripte und ohne Netz.
async function svgZeichnen(p, { von, nach }, breite = 1600) {
  const adresse = `data:image/svg+xml;base64,${readFileSync(von).toString('base64')}`;
  await p.setContent(`<body style="margin:0;background:#fff"><img style="display:block;width:${breite}px" src="${adresse}">`);
  const ok = await p.locator('img').evaluate(i => i.decode().then(() => i.getBoundingClientRect().height > 1, () => false));
  if (!ok) throw new Error(`${basename(von)}: Das SVG lässt sich nicht zeichnen. Es braucht xmlns="http://www.w3.org/2000/svg" und eine viewBox.`);
  await p.locator('img').screenshot({ path: nach });
}

// auftraege: { art, nach (voller Pfad), von?, mitte?, satz?, farbe?, seite? }
export async function bilderZeichnen(auftraege) {
  for (const a of auftraege) if (!TYP[extname(a.nach).toLowerCase()]) throw new Error(`${basename(a.nach)}: Dieses Format geht nicht. Bitte als jpg oder png speichern.`);
  const b = await browserStarten();
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
    for (const a of auftraege) {
      if (a.art === 'svg') { await svgZeichnen(p, a); continue; }
      if (a.art === 'pdf') {
        const s = await pdfSeite(a.von, a.seite), r = await p.evaluate(zeichnen, { art: 'pdf', typ: TYP[extname(a.nach).toLowerCase()], breite: s.breite, hoehe: s.hoehe, daten: s.daten.toString('base64') });
        writeFileSync(a.nach, Buffer.from(r.daten, 'base64')); continue;
      }
      const { von, nach, ...rest } = a;
      const r = await p.evaluate(zeichnen, { ...rest, typ: TYP[extname(nach).toLowerCase()], ...(von ? { daten: readFileSync(von).toString('base64') } : {}) });
      if (r.fehler) throw new Error(`${basename(von)}: Das Bild lässt sich nicht lesen. Bitte als jpg oder png speichern (HEIC vom iPhone geht nicht).`);
      writeFileSync(nach, Buffer.from(r.daten, 'base64'));
    }
  } finally { await b.close(); }
}
