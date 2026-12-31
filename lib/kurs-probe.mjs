// Prüfung eines SCORM-Kurses: ein Server auf 127.0.0.1 mit nachgebautem LMS (scorm/probe.html). Dieselbe Seite dient der Werkstatt
// (kurs-werkstatt.mjs); dort kommen die Dateien frisch aus dem Ordner, hier am Schluss aus dem fertigen Paket.
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserStarten } from './browser.mjs';
import { slugVon } from './bauen.mjs';
import { warteschlangeErstellen } from './gemeinsam.mjs';
import { herkunftPruefen, json } from './rueckmeldung.mjs';
import { gewichte, inhaltLesen, kursBefunde, kursEinfrieren, kursInhalt, kursLesen, kursPacken, kursZutaten, lektionFertig, olatKurs, zipLesen } from './kurs.mjs';

const HIER = dirname(fileURLToPath(import.meta.url)), SEITEN = { '/': join(HIER, '..', 'scorm', 'probe.html'), '/leiste.mjs': join(HIER, 'leiste.mjs'), '/leiste.css': join(HIER, 'leiste.css') };
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
export const einreihen = warteschlangeErstellen({ zeitgrenzeMs: 1800000, maxWartend: 4 });

// kurs(): Angaben für die Seite; datei(name): Bytes oder null. Nur in der Werkstatt: stand(): was die Seite laufend erfährt, annehmen(q, r, pfad): eigene Aufrufe
export async function probeServer({ kurs, datei, stand, annehmen }) {
  const hoerer = new Set(), srv = http.createServer((q, r) => {
    const sende = (typ, daten) => { r.setHeader('content-type', typ); r.setHeader('cache-control', 'no-store'); r.end(daten); };
    try {
      if (!herkunftPruefen(q, r)) return;
      const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (annehmen?.(q, r, u)) return;
      if (!['GET', 'HEAD'].includes(q.method)) return json(r, 405, { fehler: 'Nicht erlaubt.' });
      if (Object.hasOwn(SEITEN, u)) return sende(TYP[extname(SEITEN[u])], readFileSync(SEITEN[u]));
      if (u === '/kurs.json') return sende(TYP['.json'], JSON.stringify(kurs()));
      if (u === '/favicon.ico') { r.statusCode = 204; return r.end(); }
      if (u === '/ereignisse') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(`retry: 1500\n\n${stand ? `data: ${JSON.stringify(stand())}\n\n` : ''}`); hoerer.add(r); q.on('close', () => hoerer.delete(r)); return; }
      const d = u.startsWith('/k/') ? datei(u.slice(3)) : null; if (d !== null) return sende(TYP[extname(u).toLowerCase()] ?? 'application/octet-stream', d);
      r.statusCode = 404; r.end();
    } catch { r.statusCode = 400; r.end(); }
  });
  await new Promise((ok, nein) => { srv.once('error', nein); srv.listen(0, '127.0.0.1', ok); });
  return { adresse: `http://127.0.0.1:${srv.address().port}/`, melden: z => { for (const r of hoerer) r.write(`data: ${JSON.stringify(z)}\n\n`); }, schliessen: () => { for (const r of hoerer) r.end(); srv.closeAllConnections?.(); srv.close(); } };
}

// Der Kurs, wie er im Ordner liegt, ohne Gewichte und ohne Werkstatt
export function kursAnsehen(pfad) {
  const datei = resolve(pfad), ordner = dirname(datei);
  return probeServer({
    kurs() { const { k } = kursLesen(datei); return { titel: k?.titel, lektionen: k?.lektionen ?? [] }; },
    datei(n) {
      const { k } = kursLesen(datei), l = k?.lektionen.find(l => l.datei === n), zu = kursZutaten(ordner, k), d = kursInhalt(ordner, k, zu).get(n); if (!d) return null;
      return l ? lektionFertig(readFileSync(d.pfad, 'utf8'), k, l, 100, zu) : inhaltLesen(d);
    },
  });
}

