// Prüft das Selbsthosten: die Standalone-Seite unter einem Unterpfad auf einer eigenen Adresse, eingebettet auf einer
// zweiten Adresse (anderer Ursprung), mit den Kopfzeilen aus _headers. Mit `adresse` läuft dieselbe Prüfung gegen einen echten Server.
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launch } from '@missing-elements/h5p-verify';
import { server } from './spielen.mjs';

function kopfzeilen(ordner) {
  const d = join(ordner, '_headers'); if (!existsSync(d)) return {};
  const aus = {}; let gilt = false;
  for (const z of readFileSync(d, 'utf8').split(/\r?\n/)) {
    if (/^\S/.test(z)) gilt = z.trim() === '/*'; else if (gilt && z.includes(':')) aus[z.slice(0, z.indexOf(':')).trim()] = z.slice(z.indexOf(':') + 1).trim();
  }
  return aus;
}
const groesse = o => readdirSync(o, { recursive: true }).reduce((s, d) => { const x = statSync(join(o, d)); return s + (x.isFile() ? x.size : 0); }, 0);

export async function hostingPruefen({ ordner, h5p, adresse, bild }) {
  const befunde = [], melde = (ok, text) => befunde.push({ ok, text }), fremd = new Set();
  const tmp = mkdtempSync(join(tmpdir(), 'h5p-hosting-')); let player, eltern, b;
  try {
    if (!adresse) {
      const kopf = kopfzeilen(ordner); melde(!!kopf['Content-Security-Policy'], 'Kopfzeilen aus _headers angewendet (Content-Security-Policy)');
      player = await server(ordner, { pfad: '/lernen/einheit/', kopf });
    }
    const basis = adresse ? adresse.replace(/[?#].*$/, '').replace(/[^/]*$/, '') : player.adresse, src = adresse ?? `${basis}?src=${h5p}&lang=de`;
    writeFileSync(join(tmp, 'index.html'), `<!doctype html><html lang="de"><meta charset="utf-8"><title>Fremde Seite</title><h1>Seite, die einbettet</h1><iframe src="${src.replace(/&/g, '&amp;')}" title="Einheit" allow="fullscreen" style="width:100%;border:0"></iframe><script src="${basis}resizer.js"></script></html>`);
    eltern = await server(tmp); const eigene = new Set([new URL(basis).origin, new URL(eltern.adresse).origin]);
    b = await launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } }), p = await ctx.newPage();
    p.on('response', r => { if (r.status() >= 400 && eigene.has(new URL(r.url()).origin) && !/favicon/.test(r.url())) melde(false, `${r.status()}: ${r.url()}`); });
    p.on('request', r => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && !eigene.has(u.origin)) fremd.add(u.host); });
    p.on('console', m => { if (m.type() === 'error' && /Content Security Policy|Refused/.test(m.text()) ) melde(false, 'Gesperrt: ' + m.text().slice(0, 200)); });
    await p.goto(eltern.adresse);
    const finde = async () => { for (let i = 0; i < 80; i++) { for (const x of p.frames()) if (await x.locator('.h5p-content .h5p-container, .h5p-content.h5p-initialized, .h5p-interactive-book').count().catch(() => 0)) return x; await p.waitForTimeout(500); } return null; };
    const t0 = Date.now(); let f = await finde(); melde(!!f, f ? `lädt eingebettet auf einer fremden Seite, unter einem Unterpfad (${((Date.now() - t0) / 1000).toFixed(1)} s)` : 'lädt eingebettet nicht');
    if (f) {
      await p.waitForTimeout(2000); const h = await p.locator('iframe').evaluate(e => e.getBoundingClientRect().height); melde(h > 200, `Rahmenhöhe passt sich an (${Math.round(h)} px)`);
      if (bild) await p.screenshot({ path: bild, fullPage: true });
      const knoepfe = f.locator('.h5p-interactive-book-navigation-chapter-button');
      if (await knoepfe.count() > 1) {
        await f.evaluate(() => { const d = document.querySelector('button.h5p-theme-book'); d?.click(); }); await p.waitForTimeout(800);
        await f.evaluate(() => document.querySelectorAll('.h5p-interactive-book-navigation-chapter-button')[1].click()); await p.waitForTimeout(1200);
        const aktiv = () => f.evaluate(() => [...document.querySelectorAll('.h5p-interactive-book-chapter')].findIndex(e => e.offsetParent !== null));
        const vor = await aktiv(); await p.reload(); f = await finde(); await p.waitForTimeout(2000); const nach = f ? await aktiv() : null;
        befunde.push({ ok: null, text: vor === nach && vor > 0 ? 'Lernstand bleibt nach dem Neuladen erhalten' : 'Lernstand geht beim Neuladen verloren: Wer später weiterarbeiten soll, braucht OLAT, Moodle oder Lumi' });
      }
    }
    if (!adresse) befunde.push({ ok: null, text: `Ordner: ${(groesse(ordner) / 1e6).toFixed(0)} MB, davon Einheit ${(statSync(join(ordner, h5p)).size / 1e6).toFixed(1)} MB` });
    else melde(adresse.startsWith('https://') || /^http:\/\/(127\.0\.0\.1|localhost)/.test(adresse), 'Adresse läuft über https');
  } catch (e) { melde(false, 'Abbruch: ' + e.message.split('\n')[0]); }
  finally { await b?.close(); player?.zu(); eltern?.zu(); rmSync(tmp, { recursive: true, force: true }); }
  return { ok: befunde.every(x => x.ok !== false), befunde, fremd: [...fremd].sort() };
}
