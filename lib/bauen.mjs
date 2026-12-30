// Quelle → Prüfung → .h5p → h5p-verify → SCORM → Standalone, in einem Aufruf.
import { existsSync, readFileSync, mkdirSync, copyFileSync, writeFileSync, readdirSync, rmdirSync } from 'node:fs';
import { basename, dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPackage } from '@missing-elements/h5p-author';
import { verifyPackage, summarize } from '@missing-elements/h5p-verify';
import { buildSite } from '@missing-elements/h5p-embed';
import { pruefen } from './pruefen.mjs';
import { scormSchreiben } from './scorm.mjs';
import { vorgabe } from './vorgaben.mjs';
import { oberflaecheDeutsch } from './oberflaeche.mjs';
import { verlinken as medienVerlinken } from './verlinken.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');

export function slugVon(text) {
  return String(text ?? '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/\u00DF/g, 'ss')
    .replace(/é|è|ê/g, 'e').replace(/à|â/g, 'a')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'aktivitaet';
}

function freierOrdner(wunsch) {
  let kandidat = resolve(wunsch);
  for (let n = 2; existsSync(kandidat); n++) kandidat = `${resolve(wunsch)}-${n}`;
  return kandidat;
}

export async function bauen(quelle, optionen = {}) {
  const {
    ziel, titel, bestehen, scorm = true, standalone = true, zwischenstand = true, trotzFehlern = false, verlinken = false, dateien = [],
  } = optionen;

  let objekt, quellPfad = null, basis = process.cwd();
  if (typeof quelle === 'string') {
    quellPfad = resolve(quelle);
    objekt = JSON.parse(readFileSync(quellPfad, 'utf8'));
    basis = dirname(quellPfad);
  } else {
    objekt = quelle;
  }

  const { fehler, warnungen } = pruefen(objekt, { scorm });
  if (fehler.length && !trotzFehlern) {
    return { status: 'abgelehnt', fehler, warnungen };
  }

  const slug = quellPfad
    ? slugVon(basename(quellPfad, extname(quellPfad)).replace(/\.(source|quelle)$/, ''))
    : slugVon(objekt.title);
  const zielOrdner = freierOrdner(ziel ?? join(WURZEL, 'ausgabe', slug));
  mkdirSync(zielOrdner, { recursive: true });

  const h5p = join(zielOrdner, `${slug}.h5p`);
  try {
    await buildPackage(oberflaecheDeutsch(objekt), h5p, { base: basis, within: [basis, zielOrdner] });
    if (verlinken) await medienVerlinken(h5p, objekt);
  } catch (e) {
    // h5p-author lehnt die Quelle ab (z. B. Mediendatei fehlt): kein Absturz, sondern ein Befund.
    // Den eben angelegten Ordner nur entfernen, wenn er leer ist.
    if (!readdirSync(zielOrdner).length) rmdirSync(zielOrdner);
    return {
      status: 'quelle-ungueltig', fehler: [...fehler, { regel: 'h5p-author', pfad: '', text: e.message }], warnungen,
    };
  }
  // Quelle neben das Paket, wie h5p-author es tut
  const quelleDaneben = join(zielOrdner, `${slug}.source.json`);
  if (!existsSync(quelleDaneben)) writeFileSync(quelleDaneben, JSON.stringify(objekt, null, 2) + '\n', { flag: 'wx' });

  const verifyOrdner = join(zielOrdner, `${slug}.verify`);
  const bericht = await verifyPackage({ file: h5p, out: verifyOrdner });
  const verify = { status: bericht.verdict, zusammenfassung: summarize(bericht) };
  if (bericht.verdict !== 'pass') {
    return { status: 'verify-fehlgeschlagen', ziel: zielOrdner, h5p, verify, fehler, warnungen };
  }

  const bestehenWert = bestehen ?? vorgabe('allgemein').kopf.bestehen_prozent;
  let scormPfad = null, maximum = null, scormHinweis = null;
  if (scorm) {
    scormPfad = join(zielOrdner, `${slug}.scorm.zip`);
    const r = await scormSchreiben({ h5p, ziel: scormPfad, titel: titel ?? objekt.title, bestehen: bestehenWert, zwischenstand, dateien });
    maximum = r.maximum;
    scormHinweis = r.hinweis;
  }

  let standalonePfad = null;
  if (standalone) {
    standalonePfad = join(zielOrdner, 'standalone');
    await buildSite({ out: standalonePfad });
    copyFileSync(h5p, join(standalonePfad, `${slug}.h5p`));
  }

  return { status: 'ok', ziel: zielOrdner, h5p, scorm: scormPfad, standalone: standalonePfad, verify, maximum, scormHinweis, fehler, warnungen };
}
