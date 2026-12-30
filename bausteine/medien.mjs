// Fremde Beiträge und eingebettete Seiten. Das Video oder die mp3 bleibt beim Anbieter.
import { absatz, knoten, text } from '../lib/knoten.mjs';
import { srgUrn, youtube } from '../lib/links.mjs';

const SRF = 'https://www.srf.ch/play/embed?urn=';
const rahmen = (titel, url, hoehe) => knoten('H5P.IFrameEmbed', titel, { source: url, width: '800', height: String(hoehe), resizeSupported: true, minWidth: '300' });

export const video = {
  zweck: 'Film: Link zu YouTube oder zu einem Beitrag in Play SRF (auch RTS, RSI, RTR)',
  typen: ['H5P.IFrameEmbed', 'H5P.Video'], punkte: 'keine', netz: 'srf.ch oder youtube.com',
  felder: { titel: 'Titel des Films', adresse: 'der Link, wie ihn die Lehrperson kopiert: YouTube oder Play SRF', urn: 'statt adresse: urn:srf:video:…' },
  pflicht: ['titel'],
  beispiel: { titel: 'Beitrag', urn: 'urn:srf:video:2446c88f-b509-45cd-b64a-dff887f3e9c6' },
  fehler: b => (!b.urn === !b.adresse ? ['braucht genau eines von «urn» und «adresse»'] : /:audio:/.test(b.urn ?? srgUrn(b.adresse) ?? '') ? ['Das ist ein Hörbeitrag, dafür den Baustein «audio» nehmen'] : srgUrn(b.adresse) === '' ? ['Dieser Link führt nicht direkt zu einem Film. Den Beitrag in Play SRF öffnen und dort «Teilen» → Link kopieren'] : /youtu/.test(b.adresse ?? '') && !youtube(b.adresse) ? ['Dieser YouTube-Link führt nicht zu einem einzelnen Film (Kanal oder Playlist?)'] : []),
  bauen: ({ ...b }) => ((b.urn ??= srgUrn(b.adresse) || undefined), !b.urn
    ? knoten('H5P.Video', b.titel, { sources: [{ path: youtube(b.adresse) ?? b.adresse }] })
    : [rahmen(b.titel, SRF + b.urn, 450),
      text(`<p>Erscheint «Ihr Webbrowser wird nicht unterstützt», laden Sie die Seite neu. Sie können das Video auch <a href="${SRF}${b.urn}" target="_blank">direkt bei SRF</a> öffnen.</p>`, 'Link zum Video')]),
};

export const audio = {
  zweck: 'Hörbeitrag, von der Adresse des Anbieters abgespielt',
  typen: ['H5P.Audio'], punkte: 'keine', netz: 'Adresse der mp3',
  felder: { titel: 'Titel, Sendung, Datum', mp3: 'https-Adresse der mp3', urn: 'urn:srf:audio:… (Quelle und Ausweich-Link)', quelle: 'statt urn: Webseite des Beitrags', autor: 'Rechteinhaber, Standard SRF' },
  pflicht: ['titel', 'mp3'],
  beispiel: { titel: 'Titel des Beitrags, Rendez-vous vom 15.07.2026', mp3: 'https://download-media.srf.ch/world/audio/…', urn: 'urn:srf:audio:…' },
  fehler: b => (!b.urn && !b.quelle ? ['braucht «urn» oder «quelle» für den Nachweis'] : []),
  bauen: b => {
    const seite = b.quelle ?? SRF + b.urn, wer = b.autor ?? 'SRF';
    return [knoten('H5P.Audio', b.titel, { files: [{ path: b.mp3, copyright: { license: 'C', title: b.titel, author: wer, source: seite } }], playerMode: 'full', fitToWrapper: true }),
      text(`<p>Kein Ton? Öffnen Sie den Beitrag <a href="${seite}" target="_blank">direkt bei ${wer}</a>.</p>`, 'Link zum Beitrag')];
  },
};

export const einbetten = {
  zweck: 'Eigene Webseite im Rahmen (Umfrage, Spiel). Punkte kommen nicht ins LMS.',
  typen: ['H5P.IFrameEmbed'], punkte: 'keine', netz: 'die eingebettete Adresse',
  felder: { titel: 'Titel', adresse: 'https-Adresse', hoehe: 'Pixel, Standard 600' },
  pflicht: ['titel', 'adresse'],
  beispiel: { titel: 'Umfrage', adresse: 'https://example.org/umfrage', hoehe: 760 },
  bauen: b => rahmen(b.titel, b.adresse, b.hoehe ?? 600),
};

