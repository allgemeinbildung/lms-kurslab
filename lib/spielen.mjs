// Spielt ein gebautes Buch im Browser durch: jedes Kapitel öffnen, jeden Baustein richtig lösen, Bilder machen.
// Läuft gegen die Standalone-Seite oder gegen das SCORM-Paket in der nachgebauten LMS-API (werkzeuge/scorm-probe.html).
// Was kein Spieler kennt, steht im Bericht als «nicht durchgespielt», nie still als gut.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { browserStarten } from './browser.mjs';
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter, TextWriter } from '@zip.js/zip.js';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

// Schickt eine Datei aus `ordner`; false, wenn es sie nicht gibt oder der Pfad hinausführt.
export function dateiSenden(ordner, rel, r, kopf = {}) {
  const w = resolve(ordner); let d = join(w, rel);
  if (existsSync(d) && statSync(d).isDirectory()) d = join(d, 'index.html');
  if (!(d + sep).startsWith(w + sep) || !existsSync(d)) return false;
  for (const [k, v] of Object.entries(kopf)) r.setHeader(k, v);
  r.setHeader('content-type', TYP[extname(d)] ?? 'application/octet-stream'); createReadStream(d).pipe(r);
  return true;
}
// Statischer Server nur auf 127.0.0.1; unter `pfad` liegt `ordner`.
export async function server(ordner, { pfad = '/', kopf = {} } = {}) {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (!u.startsWith(pfad) || !dateiSenden(ordner, u.slice(pfad.length), r, kopf)) { r.statusCode = 404; r.end(); }
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  return { adresse: `http://127.0.0.1:${srv.address().port}${pfad}`, zu: () => { srv.closeAllConnections?.(); srv.close(); } };
}

export async function entpacken(zip, ziel) {
  const l = new ZipReader(new Uint8ArrayReader(readFileSync(zip)));
  for (const e of await l.getEntries()) {
    if (e.directory) continue;
    const p = resolve(ziel, e.filename);
    if (!p.startsWith(resolve(ziel) + sep)) throw new Error(`Pfad im Zip führt hinaus: ${e.filename}`);
    mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, await e.getData(new Uint8ArrayWriter()));
  }
  await l.close();
}

export async function docxText(datei) {
  const l = new ZipReader(new Uint8ArrayReader(readFileSync(datei)));
  const e = (await l.getEntries()).find(x => x.filename === 'word/document.xml');
  const t = e ? (await e.getData(new TextWriter())).replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') : null;
  await l.close(); return t;
}

