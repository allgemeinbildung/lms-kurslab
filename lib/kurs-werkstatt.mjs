// Werkstatt für einen SCORM-Kurs: Die Vorschau folgt jeder Datei des Kurses, die Lehrperson markiert, kommentiert, ändert Texte
// selbst und speichert das Paket. Wahrheit sind immer die Dateien im Ordner.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import { inhaltLesen, kursBefunde, kursDateien, kursEinfrieren, kursInhalt, kursLesen, kursZutaten, lektionFertig } from './kurs.mjs';
import { blockAendern, blockLesen, bloecke, nummerieren, stelleText } from './kurs-bearbeiten.mjs';
import { formate, layouts, sammlungMarke } from './bibliothek.mjs';
import { kursBauen, probeServer } from './kurs-probe.mjs';
import { rueckmeldungOeffnen } from './rueckmeldung.mjs';

const kurzsumme = t => createHash('sha256').update(t).digest('hex').slice(0, 16);

export async function kursWerkstattStarten(pfad, { takt = 400, wecken, bau = kursBauen } = {}) {
  const datei = resolve(pfad), ordner = dirname(datei), wartend = new Set(), gezeigt = new Map(); // Fassung einer Lektion → ihr HTML, wie es im Browser steht
  if (!existsSync(datei)) throw new Error(`Die Datei ${datei} gibt es nicht.`);
  const z = { titel: '', fassung: 0, fehler: [], gliederung: [], auftrag: null }; let gesehen = '', srv = null;
  const marke = () => { try { return [datei, ...kursDateien(ordner).map(d => d.pfad)].map(p => { const s = statSync(p); return `${p}|${s.mtimeMs}|${s.size}`; }).join('\n') + sammlungMarke(); } catch { return ''; } };
  const lektion = (k, i) => { const l = k?.lektionen[i]; if (!l) throw new Error('Diese Lektion gibt es nicht mehr.'); return { l, p: join(ordner, l.datei), html: readFileSync(join(ordner, l.datei), 'utf8') }; };
  const melden = () => { Object.assign(z, rueck.zustand()); srv?.melden(z); for (const f of [...wartend]) f(); };
  function erneuern() {
    gesehen = marke(); const { k, fehler } = kursBefunde(datei); z.fassung++; z.fehler = fehler; if (z.auftrag) z.auftrag.veraltet = z.auftrag.marke !== gesehen;
    if (k) { z.titel = k.titel; z.gliederung = k.lektionen.map((l, i) => ({ titel: l.titel, bausteine: bloecke(lektion(k, i).html).map(b => ({ art: b.art, titel: b.titel ? `${b.art}: ${b.titel}` : b.art })) })); }
    melden();
  }
  const rueck = rueckmeldungOeffnen(datei, { wecken, melden, geschrieben: erneuern, was: { art: 'Kurs', der: 'Der Kurs', des: 'des Kurses' } });

  // «paket» ist die Fassung, die im Browser stand, als die Lehrperson geklickt hat.
  function ortVon({ kapitel, baustein, paket } = {}) {
    const { k } = kursLesen(datei), l = Number.isInteger(kapitel) ? k?.lektionen[kapitel] : null; if (!l) return { text: 'Ganzer Kurs' };
    return { kapitel, lektion: l.datei, text: stelleText(l.datei, bloecke(gezeigt.get(paket) ?? lektion(k, kapitel).html)[baustein]) };
  }
  // Nur neue Fehler halten das Speichern auf, nicht solche, die schon vorher da waren.
  function schreiben(p, vor, nach, aenderungen, ort) {
    if (!aenderungen.length || vor === nach) return { geaendert: 0 };
    const alt = new Set(kursBefunde(datei).fehler); writeFileSync(p, nach); const neu = kursBefunde(datei).fehler.filter(f => !alt.has(f)); if (neu.length) { writeFileSync(p, vor); throw new Error(neu.join(' ')); }
    rueck.geaendert({ pfad: p, vor, nach, aenderungen, ort }); return { geaendert: aenderungen.length };
  }
  const titelFelder = k => [{ name: 'Titel des Kurses', wert: k.titel }, ...k.lektionen.map((l, i) => ({ name: `Titel von Lektion ${i + 1}`, wert: l.titel }))];
  const attribute = () => Object.assign({}, ...formate().map(x => x.inhalt?.felder ?? {})); // Felder, die ein Format mitbringt
  const BEFEHLE = {
    ...rueck.BEFEHLE,
    layout({ name = '' }) {
      const vor = readFileSync(datei, 'utf8'), doc = parseDocument(vor), alt = doc.get('layout') ?? ''; if (name === alt) return {};
      if (name && !layouts().some(x => x.name === name && !x.fehler.length)) throw new Error('Dieses Layout gibt es nicht.');
      if (name) doc.set('layout', name); else doc.delete('layout'); return schreiben(datei, vor, doc.toString({ lineWidth: 0 }), [{ feld: 'Layout', alt: alt || 'Grundstil', neu: name || 'Grundstil' }], { text: 'Layout des Kurses' });
    },
    speichern() { speichern(); },
    kommentar({ text, senden, stelle: s }) { rueck.kommentieren({ text, senden: !!senden, zitat: s?.zitat, ort: ortVon(s) }); },
    oeffnen(s) {
      const { k } = kursLesen(datei); if (!k) throw new Error('kurs.yaml ist nicht lesbar.');
      if (s.kapitel == null) return { felder: titelFelder(k), summe: kurzsumme(JSON.stringify(titelFelder(k))), name: 'Titel des Kurses und der Lektionen' };
      const { l, html } = lektion(k, s.kapitel), r = blockLesen(html, s.baustein, attribute()), alt = gezeigt.get(s.paket);
      if (alt !== undefined && alt !== html) { const b = bloecke(alt)[s.baustein]; if (!b || alt.slice(b.von, b.bis) !== html.slice(r.block.von, r.block.bis)) throw new Error('Die Vorschau erneuert sich gerade. Bitte wählen Sie die Stelle nochmals.'); }
      return { kapitel: s.kapitel, baustein: s.baustein, felder: r.felder, summe: r.summe, name: `${l.titel}: ${r.block.art}` };
    },
    bearbeiten(a) {
      const { k } = kursLesen(datei); if (!k) throw new Error('kurs.yaml ist nicht lesbar.');
      if (a.kapitel != null) { const { p, html } = lektion(k, a.kapitel), r = blockAendern(html, a.baustein, a.wert, a.summe, attribute()); return schreiben(p, html, r.text, r.aenderungen, ortVon(a)); }
      const f = titelFelder(k), vor = readFileSync(datei, 'utf8'), doc = parseDocument(vor), aenderungen = [];
      if (kurzsumme(JSON.stringify(f)) !== a.summe || a.wert?.length !== f.length) throw new Error('Die Titel wurden inzwischen geändert. Öffnen Sie sie neu; Ihr Text steht noch im Formular.');
      f.forEach((x, i) => { const neu = String(a.wert[i]).replace(/\s+/g, ' ').trim(); if (neu === x.wert) return; if (!neu) throw new Error(`Das Feld «${x.name}» ist leer.`); doc.setIn(i ? ['lektionen', i - 1, 'titel'] : ['titel'], neu); aenderungen.push({ feld: x.name, alt: x.wert, neu }); });
      return schreiben(datei, vor, doc.toString({ lineWidth: 0 }), aenderungen, { text: 'Titel des Kurses und der Lektionen' });
    },
  };

  function speichern() {
    if (z.auftrag?.laeuft) return z.auftrag;
    try { kursEinfrieren(datei); } catch { /* der Bau meldet es */ }
    const a = z.auftrag = { laeuft: true, ok: null, zeilen: [], paket: null, ordner: null, olat: null, groesse: 0, veraltet: false, marke: marke() };
    bau(datei, { melde: t => { a.zeilen.push(t); melden(); } }).then(r => { Object.assign(a, { ok: r.ok, paket: r.paket, ordner: r.ziel, olat: r.olat ?? null, groesse: r.groesse ?? 0 }); }, x => { a.ok = false; a.zeilen.push(`FEHLER  ${x.message}`); })
      .finally(() => { a.laeuft = false; a.veraltet = a.marke !== marke(); melden(); });
    melden(); return a;
  }
  const warten = (bedingung, ms) => new Promise(ok => { const pruefe = () => { if (bedingung()) fertig(); }, fertig = () => { clearTimeout(uhr); wartend.delete(pruefe); ok(); }, uhr = setTimeout(fertig, ms); wartend.add(pruefe); pruefe(); });

  srv = await probeServer({
    kurs() { const { k } = kursLesen(datei); return { titel: k?.titel, werkstatt: true, layout: k?.layout ?? '', layouts: layouts().filter(x => !x.fehler.length).map(x => ({ name: x.name, titel: x.inhalt.name })), lektionen: k?.lektionen ?? [] }; },
    datei(n) {
      const { k } = kursLesen(datei), l = k?.lektionen.find(l => l.datei === n), zu = kursZutaten(ordner, k), d = kursInhalt(ordner, k, zu).get(n); if (!d) return null; if (!l) return inhaltLesen(d);
      const html = readFileSync(d.pfad, 'utf8'), fassung = kurzsumme(html); gezeigt.delete(fassung); gezeigt.set(fassung, html); if (gezeigt.size > 60) gezeigt.delete(gezeigt.keys().next().value);
      return lektionFertig(nummerieren(html), k, l, 100, zu).replace(/<head\b[^>]*>/i, m => `${m}\n<meta name="kurslab-fassung" content="${fassung}">`);
    },
    stand: () => z,
    annehmen(q, r, u) {
      if (u === '/paket' && z.auftrag?.paket && existsSync(z.auftrag.paket)) { r.setHeader('content-type', 'application/zip'); r.setHeader('content-disposition', `attachment; filename="${basename(z.auftrag.paket)}"`); createReadStream(z.auftrag.paket).pipe(r); return true; }
      return rueck.annehmen(q, r, u, BEFEHLE);
    },
  });
  const uhr = setInterval(() => { if (marke() !== gesehen) erneuern(); }, takt); erneuern();
  return {
    adresse: srv.adresse, datei, zustand: () => z, speichern, async auftragFertig(ms) { await warten(() => !z.auftrag?.laeuft, ms); return z.auftrag; },
    chatSetzen: rueck.chatSetzen, chatWartet: rueck.chatWartet, abholen: rueck.abholen, beantworten: rueck.beantworten,
    schliessen() { clearInterval(uhr); rueck.schliessen(); srv.schliessen(); },
  };
}
