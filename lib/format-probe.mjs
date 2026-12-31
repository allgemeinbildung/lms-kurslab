// Prüft ein Format im Browser, bevor es in Kurse kommt: Das Beispiel wird zweimal auf eine Seite gestellt, falsch und richtig gelöst,
// neu gestartet, mit der Tastatur abgelaufen und in jedem Layout auf Handybreite angesehen.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { alsGeprueft, format, layouts } from './bibliothek.mjs';
import { browserStarten } from './browser.mjs';
import { einreihen, kursAnsehen, kursBauen, loesen, zuBreit } from './kurs-probe.mjs';

const MAXANTWORT = 600; // Zeichen im Lernstand; eine ganze Lektion hat rund 4000
const seite = inhalt => `<!doctype html>\n<html lang="de">\n<head>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Probe</title>\n<link rel="stylesheet" href="kurslab.css">\n</head>\n<body>\n<main>\n<h1>Probe</h1>\n${inhalt}\n</main>\n</body>\n</html>\n`;

// Läuft im Browser: Mängel an den Bedienelementen einer Aufgabe
function bedienung(k) {
  const s = document.querySelector(`[data-aufgabe="${CSS.escape(k)}"]`), aus = [], sichtbar = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', zeig = e => `<${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? ` class="${e.className}"` : ''}>`;
  const name = e => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') ?? '').split(' ').map(i => document.getElementById(i)?.textContent ?? '').join(' ') || [...(e.labels ?? [])].map(l => l.textContent).join(' ') || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? '' : e.textContent) || e.querySelector?.('img')?.alt || e.title || '').trim();
  for (const e of s.querySelectorAll('button,input:not([type=hidden]),select,textarea,a[href],[tabindex],[role=button],[role=slider],[role=checkbox],[role=radio],[role=option]')) {
    if (!sichtbar(e) || e.getAttribute('tabindex') === '-1') continue; const r = e.getBoundingClientRect();
    if (!name(e) && !e.closest('[aria-hidden=true]')) aus.push(`${zeig(e)} hat keinen Namen für Screenreader`);
    if (e.getAttribute('role') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && e.tabIndex < 0) aus.push(`${zeig(e)} ist mit der Tastatur nicht erreichbar`);
    if (e.closest('[aria-hidden=true]') && e.tabIndex >= 0) aus.push(`${zeig(e)} ist versteckt (aria-hidden), aber erreichbar`);
    if (!/^(checkbox|radio)$/.test(e.type ?? '') && (r.width < 24 || r.height < 24) && e.tagName !== 'A') aus.push(`${zeig(e)} ist mit ${Math.round(r.width)} × ${Math.round(r.height)} Pixeln zu klein (mindestens 24, besser 44)`);
  }
  return [...new Set(aus)];
}
const doppelteIds = () => { const n = {}; for (const e of document.querySelectorAll('[id]')) n[e.id] = (n[e.id] ?? 0) + 1; return Object.keys(n).filter(i => n[i] > 1); };

