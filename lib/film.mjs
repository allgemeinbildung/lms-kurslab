// Angaben zu einem Film, bevor er in eine Einheit kommt: Gibt es ihn, darf man ihn einbetten, wie lang ist er, welche Kapitel hat er, was wird gesagt?
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { filmplan, kapitelAus, uhr } from './filmplan.mjs';
import { srgUrn, youtube } from './links.mjs';

const holen = async (adresse, abruf) => { try { return await abruf(adresse, { signal: AbortSignal.timeout(20000) }); } catch (x) { throw new Error(`${new URL(adresse).host} ist nicht erreichbar (${x.message}).`); } };
// VTT → Zeilen «[1:05] Text». Automatische Untertitel wiederholen jeweils die letzte Zeile, das fällt weg.
export function untertitel(vtt) {
  const aus = []; let zeit = 0, letzte = [];
  for (const z of vtt.split(/\r?\n/)) {
    const m = /^(?:(\d+):)?(\d+):(\d+)[.,]\d+\s+-->/.exec(z); if (m) { zeit = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]); continue; }
    const t = z.replace(/<[^>]+>/g, '').trim(); if (!t || letzte.includes(t) || /^(WEBVTT|NOTE|STYLE|REGION|Kind:|Language:|X-TIMESTAMP|\d+$)/.test(t)) continue;
    letzte = [letzte.at(-1), t]; aus.push([zeit, t]);
  }
  const teile = []; for (const [s, t] of aus) { if (!teile.length || s - teile.at(-1)[0] >= 10) teile.push([s, t]); else teile.at(-1)[1] += ` ${t}`; }
  return teile.map(([s, t]) => `[${uhr(s)}] ${t}`).join('\n');
}

// Länge und Kapitel stehen auf der öffentlichen Seite des Films. Ändert YouTube sie, fehlen nur diese Angaben.
async function seiteLesen(yt, abruf) {
  try {
    const r = await abruf(`${yt}&hl=de`, { headers: { 'accept-language': 'de', cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(20000) }), t = r.ok ? await r.text() : '';
    const ende = Number(/"lengthSeconds":"(\d+)"/.exec(t)?.[1]) || null, beschrieb = /"shortDescription":("(?:[^"\\]|\\.)*")/.exec(t)?.[1];
    return { ende, kapitel: beschrieb ? kapitelAus(JSON.parse(beschrieb), ende ?? Infinity) : [] };
  } catch { return { ende: null, kapitel: [] }; }
}
// Hat die Lehrperson das Programm yt-dlp installiert, holt es die Untertitel; sonst null, und sie fügt das Transkript selbst ein.
export async function mitYtdlp(yt) {
  const o = mkdtempSync(join(tmpdir(), 'kurslab-film-'));
  const lauf = sprachen => new Promise(ok => execFile('yt-dlp', ['--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', sprachen, '--sub-format', 'vtt', '--no-playlist', '-o', join(o, 'film'), '--', yt], { timeout: 45000, windowsHide: true }, () => ok(readdirSync(o).find(d => d.endsWith('.vtt')))));
  try { const d = await lauf('.*-orig') ?? await lauf('de,de-CH,fr,it,en'); return d ? untertitel(readFileSync(join(o, d), 'utf8')) : null; } finally { rmSync(o, { recursive: true, force: true }); }
}

export async function filmAngaben(adresse, { abruf = fetch, transkript = mitYtdlp } = {}) {
  const yt = youtube(adresse), urn = /^urn:[a-z]+:(video|audio):[\w-]+$/.test(adresse) ? adresse : srgUrn(adresse);
  if (yt) {
    const r = await holen(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(yt)}`, abruf);
    if ([401, 403].includes(r.status)) throw new Error('Dieser Film lässt sich nicht einbetten (vom Kanal gesperrt oder privat). Einen anderen wählen.');
    if (!r.ok) throw new Error('Diesen Film gibt es auf YouTube nicht (mehr).');
    const d = await r.json(), [{ ende, kapitel }, text] = await Promise.all([seiteLesen(yt, abruf), transkript(yt).catch(() => null)]);
    return { titel: d.title, von: d.author_name, dauer: ende ? uhr(ende) : null, eintrag: `adresse: "${yt}"`, text, kapitel, plan: ende ? filmplan(ende, kapitel) : null, interaktiv: true,
      hinweis: text ? 'Das Transkript ist automatisch erstellt: Namen, Zahlen und Mundart prüfen. Es ist Arbeitsmaterial und gehört nicht in die Einheit.'
        : 'Der Inhalt ist von hier aus nicht lesbar. Für Fragen zum Film die Lehrperson um das Transkript mit Zeiten bitten (auf YouTube unter dem Film: «Mehr» → «Transkript anzeigen», alles markieren und in den Chat kopieren). Nichts erfinden.' };
  }
  if (!urn) throw new Error('Das ist kein Link zu einem Film auf YouTube oder zu einem einzelnen Beitrag von SRF, RTS, RSI, RTR. Dort den Beitrag öffnen und «Teilen» → Link kopieren.');
  const r = await holen(`https://il.srgssr.ch/integrationlayer/2.1/mediaComposition/byUrn/${urn}.json?onlyChapters=true`, abruf); if (!r.ok) throw new Error('Diesen Beitrag gibt es bei der SRG nicht (mehr).');
  const d = await r.json(), c = d.chapterList?.find(c => c.urn === urn) ?? (d.chapterList?.length === 1 ? d.chapterList[0] : null), mp3 = c?.resourceList?.map(r => r.url).find(a => /^https:.*\.mp3/.test(a))?.replace(/\?.*$/, ''); if (!c) throw new Error('Diesen Beitrag gibt es bei der SRG nicht (mehr).');
  if (/:audio:/.test(urn) && !mp3) throw new Error('Dieser Hörbeitrag hat keine mp3-Datei zum Einbetten.');
  if (c.blockReason) throw new Error(`Dieser Beitrag ist gesperrt (${c.blockReason}).`);
  const u = c.subtitleList?.find(s => s.format === 'VTT'), v = u ? await holen(u.url, abruf) : null, text = v?.ok ? untertitel(await v.text()) : null;
  return { titel: c.title, von: d.show?.title ?? d.episode?.title ?? 'SRG', datum: c.date?.slice(0, 10), dauer: c.duration ? uhr(c.duration / 1000) : null, eintrag: /:audio:/.test(urn) ? `mp3: ${mp3}, urn: ${urn}` : `urn: ${urn}`, hoeren: /:audio:/.test(urn), beschrieb: c.lead ?? c.description ?? null, text,
    hinweis: text ? 'Die Untertitel sind Arbeitsmaterial für Fragen: nicht in die Einheit übernehmen.' : 'Dieser Beitrag hat keine Untertitel. Für Fragen dazu die Lehrperson um ein Transkript oder den Inhalt bitten, nichts erfinden.' };
}
