// Der ganze Weg einer Einheit: YAML → prüfen → .h5p und SCORM bauen → beide durchspielen → Selbsthosting prüfen → Bericht.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { bauen } from './bauen.mjs';
import { einheitSchreiben } from './einheit.mjs';
import { spielen } from './spielen.mjs';
import { hostingPruefen } from './hosting.mjs';

const wert = l => `${l.punkte === undefined ? 'keine Punkte' : `${l.punkte} von 100`}, Status ${l.status}`;
const zeichen = ok => (ok === false ? 'FEHLER ' : ok === null ? 'Hinweis' : 'ok     ');

export async function einheitBauen(datei, { ziele = ['h5p', 'scorm'], spiel = true, melde = console.log } = {}) {
  const basis = dirname(resolve(datei)); let n = 1; while (existsSync(join(basis, 'ausgabe', `v${n}`))) n++;
  const aus = join(basis, 'ausgabe', `v${n}`), zeilen = []; let ok = true;
  const sag = (stand, text) => { if (stand === false) ok = false; const z = `${zeichen(stand)} ${text}`; zeilen.push(z); melde(z); };
  const kopf = t => { zeilen.push('', `## ${t}`, ''); melde(`\n${t}`); };
  const liste = r => { for (const x of r.fehler) sag(false, `[${x.regel}] ${x.pfad}: ${x.text}`); for (const x of r.warnungen) sag(null, `[${x.regel}] ${x.pfad}: ${x.text}`); };
  const pakete = {};
  for (const ziel of ziele) {
    kopf(ziel === 'scorm' ? 'SCORM 1.2 (OLAT)' : 'H5P (Lumi, Moodle, eigener Server)');
    const u = await einheitSchreiben(datei, { ziel }); liste(u); if (!u.quelle) return { ok: false, ziel: null };
    for (const h of u.hinweise) sag(null, h);
    mkdirSync(aus, { recursive: true });
    const r = await bauen(u.json, { ziel: join(aus, ziel), scorm: ziel === 'scorm', standalone: ziel === 'h5p', verlinken: u.profil.verlinken, bestehen: u.profil.bestehen, dateien: u.dateien });
    liste(r); sag(r.status === 'ok', `Bau: ${r.status}${r.verify ? `, h5p-verify: ${r.verify.status}` : ''}`); if (r.status !== 'ok') continue;
    pakete[ziel] = ziel === 'scorm' ? r.scorm : r.h5p; if (r.scormHinweis) sag(null, r.scormHinweis);
    if (!spiel) continue;
    const bilder = join(aus, `bilder-${ziel}`), h5p = `${u.slug}.h5p`;
    const s = await spielen({ ...(ziel === 'scorm' ? { scorm: r.scorm } : { standalone: { ordner: r.standalone, h5p } }), quelle: u.quelle, bilder });
    for (const x of s.befunde) sag(x.ok, x.text);
    if (s.lms) {
      sag(r.scormHinweis || !r.maximum ? null : s.lms.punkte === '100' && s.lms.status === 'passed', `An das LMS gemeldet: ${wert(s.lms)}`);
      if (s.lms.bericht) sag(s.lms.bericht.punkte === s.lms.punkte && s.lms.bericht.status !== 'failed', `Nach «Report absenden»: ${wert(s.lms.bericht)}`);
      else sag(null, '«Report absenden» nicht gefunden, nicht geprüft');
      if (s.lms.neustart) {
        sag(s.lms.felder > 0 && s.lms.texte === s.lms.felder ? true : null, `Nach einem Neustart sind ${s.lms.texte} von ${s.lms.felder} geschriebenen Texten noch da`);
        sag(s.lms.neustart.punkte === (s.lms.bericht ?? s.lms).punkte, `Nach einem Neustart: ${wert(s.lms.neustart)}`);
      }
      const zuviel = s.lms.neustart?.abgelehnt || s.lms.abgelehnt;
      sag(zuviel ? null : true, zuviel ? `Lernstand braucht ${zuviel} Zeichen, SCORM 1.2 garantiert 4096: Die Punkte bleiben, die letzten Antworten können bei einem Neustart fehlen. Einheit kürzen oder teilen.` : `Lernstand: ${s.lms.zeichen} von 4096 Zeichen`);
    }
    if (s.fremd.length) sag(null, `Beim Benutzen angefragte fremde Server: ${s.fremd.join(', ')}`);
    if (ziel === 'h5p') { kopf('Eigener Server'); const h = await hostingPruefen({ ordner: r.standalone, h5p, bild: join(bilder, 'eingebettet.png') }); for (const x of h.befunde) sag(x.ok, x.text); }
  }
  writeFileSync(join(aus, 'BERICHT.md'), `# Bericht ${n > 1 ? `(Fassung ${n})` : '(Fassung 1)'}\n\nEinheit: ${resolve(datei)}\n\nErgebnis: **${ok ? 'in Ordnung' : 'mit Fehlern'}**\n${zeilen.join('\n').replace(/^(?=ok|FEHLER|Hinweis)/gm, '- ')}\n`);
  melde(`\n${ok ? 'In Ordnung' : 'Mit Fehlern'}. Bericht: ${join(aus, 'BERICHT.md')}`);
  return { ok, ziel: aus, pakete };
}