const ohne = t => String(t ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/&#039;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const warte = (p, ms) => p.waitForTimeout(ms);
const zahl = async (el, von, bis) => new RegExp(`${von}\\s*/\\s*${bis}(?!\\d)`).test(ohne(await el.innerText()));

async function frageLoesen(el, q, p) {
  if (q.library.startsWith('H5P.MultiChoice')) {
    for (const a of q.params.answers.filter(a => a.correct)) await el.locator('.h5p-answer:visible').filter({ hasText: ohne(a.text) }).first().click();
  } else {
    await el.locator('.h5p-true-false-answer:visible').filter({ hasText: q.params.correct === 'true' ? /Wahr|Richtig/ : /Falsch/ }).first().click();
  }
  await el.getByRole('button', { name: 'Überprüfen' }).filter({ visible: true }).first().click(); await warte(p, 600);
}

// Spieler je Bibliothek: (Element, Parameter, Umgebung) → Text für den Bericht. Wirft, wenn etwas nicht stimmt.
const soll = (ok, text) => { if (!ok) throw new Error(text); };
// Text in der Länge einer echten Antwort. Gemischte Wörter, weil sich Wiederholungen zu gut komprimieren liessen.
const WORT = 'Betrieb Hitze arbeiten weil Pause Lohn trotzdem Kunden Schatten wichtig finde Regel deshalb Mittag Werkstatt schwierig Team Verantwortung aber Gesundheit genug Wasser Stunden Sommer langsam Unfall Gesetz schützen Meinung Vorteil'.split(' ');
const probetext = (n, laenge) => { let t = '', z = n * 7919 + 17; while (t.length < laenge) { z = (z * 1103515245 + 12345) % 2147483648; t += (t ? ' ' : '') + WORT[z % WORT.length] + (z % 7 ? '' : '.'); } return t; };
// Steht der Text im sichtbaren Ausschnitt von el? Der Zeitstrahl hält alle Ereignisse nebeneinander bereit.
const imBild = async (el, t) => { const r = await el.boundingBox(); for (const x of await el.getByText(t, { exact: true }).all()) { const b = await x.boundingBox(); if (b && b.x >= r.x && b.x + b.width <= r.x + r.width + 1 && b.height > 24) return true; } return false; };
const SPIELER = {
  'H5P.AdvancedText': async (el, q, { p }) => {
    const t = ohne(await el.innerText()); soll(t.includes(ohne(q.params.text).slice(0, 25)), 'Text nicht sichtbar');
    if (!q.params.text.includes('href="../../dateien/')) return null;
    const [d] = await Promise.all([p.waitForEvent('download'), el.locator('a[href*="/dateien/"], a[href*="../dateien/"]').first().click()]), groesse = statSync(await d.path()).size;
    soll(groesse > 0, 'Die Datei ist leer'); return `Datei heruntergeladen (${d.suggestedFilename()}, ${Math.max(1, Math.round(groesse / 1000))} kB)`;
  },
  'H5P.Image': async (el, q) => {
    const i = el.locator('img').first(), b = await i.evaluate(async e => { await e.decode(); return [e.naturalWidth, e.getBoundingClientRect().width]; });
    soll(b[0] > 0 && b[1] > 100, 'Bild nicht sichtbar'); soll(await i.getAttribute('alt') === ohne(q.params.alt), 'Der Alternativtext fehlt'); return `Bild sichtbar (${b[0]} Pixel breit), mit Alternativtext`;
  },
  'H5P.Accordion': async (el, q, { p }) => {
    const k = el.locator('.h5p-panel-button'); soll(await k.count() === q.params.panels.length, 'Zahl der Einträge stimmt nicht');
    await k.last().click(); await warte(p, 500); soll(await el.locator('.h5p-panel-content:visible').count() > 0, 'Eintrag öffnet nicht'); return `${q.params.panels.length} Einträge, öffnen sich`;
  },
  'H5P.IFrameEmbed': async (el, q, { p }) => {
    const host = new URL(q.params.source).host; await warte(p, 1500);
    soll(p.frames().some(f => { try { return new URL(f.url()).host === host; } catch { return false; } }), `Rahmen lädt nicht: ${host}`); return `Rahmen lädt (${host}), Inhalt nicht bedient`;
  },
  'H5P.Audio': async (el, q, { p }) => {
    const a = el.locator('audio'); soll(await a.count() > 0, 'kein Audio-Element');
    const r = await a.first().evaluate(async a => { a.muted = true; await a.play(); await new Promise(o => setTimeout(o, 2500)); a.pause(); return [a.currentSrc, a.duration, a.currentTime]; });
    soll(r[2] > 0.5, 'Audio spielt nicht'); return `spielt, ${Math.round(r[1])} Sekunden, von ${r[0].startsWith('blob:') ? 'Paket' : new URL(r[0]).host}`;
  },
  'H5P.QuestionSet': async (el, q, { p }) => {
    const n = q.params.poolSize ?? q.params.questions.length;
    if (q.params.introPage?.showIntroPage) { await el.getByRole('button', { name: q.params.introPage.startButtonText }).click(); await warte(p, 700); }
    for (let i = 0; i < n; i++) {
      const t = ohne(await el.locator('.h5p-question-introduction:visible').first().innerText());
      const f = q.params.questions.find(f => ohne(f.params.question) === t); soll(f, `Frage steht nicht in der Quelle: ${t}`);
      await frageLoesen(el, f, p);
      const ende = el.locator('button:visible', { hasText: 'Beenden' });
      if (await ende.count()) await ende.first().click(); else await el.locator('button:visible', { hasText: 'Weiter' }).last().click();
      await warte(p, 700);
    }
    await warte(p, 1200); soll(new RegExp(`${n} von ${n} richtig`).test(ohne(await el.innerText())), 'nicht alles richtig gewertet'); return `${n} von ${n} richtig`;
  },
  'H5P.MultiChoice': async (el, q, { p }) => { await frageLoesen(el, q, p); return 'richtig gelöst'; },
  'H5P.TrueFalse': async (el, q, { p }) => { await frageLoesen(el, q, p); return 'richtig gelöst'; },
  'H5P.Summary': async (el, q, { p }) => {
    const n = q.params.summaries.length;
    for (const g of q.params.summaries) { await el.locator('.summary-claim-unclicked:visible').filter({ hasText: ohne(g.summary[0]) }).first().click(); await warte(p, 1300); }
    await warte(p, 1200); soll(await zahl(el, n, n), 'nicht alles richtig gewertet'); return `${n} von ${n} Gruppen richtig`;
  },
  'H5P.DragText': async (el, q, { p }) => {
    const l = [...q.params.textField.matchAll(/\*([^*:]+)(?::[^*]*)?\*/g)].map(m => m[1].trim());
    for (const [i, w] of l.entries()) {
      const n = (await el.locator('.h5p-drag-draggables-container [role=button] > span:first-child').allInnerTexts()).findIndex(x => x.trim() === w); soll(n >= 0, `Wort nicht gefunden: ${w}`);
      await el.locator('.h5p-drag-draggables-container [role=button]').nth(n).focus(); await p.keyboard.press('Enter'); await warte(p, 150);
      await el.locator('.h5p-dropzone > .ui-droppable').nth(i).focus(); await p.keyboard.press('Enter'); await warte(p, 250);
    }
    await el.getByRole('button', { name: 'Überprüfen' }).filter({ visible: true }).first().click(); await warte(p, 1200);
    soll(await zahl(el, l.length, l.length), 'nicht alles richtig gewertet'); return `${l.length} von ${l.length} Lücken richtig, mit der Tastatur gelöst`;
  },
  'H5P.MarkTheWords': async (el, q, { p }) => {
    const ziele = [...ohne(q.params.textField).matchAll(/\*([^*]+)\*/g)].map(m => m[1]), w = el.locator('[role=option]:visible'), alle = (await w.allInnerTexts()).map(x => x.trim()), weg = new Set();
    for (const z of ziele) { const n = alle.findIndex((x, i) => x.replace(/[.,;:!?]$/, '') === z && !weg.has(i)); soll(n >= 0, `Wort nicht gefunden: ${z}`); weg.add(n); await w.nth(n).click(); }
    await el.getByRole('button', { name: 'Überprüfen' }).first().click(); await warte(p, 1200); soll(await zahl(el, ziele.length, ziele.length), 'nicht alles richtig gewertet'); return `${ziele.length} von ${ziele.length} Wörtern richtig`;
  },
  'H5P.Essay': async (el, q, { p }) => {
    await el.locator('textarea').fill(ohne(q.params.solution?.sample ?? 'Probe').padEnd((q.params.behaviour?.minimumLength ?? 0) + 5, ' Probe.'));
    await el.locator('.h5p-theme-check:visible').first().click(); await warte(p, 900);
    const da = q.params.keywords.filter(k => k.options?.feedbackIncluded), t = ohne(await el.innerText()), n = da.filter(k => t.includes(k.options.feedbackIncluded)).length;
    soll(n === da.length, `die Musterlösung trifft ${n} von ${da.length} Stichwortgruppen`); return `Musterlösung trifft alle ${n} Stichwortgruppen`;
  },
  'H5P.MemoryGame': async (el, q, { p }) => {
    const k = el.locator('.h5p-memory-card'), n = await k.count(), gesehen = [];
    const oeffne = async i => { await k.nth(i).locator('.h5p-front').click(); await warte(p, 700); return ohne(await k.nth(i).locator('.h5p-back img').getAttribute('alt')); };
    const partner = a => q.params.cards.flatMap(c => [[ohne(c.imageAlt), ohne(c.matchAlt)], [ohne(c.matchAlt), ohne(c.imageAlt)]]).find(([x]) => x === a)?.[1];
    const zu = async () => { const x = el.locator('.h5p-memory-close:visible'); if (await x.count()) { await x.first().click(); await warte(p, 400); } };
    for (let i = 0; i < n; i += 2) { gesehen[i] = await oeffne(i); gesehen[i + 1] = await oeffne(i + 1); await warte(p, 1200); await zu(); }
    const fertig = new Set(); for (let i = 0; i < n; i += 2) if (partner(gesehen[i]) === gesehen[i + 1]) { fertig.add(i); fertig.add(i + 1); }
    for (let i = 0; i < n; i++) { if (fertig.has(i)) continue; const j = gesehen.findIndex((a, m) => a === partner(gesehen[i]) && !fertig.has(m)); soll(j >= 0, `kein Partner zu «${gesehen[i]}»`); await oeffne(i); await oeffne(j); fertig.add(i); fertig.add(j); await warte(p, 1200); await zu(); }
    soll(await el.locator('.h5p-memory-card[aria-disabled=true]').count() === n, 'nicht alle Paare gefunden'); return `${n / 2} Paare gefunden`;
  },
  'H5P.Dialogcards': async (el, q, { p }) => {
    const n = q.params.dialogs.length;
    for (let i = 0; i < n; i++) { const c = el.locator('.h5p-dialogcards-current'); await c.locator('.h5p-theme-flip').click(); await warte(p, 700); soll(ohne(await c.innerText()).includes(ohne(q.params.dialogs[i].answer)), `Rückseite ${i + 1} fehlt`); if (i < n - 1) { await el.locator('.h5p-theme-next:visible').first().click(); await warte(p, 700); } }
    return `${n} Karten umgedreht`;
  },
  'H5P.DocumentationTool': async (el, q, { p, dateien, name }) => {
    const seiten = q.params.pagesList.filter(s => !s.library.startsWith('H5P.DocumentExportPage')), proben = [], weiter = async () => { await el.locator('.h5p-theme-next:visible').first().click(); await warte(p, 900); };
    for (const [i, s] of seiten.entries()) {
      if (s.library.startsWith('H5P.GoalsPage')) {
        await el.getByRole('button', { name: s.params.defineGoalText }).click(); await warte(p, 400);
        const t = 'Probeziel: besser begründen'; proben.push(t); await el.locator('.h5p-goals-page textarea:visible').first().pressSequentially(t); await weiter(); continue;
      }
      if (s.library.startsWith('H5P.GoalsAssessmentPage')) {
        soll(ohne(await el.locator('.h5p-goals-assessment-page').innerText()).includes('Probeziel'), 'das gesetzte Ziel erscheint nicht in der Einschätzung');
        await el.locator('.h5p-goals-assessment-page [role=radio]:visible, .h5p-goals-assessment-page input[type=radio]').last().click({ force: true }); proben.push(s.params.highRating); await weiter(); continue;
      }
      const f = el.locator('textarea:visible, input[type=text]:visible'), n = s.params.elementList.filter(e => e.library.startsWith('H5P.TextInputField')).length;
      soll(await f.count() === n, `Seite ${i + 1}: ${await f.count()} statt ${n} Felder`);
      for (let k = 0; k < n; k++) { const t = `Probe ${i + 1}.${k + 1} mit Umlaut für «hören». ${probetext(i * 10 + k, s.params.elementList.filter(e => e.library.startsWith('H5P.TextInputField'))[k].params.inputFieldSize === '1' ? 60 : 350)}`; proben.push(t); await f.nth(k).fill(t); }
      await weiter();
    }
    const ex = q.params.pagesList.at(-1).params;
    await el.getByRole('button', { name: ex.createDocumentLabel }).click(); await warte(p, 900);
    const knopf = el.page().frames(); let b;
    for (const f of knopf) { const x = f.getByRole('button', { name: ex.exportTextLabel }); if (await x.count().catch(() => 0)) b = x.first(); }
    soll(b, 'Knopf zum Herunterladen fehlt');
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), b.click()]);
    const pfad = join(dateien, `${name}.docx`); await d.saveAs(pfad);
    const t = await docxText(pfad); soll(t, 'die Datei ist kein Word-Dokument');
    for (const x of proben) soll(t.includes(x), `im Dokument fehlt «${x}»`);
    for (const s of seiten) for (const e of s.params.elementList ?? []) if (e.library.startsWith('H5P.TextInputField')) soll(ohne(t).includes(ohne(e.params.taskDescription)), 'im Dokument fehlt eine Frage');
    for (const f of knopf) { const x = f.getByRole('button', { name: ex.submitTextLabel, exact: true }); if (await x.count().catch(() => 0)) { await x.first().click(); await warte(p, 800); soll(await f.getByText(ex.submitSuccessTextLabel).count() > 0, `nach «${ex.submitTextLabel}» fehlt die Meldung`); } }
    return `Word-Datei heruntergeladen, enthält alle ${proben.length} Antworten samt Fragen; als bearbeitet gemeldet`;
  },
  'H5P.AudioRecorder': async (el, q, { p, dateien, name }) => {
    const l = q.params.l10n, k = n => el.getByRole('button', { name: n, exact: true }).first();
    await k(l.recordAnswer).click(); await warte(p, 2500); await k(l.done).click(); await warte(p, 2000);
    const [d] = await Promise.all([p.waitForEvent('download'), el.locator('.button-download').click()]);
    const pfad = join(dateien, `${name}${extname(d.suggestedFilename()) || '.wav'}`); await d.saveAs(pfad); soll(statSync(pfad).size > 10000, 'die Aufnahme ist leer'); return `Aufnahme heruntergeladen (${extname(pfad)}, ${Math.round(statSync(pfad).size / 1000)} kB), mit künstlichem Mikrofon`;
  },
  'H5P.ImageHotspots': async (el, q, { p }) => {
    const k = el.locator('.h5p-image-hotspot'), h = q.params.hotspots; soll(await k.count() === h.length, `${await k.count()} statt ${h.length} Punkte`);
    for (const [i, x] of h.entries()) { // erster Punkt mit der Maus, die übrigen mit der Tastatur
      if (i) { await k.nth(i).focus(); await p.keyboard.press('Enter'); } else await k.nth(i).click();
      const f = el.locator('.h5p-image-hotspot-popup:visible'); await f.waitFor(); await warte(p, 500);
      soll(ohne(await f.innerText()).includes(ohne(x.content[0].params.text)), `Punkt ${i + 1} zeigt den Text nicht`);
      const x1 = f.locator('.h5p-image-hotspot-close-popup-button'); if (i) { await x1.focus(); await p.keyboard.press('Enter'); } else await x1.click(); await warte(p, 500); soll(await el.locator('.h5p-image-hotspot-popup:visible').count() === 0, `Punkt ${i + 1} schliesst nicht`);
    }
    return `${h.length} Punkte öffnen und schliessen sich, auch mit der Tastatur`;
  },
  'H5P.Timeline': async (el, q, { p }) => {
    const d = q.params.timeline.date; await el.locator('.vco-slider .nav-next').waitFor({ timeout: 15000 });
    for (const x of d) { await el.locator('.vco-slider .nav-next').click(); await warte(p, 1300); soll(await imBild(el, x.headline), `Ereignis nicht sichtbar: ${x.headline}`); }
    return `${d.length} Ereignisse der Reihe nach sichtbar`;
  },
  'H5P.DragQuestion': async (el, q, { p }) => {
    const t = q.params.question.task, w = el.locator('.h5p-draggable'), z = el.locator('.h5p-dropzone'); let n = 0;
    for (const [i, zone] of t.dropZones.entries()) for (const c of zone.correctElements) {
      const s = w.filter({ hasText: ohne(t.elements[c].type.params.text) }).first();
      if (n++) { await s.focus(); await p.keyboard.press('Enter'); await warte(p, 200); await z.nth(i).focus(); await p.keyboard.press('Enter'); } else await s.dragTo(z.nth(i)); // erstes Wort mit der Maus
      await warte(p, 400);
    }
    await el.getByRole('button', { name: 'Überprüfen' }).filter({ visible: true }).first().click(); await warte(p, 1200);
    soll(await zahl(el, n, n), 'nicht alles richtig gewertet'); return `${n} von ${n} Wörtern richtig, mit Maus und Tastatur gelöst`;
  },
  'H5P.SingleChoiceSet': async (el, q, { p }) => {
    const n = q.params.choices.length;
    for (const c of q.params.choices) {
      const s = el.locator('.h5p-sc-current-slide'); soll(ohne(await s.innerText()).includes(ohne(c.question)), `Frage nicht sichtbar: ${ohne(c.question)}`);
      await s.locator('.h5p-sc-alternative').filter({ hasText: ohne(c.answers[0]) }).first().click(); await warte(p, 1500);
      await el.locator('button:visible', { hasText: /Weiter|Ergebnis/ }).last().click(); await warte(p, 900);
    }
    await warte(p, 900); soll(ohne(await el.innerText()).includes(`${n} von ${n} richtig`), 'nicht alles richtig gewertet'); return `${n} von ${n} richtig`;
  },
  'H5P.GoToQuestion': async (el, q, { p }) => {
    const w = el.locator('.h5p-gotoquestion-choice'), n = q.params.choices.length; soll(await w.count() === n, 'Es fehlen Antworten zur Wahl'); await w.last().click(); await warte(p, 900); const weiter = el.getByRole('button', { name: /Weiter/ }).filter({ visible: true }); if (await weiter.count()) { await weiter.first().click(); await warte(p, 700); }
    const t = await el.page().frames().find(f => /h5p\/frame/.test(f.url()))?.evaluate(() => window.kurslabFilm?.stand().zeit); soll(t === undefined || Math.abs(t - q.params.choices.at(-1).goTo) < 4, 'Der Sprung landet an der falschen Stelle'); return `${n} Wege, Sprung geht`;
  },
  // YouTube bricht in ferngesteuerten Browsern nach etwa einer Minute ab. Darum läuft hier eine nachgestellte Filmzeit; der echte Player muss nur laden.
  'H5P.InteractiveVideo': async (el, q, { p }) => {
    const iv = q.params.interactiveVideo, stopps = iv.assets.interactions, halt = stopps.filter(x => x.pause); await warte(p, 2500);
    soll(p.frames().some(f => /youtube/.test(f.url())), 'YouTube-Player lädt nicht');
    const da = await el.evaluate(async e => {
      const w = e.ownerDocument.defaultView, h = w.H5P, wurzel = h.instances[0], gesehen = new Set();
      const suche = o => { if (!o || typeof o !== 'object' || gesehen.has(o) || gesehen.size > 5000) return null; gesehen.add(o); if (o.libraryInfo?.machineName === 'H5P.InteractiveVideo' && e.contains(o.$container?.[0])) return o; for (const x of [...['chapters', 'instance', 'instances'].flatMap(k => o[k] ?? []), ...(typeof o.getInstances === 'function' ? o.getInstances() : [])]) { const r = suche(x); if (r) return r; } return null; };
      let f = null; for (let i = 0; i < 40 && !(f?.interactions?.length); i++) { gesehen.clear(); f = suche(wurzel); if (!f?.interactions?.length) await new Promise(o => setTimeout(o, 500)); } if (!f?.interactions?.length) return false;
      const v = f.video; let t = 0, an = false; v.getCurrentTime = () => t; v.seek = z => { t = z; }; v.play = () => { an = true; v.trigger('stateChange', h.Video.PLAYING); }; v.pause = () => { an = false; v.trigger('stateChange', h.Video.PAUSED); };
      w.setInterval(() => { if (an) t += 0.1; }, 100); w.kurslabFilm = { zu(z) { v.pause(); f.seek(z); }, los() { f.play(); }, stand: () => ({ zeit: t, an }) }; return true;
    });
    soll(da, 'Der Film ist nicht bereit'); const f = await (await el.elementHandle()).ownerFrame(), teile = [];
    for (const x of stopps) {
      const name = ohne(x.label ?? x.action.library); await f.evaluate(z => window.kurslabFilm.zu(z), Math.max(0, x.duration.from - 1.5)); await warte(p, 300); await f.evaluate(() => window.kurslabFilm.los()); await warte(p, 2600);
      const kasten = el.locator('.h5p-interaction.h5p-poster:visible').last(), s = await f.evaluate(() => window.kurslabFilm.stand()); soll(await kasten.count() > 0, `«${name}» erscheint nicht bei ${x.duration.from} Sekunden`);
      const [kb, el0] = [await kasten.boundingBox(), await el.locator('.h5p-video-wrapper').first().boundingBox()];
      if (['H5P.Text', 'H5P.Table', 'H5P.Image'].includes(x.action.library.split(' ')[0])) { soll(kb.width <= el0.width * 0.36 && kb.height <= el0.height * 0.76, `«${name}» deckt zu viel vom Bild ab`); if (x.pause) { soll(!s.an, `Der Film hält bei «${name}» nicht an`); continue; } }
      if (!x.pause) { soll(s.an, `«${name}» hält den Film an`); continue; }
      soll(!s.an && Math.abs(s.zeit - x.duration.from) < 1.5, `Der Film hält bei «${name}» nicht an`);
      const zuKlein = await kasten.evaluate(k => k.scrollWidth > k.clientWidth + 2); soll(!zuKlein, `«${name}» ist breiter als das Bild`); if (/DragQuestion/.test(x.action.library)) soll(await kasten.evaluate(k => [...k.querySelectorAll('.h5p-dropzone')].every(z => z.getBoundingClientRect().bottom <= k.getBoundingClientRect().bottom + 2)), `«${name}» ist zu hoch für das Bild, weniger Wörter nehmen`);
      await SPIELER[x.action.library.split(' ')[0]](kasten, x.action, { p }); teile.push(name);
    }
    return `${halt.length} Stopps halten an und sind richtig gelöst (${teile.join(', ')}), ${stopps.length - halt.length} Einblendungen, ${iv.assets.bookmarks?.length ?? 0} Kapitelmarken. Filmzeit nachgestellt, YouTube-Player lädt`;
  },
  'H5P.Video': async (el, q, { p }) => {
    const a = q.params.sources[0].path; await warte(p, 2500);
    if (/youtu/.test(a)) { soll(p.frames().some(f => /youtube/.test(f.url())), 'YouTube-Player lädt nicht'); return 'YouTube-Player lädt, nicht abgespielt (YouTube bindet Werbeserver ein)'; }
    soll(await el.locator('video').count() > 0, 'kein Video-Element'); return 'Video-Element da, nicht abgespielt';
  },
};

