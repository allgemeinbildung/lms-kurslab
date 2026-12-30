// h5p-author lädt Audio und Video mit Webadresse herunter und legt sie ins Paket. Für fremde Beiträge (z. B. SRF)
// ist das eine Weitergabe der Datei. Mit «verlinken» bleibt die Datei beim Anbieter: das Paket enthält nur die Adresse.
// Bilder bleiben im Paket. Fällt die Adresse aus, bleibt der Player stumm.
import { readFileSync, writeFileSync } from 'node:fs';
import { ZipReader, ZipWriter, Uint8ArrayReader, Uint8ArrayWriter, TextReader, TextWriter } from '@zip.js/zip.js';

const WEB = /^https?:\/\//i;

// Quelle und content.json haben denselben Aufbau; ersetzt Paketpfade durch die Adresse aus der Quelle.
function ersetzen(quelle, inhalt, pfade) {
  if (!quelle || !inhalt || typeof quelle !== 'object' || typeof inhalt !== 'object') return;
  for (const [k, q] of Object.entries(quelle)) {
    const c = inhalt[k];
    if (typeof q?.path === 'string' && WEB.test(q.path) && /^(audios|videos)\//.test(c?.path ?? '')) {
      pfade.add(c.path); c.path = q.path;
    } else ersetzen(q, c, pfade);
  }
}

export async function verlinken(h5p, quelle) {
  const leser = new ZipReader(new Uint8ArrayReader(readFileSync(h5p)));
  const eintraege = await leser.getEntries();
  const inhalt = JSON.parse(await eintraege.find(e => e.filename === 'content/content.json').getData(new TextWriter()));
  const pfade = new Set();
  ersetzen(quelle.params, inhalt, pfade);
  if (!pfade.size) { await leser.close(); return 0; }
  const text = JSON.stringify(inhalt);
  const schreiber = new ZipWriter(new Uint8ArrayWriter());
  for (const e of eintraege) {
    if (e.directory) continue;
    const name = e.filename.replace(/^content\//, '');
    if (pfade.has(name) && !text.includes(JSON.stringify(name))) continue;
    if (name === 'content.json') await schreiber.add(e.filename, new TextReader(text));
    else await schreiber.add(e.filename, new Uint8ArrayReader(await e.getData(new Uint8ArrayWriter())));
  }
  const daten = await schreiber.close();
  await leser.close();
  writeFileSync(h5p, daten);
  return pfade.size;
}