// Läuft im Browser: löst die Aufgaben über die Bedienelemente der Seite. Formate und eigene Übungen bringen dafür «loesen» mit.
export async function loesen() {
  const warte = ms => new Promise(f => setTimeout(f, ms)), alle = (s, r) => [...r.querySelectorAll(s)], K = window.Kurslab, eigene = [], falsch = [];
  for (const a of K.pruefung().aufgaben) {
    const s = document.querySelector(`[data-aufgabe="${CSS.escape(a.schluessel)}"]`);
    if (a.loesbar) {
      try {
        await Promise.race([K.probe(a.schluessel, 'loesen'), warte(12000).then(() => { throw new Error('wird nicht fertig'); })]); if (!a.eigene) s.querySelector('.kk-pruefen')?.click(); await warte(50);
        const p = K.gespeichert(a.schluessel)?.punkte; if (!(Math.abs(p - a.max) < 0.01)) falsch.push(`${a.schluessel}: richtig gelöst gibt ${p ?? 'keine'} statt ${a.max} Punkte`);
      } catch (x) { falsch.push(`${a.schluessel}: lässt sich nicht lösen (${x.message})`); }
      continue;
    }
    if (a.eigene || !s) { K.antwort(a.schluessel, { antwort: '(Probe)', punkte: a.max }); eigene.push(a.schluessel); continue; }
    const typ = s.dataset.typ;
    if (typ === 'auswahl' || typ === 'mehrfach') { for (const i of alle('input', s)) if (i.hasAttribute('data-richtig') !== i.checked && (typ === 'mehrfach' || i.hasAttribute('data-richtig'))) i.click(); }
    else if (typ === 'luecken' || typ === 'zuordnung') for (const f of alle('[data-loesung]', s)) f.value = f.tagName === 'SELECT' ? f.dataset.loesung : f.dataset.loesung.split('|')[0];
    else if (typ === 'markieren') alle('.kk-wort[data-richtig]', s).forEach(w => w.click());
    else if (typ === 'freitext') s.querySelector('textarea').value = 'Das ist eine Antwort aus der Prüfung. '.repeat(1 + Math.ceil((Number(s.dataset.mindestens) || 1) / 38));
    else if (typ === 'reihenfolge') { const li = () => alle('ol > li', s), wo = n => li().findIndex(x => Number(x.dataset.nr) === n); for (let n = 0; n < li().length; n++) while (wo(n) > n) li()[wo(n)].querySelector('button').click(); }
    else if (typ === 'paare') for (const n of new Set(alle('.kk-karte', s).map(x => x.dataset.paar))) { alle(`.kk-karte[data-paar="${n}"]`, s).forEach(x => x.click()); await warte(20); }
    s.querySelector('.kk-pruefen')?.click();
    const p = K.gespeichert(a.schluessel)?.punkte; if (p !== a.max) falsch.push(`${a.schluessel} (${typ}): richtig gelöst gibt ${p ?? 'keine'} statt ${a.max} Punkte`);
  }
  return { eigene, falsch };
}
// Läuft im Browser: Hält jeder Film bei seinen Fragen an? Die Filmzeit wird gesetzt, YouTube ist dafür nicht nötig.
function filmeProbieren() {
  const aus = [];
  [...document.querySelectorAll('[data-film]')].forEach((box, i) => {
    const f = window.Kurslab.filme[i]; if (!f) return;
    for (const [t, k] of [...box.querySelectorAll('[data-bei]')].map(x => [Number(x.dataset.bei), x.dataset.aufgabe]).sort((a, b) => a[0] - b[0])) { f.zeit(t); if (f.offen() !== k) aus.push(`Der Film hält bei ${t} Sekunden nicht bei «${k}» an`); f.weiter(); }
  });
  return aus;
}
// Läuft im Browser: das erste Element, das rechts über den Bildschirm hinausragt
export function zuBreit() {
  const w = document.documentElement.clientWidth; if (document.documentElement.scrollWidth <= w + 1) return null;
  const x = [...document.querySelectorAll('body *')].find(e => e.offsetParent && e.getBoundingClientRect().right > w + 1); return x ? `<${x.tagName.toLowerCase()}${typeof x.className === 'string' && x.className ? ` class="${x.className}"` : ''}>` : 'ein Element';
}