export async function spielen({ standalone, scorm, quelle, bilder, breite = 1000, vorbereiten, adresse }) {
  const befunde = [], melde = (ok, text) => befunde.push({ ok, text }), fremd = new Set();
  mkdirSync(bilder, { recursive: true });
  const tmp = scorm ? mkdtempSync(join(tmpdir(), 'h5p-scorm-probe-')) : null; let srv, b, lms = null;
  try {
    if (scorm) { await entpacken(scorm, join(tmp, 'sco')); copyFileSync(join(WURZEL, 'werkzeuge', 'scorm-probe.html'), join(tmp, 'index.html')); srv = await server(tmp); }
    else if (!adresse) srv = await server(standalone.ordner);
    const url = adresse ?? (scorm ? srv.adresse : `${srv.adresse}?src=${standalone.h5p}&lang=de`);
    const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']; // Mikrofon aus der Dose
    b = await browserStarten({ args });
    const p = await b.newPage({ permissions: ['microphone'], viewport: { width: scorm ? breite + 380 : breite, height: 1000 }, acceptDownloads: true, locale: 'de-CH' });
    p.setDefaultTimeout(10000); await vorbereiten?.(p);
    p.on('pageerror', e => { if (!/https?:\/\/(?!127\.0\.0\.1)/.test(e.stack ?? '')) melde(false, 'Skriptfehler: ' + e.message.split('\n')[0]); });
    p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(new URL(url).origin) && !/favicon/.test(r.url())) melde(false, `${r.status()}: ${r.url()}`); });
    p.on('request', r => { try { const h = new URL(r.url()); if (/^http/.test(h.protocol) && h.origin !== new URL(url).origin) fremd.add(h.host); } catch { /* data: */ } });
    await p.goto(url);
    const buch = async () => { for (let i = 0; i < 80; i++) { for (const x of p.frames()) if (await x.locator('.h5p-interactive-book').count().catch(() => 0)) return x; await warte(p, 500); } throw new Error('Das Buch ist nicht geladen.'); };
    const f = await buch(); await warte(p, 1200);
    if (quelle.params.showCoverPage) { await p.screenshot({ path: join(bilder, '0-titel.png') }); await f.locator('button.h5p-theme-book').click(); await warte(p, 1200); }
    const kapitel = quelle.params.chapters;
    for (const [i, k] of kapitel.entries()) {
      const t = k.metadata.title, kurz = `${i + 1}-${t.toLowerCase().replace(/[^a-zäöü0-9]+/g, '-')}`;
      await f.evaluate(i => document.querySelectorAll('.h5p-interactive-book-navigation-chapter-button')[i].click(), i); await warte(p, 1500);
      const teile = f.locator('.h5p-interactive-book-chapter').nth(i).locator('.h5p-column-content');
      await p.screenshot({ path: join(bilder, `${kurz}.png`), fullPage: true });
      if (await teile.count() !== k.params.content.length) { melde(false, `${t}: ${await teile.count()} statt ${k.params.content.length} Bausteine sichtbar`); continue; }
      for (const [j, c] of k.params.content.entries()) {
        const q = c.content, lib = q.library.split(' ')[0], s = SPIELER[lib];
        if (!s) { befunde.push({ ok: null, text: `${t}: ${lib} nicht durchgespielt (kein Spieler)` }); continue; }
        try { await teile.nth(j).scrollIntoViewIfNeeded(); const r = await s(teile.nth(j), q, { p, f, dateien: bilder, name: `${kurz}-${j + 1}` }); if (r) melde(true, `${t}: ${lib.slice(4)}: ${r}`); } catch (e) { melde(false, `${t}: ${lib.slice(4)}: ${e.message.split('\n').slice(0, 2).join(' ')}`); }
      }
      await p.screenshot({ path: join(bilder, `${kurz}-geloest.png`), fullPage: true });
    }
    if (scorm) {
      const stand = async () => { const l = await p.evaluate(() => ({ ...window.scormProbe })); return { punkte: l['cmi.core.score.raw'], status: l['cmi.core.lesson_status'], zeichen: (l['cmi.suspend_data'] ?? '').length, abgelehnt: await p.evaluate(() => window.scormAbgelehnt ?? 0) }; };
      lms = await stand();
      // «Report absenden» am Schluss darf den Zwischenstand nicht verschlechtern
      const ab = f.locator('.h5p-interactive-book-summary-submit:visible, .h5p-interactive-book-summary-container .h5p-theme-submit:visible, .h5p-interactive-book-summary-buttons button:visible').first();
      await f.evaluate(() => document.querySelector('.h5p-interactive-book-navigation-summary-button button')?.click()); await warte(p, 1500);
      await p.screenshot({ path: join(bilder, 'schluss.png'), fullPage: true });
      if (await ab.count()) { await ab.click(); await warte(p, 1500); lms.bericht = await stand(); }
      // Neustart wie im LMS: Sind geschriebene Texte noch da?
      const felder = kapitel.flatMap(k => k.params.content).some(c => /Essay|DocumentationTool/.test(c.content.library));
      if (felder) {
        await warte(p, 6000); // H5P speichert einige Sekunden nach der letzten Eingabe
        await p.click('#neu'); await warte(p, 2500); const g = await buch(); await warte(p, 2500);
        lms.texte = lms.felder = 0;
        for (const [i, k] of kapitel.entries()) {
          if (!k.params.content.some(c => /Essay|DocumentationTool/.test(c.content.library))) continue;
          await g.evaluate(i => document.querySelectorAll('.h5p-interactive-book-navigation-chapter-button')[i].click(), i); await warte(p, 1200);
          const w = await g.locator('.h5p-interactive-book-chapter').nth(i).locator('textarea').evaluateAll(l => l.map(t => t.value.trim().length));
          lms.felder += w.length; lms.texte += w.filter(Boolean).length; await p.screenshot({ path: join(bilder, `neustart-${i + 1}.png`), fullPage: true });
        }
        lms.neustart = await stand();
      }
    }
  } catch (e) { melde(false, 'Abbruch: ' + e.message.split('\n')[0]); }
  finally { await b?.close(); srv?.zu(); if (tmp) rmSync(tmp, { recursive: true, force: true }); }
  return { ok: befunde.every(x => x.ok !== false), befunde, lms, fremd: [...fremd].sort() };
}
