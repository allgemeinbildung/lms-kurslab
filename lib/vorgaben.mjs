// Liest die didaktischen Vorgaben aus vorgaben/*.md (YAML-Kopf + Text).
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const HIER = dirname(fileURLToPath(import.meta.url));

export function vorgabenOrdner() {
  return join(HIER, '..', 'vorgaben');
}

function kopfTrennen(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return null;
  return parse(m[1]);
}

export function vorgabenLesen() {
  const ordner = vorgabenOrdner();
  const eintraege = [];
  for (const datei of readdirSync(ordner).filter(d => d.endsWith('.md')).sort()) {
    const text = readFileSync(join(ordner, datei), 'utf8');
    const kopf = kopfTrennen(text);
    if (!kopf || typeof kopf !== 'object') continue; // README hat keinen Kopf
    eintraege.push({ zweck: String(kopf.zweck ?? datei.replace(/\.md$/, '')), datei, kopf, text });
  }
  return eintraege;
}

export function vorgabe(zweck) {
  const alle = vorgabenLesen();
  const treffer = alle.find(v => v.zweck === zweck);
  if (!treffer) {
    throw new Error(`Unbekannter Zweck «${zweck}». Gültig: ${alle.map(v => v.zweck).join(', ')}`);
  }
  return treffer;
}