// Rückgabe: { ok, zeilen, bilder }. ziel: Ordner für Bilder (freiwillig)
export async function formatPruefen(name, { ziel } = {}) {
  const x = format(name), beispiel = readFileSync(join(x.ordner, 'beispiel.html'), 'utf8').trim(), tmp = mkdtempSync(join(tmpdir(), 'lms-kurslab-format-')), zeilen = [], bilder = []; let ok = true;
  const sag = (stand, text) => { if (stand === false) ok = false; const z = `${stand === false ? 'FEHLER ' : stand === null ? 'Hinweis' : 'ok     '} ${text}`; if (!zeilen.includes(z)) zeilen.push(z); };
  try {
    const kurs = (inhalt, dazu = {}) => { writeFileSync(join(tmp, '01-probe.html'), seite(inhalt)); writeFileSync(join(tmp, 'kurs.yaml'), stringify({ titel: 'Probe', ...dazu, lektionen: [{ datei: '01-probe.html', titel: 'Probe' }] })); };
    // Dasselbe Format zweimal auf einer Seite: Ids und Zustand dürfen sich nicht stören.
    const zweimal = `${beispiel}\n${beispiel.replace(/(\sdata-aufgabe=["'])([^"']+)/g, '$1$2-zwei')}`; kurs(zweimal); const datei = join(tmp, 'kurs.yaml');
    await einreihen(() => probieren());
    if (ok) { const r = await kursBauen(datei); for (const z of r.zeilen) if (!r.ok && z.startsWith('FEHLER')) sag(false, `Als Paket im LMS: ${z.slice(8)}`); if (r.ok) sag(true, 'Als SCORM-Paket im nachgebauten LMS gelöst und nach einem Neustart wieder da'); }

    async function probieren() {
      const v = await kursAnsehen(datei); let b;
      try {
        b = await browserStarten(); const p = await b.newPage({ viewport: { width: 1100, height: 900 }, locale: 'de-CH' }); p.setDefaultTimeout(8000);
        p.on('pageerror', e => sag(false, `Skriptfehler: ${e.message.split('\n')[0]}`)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) sag(false, `Konsole: ${m.text().slice(0, 200)}`); });
        p.on('request', r => { if (/^http/.test(r.url()) && !r.url().startsWith(v.adresse)) sag(false, `Das Format ruft einen fremden Server auf: ${new URL(r.url()).host}`); });
        const auf = async (frisch = true) => { await p.goto(v.adresse); await p.waitForFunction(() => window.probe?.bereit); if (frisch) await p.evaluate(() => { for (const k of Object.keys(window.probe.daten)) delete window.probe.daten[k]; return window.probe.oeffnen('01-probe.html', () => localStorage.clear()); }); return rahmen(); };
        const rahmen = async () => { const f = p.frames().find(f => f.url().includes('/k/')); await f.waitForSelector('html[data-kurslab=bereit]', { state: 'attached' }); return f; };
        const klick = (f, k) => f.evaluate(k => { document.querySelector(`[data-aufgabe="${CSS.escape(k)}"] .kk-pruefen`)?.click(); }, k), warte = ms => new Promise(o => setTimeout(o, ms));
        const lesen = (f, k) => f.evaluate(k => { const s = document.querySelector(`[data-aufgabe="${CSS.escape(k)}"]`); return { e: window.Kurslab.gespeichert(k), rm: s.querySelector('.rm')?.textContent ?? '', html: window.Kurslab.exportHtml() }; }, k);

        let f = await auf(); const r = await f.evaluate(() => window.Kurslab.pruefung()); for (const t of r.befunde) sag(false, t);
        const meine = r.aufgaben.filter(a => !a.eigene); if (!meine.length) sag(false, 'Das Beispiel ergibt keine Aufgabe'); if (!ok) return;
        for (const a of meine) if (!a.loesbar) sag(null, `«${a.schluessel}» ist ein fester Typ, nicht dieses Format`);
        const pruef = meine.filter(a => a.loesbar), doppelt = await f.evaluate(doppelteIds); if (doppelt.length) sag(false, `Bei zwei Aufgaben auf einer Seite gibt es doppelte Ids: ${doppelt.join(', ')}`);

        // 1. Ohne Antwort prüfen darf nichts melden
        for (const a of pruef) { await klick(f, a.schluessel); const s = await lesen(f, a.schluessel); if (s.e && !a.neutral && s.e.punkte > 0) sag(false, `«${a.schluessel}» gibt Punkte, ohne dass jemand etwas getan hat`); for (const t of await f.evaluate(bedienung, a.schluessel)) sag(false, `«${a.schluessel}»: ${t}`); }

        // 2. Falsch lösen: weniger als das Maximum, mit Rückmeldung
        f = await auf();
        for (const a of pruef.slice(0, 1)) {
          const da = await f.evaluate(k => { const r = window.Kurslab.probe(k, 'falsch'); return r && r.then(() => true); }, a.schluessel);
          if (!da) { if (!a.neutral) sag(false, 'Die Funktion «falsch» fehlt: eine typische falsche Antwort über die Bedienelemente eingeben'); continue; }
          await klick(f, a.schluessel); await warte(60); const s = await lesen(f, a.schluessel);
          if (!s.e) sag(false, 'Die falsche Antwort kommt nicht an'); else if (!(s.e.punkte < a.max)) sag(false, `Falsch gelöst gibt ${s.e.punkte} von ${a.max} Punkten`); else sag(true, `Falsch gelöst gibt ${s.e.punkte} von ${a.max} Punkten: «${s.rm.slice(0, 90)}»`);
          if (!s.rm.trim()) sag(false, 'Nach der falschen Antwort steht keine Rückmeldung');
          for (const t of await f.evaluate(bedienung, a.schluessel)) sag(false, `Nach dem Prüfen: ${t}`);
        }

        // 3. Richtig lösen, Grösse, Klartext; dann Neustart ohne Gerätespeicher: dieselbe Antwort, dieselbe Anzeige
        f = await auf(); const l = await f.evaluate(loesen); for (const t of l.falsch) sag(false, t); if (!ok) return; const vor = [];
        for (const a of pruef) {
          const s = await lesen(f, a.schluessel), n = JSON.stringify(s.e?.antwort ?? null).length; vor.push(s); if (n > MAXANTWORT) sag(false, `Die Antwort braucht ${n} Zeichen im Lernstand, erlaubt sind ${MAXANTWORT}`); else sag(true, `Richtig gelöst gibt ${s.e.punkte} von ${a.max} Punkten, ${n} Zeichen im Lernstand`);
          if (/\[object|undefined|NaN/.test(s.html) || /\[object|undefined|NaN/.test(s.rm)) sag(false, 'Im Download oder in der Rückmeldung steht kein lesbarer Text (undefined, NaN oder [object Object])');
        }
        await f.evaluate(() => window.scrollTo(0, 0)); // Der Prüfstand merkt sich sonst, wie weit die Seite gescrollt war
        await p.evaluate(() => window.probe.oeffnen('01-probe.html', () => localStorage.clear())); f = await rahmen(); await warte(400);
        if (await f.evaluate(() => window.scrollY) > 0) sag(false, 'Beim Öffnen springt die Seite von selbst nach unten: scrollIntoView und focus erst nach einer Eingabe');
        for (const [i, a] of pruef.entries()) {
          const s = await lesen(f, a.schluessel); if (JSON.stringify(s.e) !== JSON.stringify(vor[i].e)) sag(false, 'Nach einem Neustart ist die Antwort anders'); if (s.rm !== vor[i].rm) sag(false, `Nach einem Neustart steht eine andere Rückmeldung: «${s.rm.slice(0, 80)}» statt «${vor[i].rm.slice(0, 80)}»`);
          // Nochmals prüfen, ohne etwas zu ändern: Zeigt die Seite wirklich den alten Stand?
          await klick(f, a.schluessel); await warte(60); const n = await lesen(f, a.schluessel); if (JSON.stringify(n.e) !== JSON.stringify(vor[i].e) || n.rm !== vor[i].rm) sag(false, 'Nach einem Neustart zeigt die Übung nicht den alten Stand: Nochmals prüfen ergibt etwas anderes');
        }

        // 4. Jedes Layout, Handy und breit
        if (ziel) mkdirSync(ziel, { recursive: true });
        const bild = async (q, name) => { if (!ziel) return; const n = join(ziel, `${name}.png`); writeFileSync(n, await q.screenshot({ fullPage: true })); bilder.push(n); };
        for (const w of ziel ? [390, 1100] : []) { // falsch gelöst, zum Ansehen
          kurs(beispiel); const q = await b.newPage({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await q.goto(`${v.adresse}k/01-probe.html`, { waitUntil: 'load' }); await q.waitForSelector('html[data-kurslab=bereit]', { state: 'attached' });
          await q.evaluate(async k => { await window.Kurslab.probe(k, 'falsch'); document.querySelector(`[data-aufgabe="${CSS.escape(k)}"] .kk-pruefen`)?.click(); }, pruef[0].schluessel); await warte(60); await bild(q, `falsch-${w === 390 ? 'handy' : 'breit'}`); await q.close();
        }
        for (const y of ['', ...layouts().filter(y => !y.fehler.length).map(y => y.name)]) {
          kurs(beispiel, y ? { layout: y } : {});
          for (const [w, art] of [[390, 'handy'], [1100, 'breit']]) {
            const q = await b.newPage({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await q.goto(`${v.adresse}k/01-probe.html`, { waitUntil: 'load' }); await q.waitForSelector('html[data-kurslab=bereit]', { state: 'attached' });
            await warte(60); if (await q.evaluate(() => window.scrollY) > 0) sag(false, `Beim Öffnen springt die Seite von selbst nach unten (${y || 'Grundstil'}, ${w} Pixel)`);
            for (const wann of ['vorher', 'gelöst']) { if (wann === 'gelöst') { await q.evaluate(loesen); await warte(60); } for (const breite of w === 390 ? [340, 390] : [w]) { await q.setViewportSize({ width: breite, height: 900 }); const z = await q.evaluate(zuBreit); if (z) sag(false, `${z} ist ${wann} bei ${breite} Pixeln zu breit (${y || 'Grundstil'})`); } await bild(q, `${y || 'grundstil'}-${art}-${wann === 'vorher' ? 'vorher' : 'geloest'}`); }
            await q.close();
          }
        }
        sag(true, 'Passt in jedes Layout, auch auf dem Handy');
      } finally { await b?.close(); v.schliessen(); }
    }
  } catch (e) { sag(false, `Abbruch: ${e.message.split('\n')[0]}`); } finally { if (existsSync(tmp)) rmSync(tmp, { recursive: true, force: true }); }
  if (ok) alsGeprueft(x); return { ok, zeilen, bilder };
}