// Prüft den Kurs im Browser, packt ihn, spielt das fertige Paket durch und schreibt es nach ausgabe/v1, v2 …
// nurPruefen: hört nach dem Öffnen aller Lektionen auf und schreibt nichts.
export const kursBauen = (pfad, optionen) => einreihen(() => bauen(pfad, optionen));
async function bauen(pfad, { nurPruefen = false, melde = () => {} } = {}) {
  const zeilen = [], fremd = new Set(), bilder = []; let ok = true, b, s;
  const sag = (stand, text) => { if (stand === false) ok = false; const z = `${stand === false ? 'FEHLER ' : stand === null ? 'Hinweis' : 'ok     '} ${text}`; if (!zeilen.includes(z)) { zeilen.push(z); melde(z); } };
  const bef = kursBefunde(pfad), { k, ordner } = bef; for (const t of bef.fehler) sag(false, t); for (const t of bef.hinweise) sag(null, t);
  if (bef.fehler.length) return { ok, zeilen, paket: null, ziel: null };
  try {
    if (!nurPruefen) kursEinfrieren(pfad);
    b = await browserStarten({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    const seite = async viewport => {
      const p = await b.newPage({ viewport, acceptDownloads: true, locale: 'de-CH' }), eigen = u => u.startsWith(s.adresse), t = { p, wo: '' }; p.setDefaultTimeout(15000);
      // Skriptfehler im fremden Rahmen (YouTube) gehören nicht zum Kurs.
      p.on('pageerror', e => { if (!/https?:\/\/(?!127\.0\.0\.1)/.test(e.stack ?? '')) sag(false, `${t.wo}: Skriptfehler: ${e.message.split('\n')[0]}`); });
      p.on('response', r => { if (r.status() >= 400 && eigen(r.url())) sag(false, `${t.wo}: Die Datei ${decodeURIComponent(new URL(r.url()).pathname.slice(3))} fehlt.`); });
      p.on('request', r => { if (/^http/.test(r.url()) && !eigen(r.url())) fremd.add(new URL(r.url()).host); });
      return t;
    };
    const bereit = f => f.waitForSelector('html[data-kurslab=bereit]', { state: 'attached' });

    // 1. Jede Lektion einzeln öffnen: Aufbau, Maximum, Handybreite
    s = await kursAnsehen(pfad); const handy = await seite({ width: 390, height: 800 }), p = handy.p, maxima = [];
    for (const l of k.lektionen) {
      handy.wo = l.titel; await p.goto(`${s.adresse}k/${l.datei}`, { waitUntil: 'load' }); await bereit(p);
      const r = await p.evaluate(() => window.Kurslab.pruefung()); maxima.push(r.stand.maximum); for (const t of r.befunde) sag(false, `${l.titel}: ${t}`);
      for (let i = 0; i < r.seiten; i++) {
        if (r.seiten > 1) await p.evaluate(i => window.Kurslab.seite(i), i);
        const breit = await p.evaluate(zuBreit); if (breit) sag(false, `${l.titel}${r.seiten > 1 ? `, Seite ${i + 1}` : ''}: ${breit} ist auf dem Handy (390 Pixel) breiter als der Bildschirm`);
        if (!nurPruefen) bilder.push([`${slugVon(l.titel)}-${i + 1}-handy.png`, await p.screenshot({ fullPage: true })]);
      }
      sag(true, `${l.titel}: ${r.stand.aufgaben} Aufgaben, ${r.stand.maximum} Punkte${r.seiten > 1 ? `, ${r.seiten} Seiten` : ''}`);
    }
    await p.close(); s.schliessen(); s = null;
    if (k.lektionen.some((l, i) => l.gewicht > 0 && !maxima[i])) sag(null, 'Eine Lektion hat ein «gewicht», aber keine Punkte. Sie zählt nicht mit.');
    if (nurPruefen || !ok) return { ok, zeilen, paket: null, ziel: null };

    // 2. Packen und genau dieses Paket im nachgebauten LMS durchspielen
    const g = gewichte(k, maxima), punkte = g.some(x => x > 0), bytes = await kursPacken(bef, g), inhalt = await zipLesen(bytes);
    if (k.lektionen.length > 1 && punkte) sag(true, `Anteile am Kurs: ${k.lektionen.map((l, i) => `${l.titel} ${g[i]}`).join(', ')}`);
    s = await probeServer({ kurs: () => ({ titel: k.titel, gewichtet: true, lektionen: k.lektionen.map((l, i) => ({ datei: l.datei, titel: l.titel, grenze: g[i] ? Math.round(g[i] * k.bestehen) / 100 : '' })) }), datei: n => inhalt.get(n) ?? null });
    const lms = await seite({ width: 1100, height: 900 }), q = lms.p; lms.wo = k.lektionen[0].titel; await q.goto(s.adresse); await q.waitForFunction(() => window.probe?.bereit);
    const oeffnen = async l => {
      lms.wo = l.titel; await q.evaluate(d => window.probe.oeffnen(d), l.datei);
      const f = q.frames().find(f => f.url() === `${s.adresse}k/${l.datei}`); if (!f) throw new Error(`${l.titel}: Die Lektion lädt nicht.`); await bereit(f); return f;
    };
    for (const [i, l] of k.lektionen.entries()) {
      const f = await oeffnen(l), { seiten, stand } = await f.evaluate(() => window.Kurslab.pruefung()); if (!stand.lms) sag(false, `${l.titel}: Die Lektion findet das LMS nicht`);
      for (const x of await f.evaluate(filmeProbieren)) sag(false, `${l.titel}: ${x}`);
      const r = await f.evaluate(loesen); for (const x of r.falsch) sag(false, `${l.titel}: ${x}`);
      if (r.eigene.length) sag(null, `${l.titel}: Eigene Übungen (${r.eigene.join(', ')}) nicht bedient, nur die Meldung der Punkte geprüft. Mit «loesen» in Kurslab.aufgabe prüft das Werkzeug sie ganz; sonst in der Vorschau selbst lösen.`);
      for (let n = 0; n < seiten; n++) { if (seiten > 1) await f.evaluate(n => window.Kurslab.seite(n), n); bilder.push([`${slugVon(l.titel)}-${n + 1}.png`, await q.locator('#sco').screenshot()]); }
      const d = await q.evaluate(d => ({ ...window.probe.daten[d] }), l.datei), raw = Number(d['cmi.core.score.raw'] ?? 0);
      sag(raw === g[i] && d['cmi.core.lesson_status'] === 'passed', `${l.titel}: alles richtig meldet ${raw} von ${g[i]}, Status ${d['cmi.core.lesson_status']}`);
    }
    const gross = await q.evaluate(() => window.probe.abgelehnt); if (gross) sag(false, `Der Lernstand ist mit ${gross} Zeichen zu gross für SCORM 1.2. Die Lektion teilen.`);
    if (punkte) { const summe = await q.evaluate(() => window.probe.summe()); sag(summe === 100, `Ganzer Kurs: ${summe} von 100 Punkten`); }

    const einzeln = await q.evaluate(() => ({ n: Object.values(window.probe.daten).reduce((s, d) => s + (d.interactions?.length ?? 0), 0), falsch: window.probe.einzelnFalsch })); for (const x of einzeln.falsch) sag(false, `Das LMS lehnt eine Einzelantwort ab: ${x}`);
    if (einzeln.n) sag(true, `${einzeln.n} einzelne Antworten ans LMS gemeldet`);

    // 3. Neustart mit leerem Gerätespeicher, wie an einem anderen Computer: Ist alles wieder da?
    for (const l of k.lektionen) {
      lms.wo = l.titel; await q.evaluate(d => window.probe.oeffnen(d, () => localStorage.clear()), l.datei); const f = q.frames().find(f => f.url() === `${s.adresse}k/${l.datei}`); await bereit(f);
      const st = await f.evaluate(() => window.Kurslab.stand());
      sag(st.beantwortet === st.aufgaben && st.erreicht === st.maximum && st.status === 'passed', `${l.titel}: nach einem Neustart an einem anderen Gerät sind ${st.beantwortet} von ${st.aufgaben} Antworten und ${st.erreicht} von ${st.maximum} Punkten da`);
      if (st.fehlend.length) sag(null, `${l.titel}: ${st.fehlend.length} lange Texte liegen nur auf dem Gerät der Lernenden`);
      if (st.aufgaben) { const [dl] = await Promise.all([q.waitForEvent('download'), f.evaluate(() => window.Kurslab.exportieren())]); sag((await dl.failure()) === null, `${l.titel}: Antworten lassen sich herunterladen (${dl.suggestedFilename()})`); }
    }
    if (await q.evaluate(() => window.probe.beendet) < k.lektionen.length) sag(false, 'Beim Verlassen einer Lektion wird die Sitzung im LMS nicht beendet');
    if (fremd.size) sag(null, `Beim Öffnen angefragte fremde Server: ${[...fremd].sort().join(', ')}`);

    let n = 1; while (existsSync(join(ordner, 'ausgabe', `v${n}`))) n++;
    const ziel = join(ordner, 'ausgabe', `v${n}`), paket = ok ? join(ziel, `${slugVon(k.titel)}.scorm.zip`) : null, olat = olatKurs(k, punkte); mkdirSync(join(ziel, 'bilder'), { recursive: true });
    if (paket) writeFileSync(paket, bytes, { flag: 'wx' });
    for (const [name, x] of bilder) writeFileSync(join(ziel, 'bilder', name), x);
    writeFileSync(join(ziel, 'BERICHT.md'), `# ${k.titel} (Fassung ${n})\n\nErgebnis: **${ok ? 'in Ordnung' : 'mit Fehlern, kein Paket geschrieben'}**\n\n${zeilen.map(z => `- ${z}`).join('\n')}\n\n${olat}\n`);
    return { ok, zeilen, paket, ziel, olat, groesse: bytes.length };
  } catch (x) { sag(false, `Abbruch: ${x.message.split('\n')[0]}`); return { ok, zeilen, paket: null, ziel: null }; } finally { await b?.close(); s?.schliessen(); }
}