export const bild = {
  zweck: 'Ein Bild oder Schema, ganz gezeigt. Eigene Grafiken am besten als SVG zeichnen',
  typen: ['H5P.Image', 'H5P.AdvancedText'], punkte: 'keine',
  felder: { titel: 'Titel (nicht sichtbar)', bild: 'Bilddatei (jpg, png oder svg) neben der Einheit; ein SVG wird beim Bau zu einem scharfen PNG, weil H5P kein SVG annimmt', alt: 'Was zeigt das Bild? (für Screenreader, mit den wichtigen Zahlen)', legende: 'Text unter dem Bild', lizenz: 'CC BY, CC BY-SA, CC0 …; statt der Felder geht <bild>.json', urheber: 'wer das Bild gemacht hat', quelle: 'Adresse oder «eigene Darstellung»' },
  pflicht: ['bild', 'alt'],
  beispiel: { titel: 'Schema', bild: 'medien/schema.svg', alt: 'Balken mit drei Teilen: 300 Franken, 170 Franken und 1530 Franken', legende: 'So teilt sich die Rechnung auf.', lizenz: 'CC BY-SA 4.0', urheber: 'Vorname Name', quelle: 'eigene Darstellung' },
  bauen: (b, ctx) => [knoten('H5P.Image', b.titel ?? 'Bild', { file: ctx.vollbild({ name: b.titel ?? b.alt, ...b }), alt: b.alt }), ...(b.legende ? [text(absatz(b.legende), 'Legende')] : [])],
};

export const bildpunkte = {
  zweck: 'Bild mit nummerierten Punkten, die beim Anklicken einen Text zeigen',
  typen: ['H5P.ImageHotspots', 'H5P.Text'], punkte: 'keine',
  felder: { titel: 'Titel (nicht sichtbar)', bild: 'Bilddatei (jpg, png oder svg); Lizenz aus <bild>.json oder { lizenz, urheber, quelle }', alt: 'Was ist auf dem Bild? (für Screenreader)', punkte: 'Liste aus { titel, text, ort: [x, y] }; Anteil 0 bis 1 von links und von oben', lizenz: 'wie bei «bild»', urheber: 'wie bei «bild»', quelle: 'wie bei «bild»' },
  pflicht: ['bild', 'alt', 'punkte'],
  beispiel: { titel: 'Hangrutsch', bild: 'medien/niscemi.jpg', alt: 'Luftbild einer Stadt über einem abgebrochenen Hang', punkte: [{ titel: 'Abbruchkante', text: 'Hier ist der Hang abgebrochen.', ort: [0.5, 0.41] }] },
  fehler: b => b.punkte.flatMap((p, i) => (p.titel && p.text && p.ort?.length === 2 && p.ort.every(z => typeof z === 'number' && z >= 0 && z <= 1) ? [] : [`Punkt ${i + 1}: braucht «titel», «text» und «ort» mit zwei Zahlen von 0 bis 1`])),
  bauen: (b, ctx) => knoten('H5P.ImageHotspots', b.titel ?? 'Bild mit Punkten', {
    image: ctx.vollbild({ name: b.titel ?? b.alt, ...b }), backgroundImageAltText: b.alt, globalIconType: 'numbers', globalColor: ctx.profil.farbe,
    hotspots: b.punkte.map(p => ({ position: { x: p.ort[0] * 100, y: p.ort[1] * 100 }, header: p.titel, content: [{ library: 'H5P.Text', metadata: { title: p.titel }, params: { text: absatz(p.text) } }] })),
  }),
};

const DATUM = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const komma = d => String(d).split('-').map(Number).join(',');
export const zeitstrahl = {
  zweck: 'Ereignisse auf einem Zeitstrahl, der Reihe nach zum Durchklicken. Pfeile sind mit der Tabulatortaste nicht erreichbar: nichts Wichtiges nur hier zeigen',
  typen: ['H5P.Timeline'], punkte: 'keine', einmalig: true,
  felder: { titel: 'Titel auf der ersten Seite', text: 'Einleitung auf der ersten Seite', ereignisse: 'Liste aus { wann, bis, titel, text }; Datum als 2026, 2026-07 oder 2026-07-15', hoehe: 'Pixel, Standard 500' },
  pflicht: ['titel', 'ereignisse'],
  beispiel: { titel: 'Das Jahr 2026', text: 'Klicken Sie sich durch die Ereignisse.', ereignisse: [{ wann: '2026-01-26', titel: 'Hangrutsch in Niscemi', text: 'In Sizilien bricht ein Hang ab.' }] },
  fehler: b => b.ereignisse.flatMap((e, i) => (e.titel && DATUM.test(e.wann) && (e.bis === undefined || DATUM.test(e.bis)) ? [] : [`Ereignis ${i + 1}: braucht «titel» und «wann» (2026, 2026-07 oder 2026-07-15), «bis» in derselben Form`])),
  bauen: b => knoten('H5P.Timeline', b.titel, { timeline: {
    headline: b.titel, text: absatz(b.text ?? 'Klicken Sie sich durch die Ereignisse.'), language: 'de', height: b.hoehe ?? 500,
    // «asset» muss da sein, auch leer: timeline.js liest asset.thumbnail ohne Prüfung.
    date: b.ereignisse.map(e => ({ startDate: komma(e.wann), ...(e.bis ? { endDate: komma(e.bis) } : {}), headline: e.titel, ...(e.text ? { text: absatz(e.text) } : {}), asset: {} })),
  } }),
};
