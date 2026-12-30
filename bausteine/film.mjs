// Interaktiver Film: YouTube mit Fragen, die den Film anhalten, Einblendungen, Kapitelmarken und Zusammenfassung am Schluss.
// Die Aufgaben entstehen aus denselben Bausteinen wie sonst (fragenset, lueckentext, markieren, zusammenfassung).
import { frageFehler, frageKnoten, knoten } from '../lib/knoten.mjs';
import { youtube } from '../lib/links.mjs';
import { ABSTAND, filmplan, sekunden, uhr } from '../lib/filmplan.mjs';
import { lueckentext, markieren, zuordnen, zusammenfassung } from './fragen.mjs';

// «kurzfragen» fehlt mit Absicht: Ihre Punkte kommen aus dem Film nicht einzeln beim LMS an.
const AUFGABEN = { lueckentext, markieren, zuordnen };
// Einblendungen stehen am linken Rand: höchstens ein Viertel der Breite und drei Viertel der Höhe, damit das Bild frei bleibt.
// Der Film misst in H5P 40 mal 22.5 Einheiten; in ein Viertel passen rund 17 Zeichen pro Zeile.
const RAND = { x: 1, y: 4, width: 10 }, ZEILE = 17, HOECHSTENS = 160;
const nackt = t => String(t ?? '').replace(/<[^>]+>|\*/g, '');
const betont = t => String(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
const hoehe = t => { let zeilen = 0; for (const a of nackt(String(t).replace(/<br\s*\/?>/g, '\n')).split('\n')) { let n = 0; zeilen++; for (const w of a.split(/\s+/)) { if (n && n + w.length + 1 > ZEILE) { zeilen++; n = 0; } n += w.length + (n ? 1 : 0); } } return Math.min(16.8, 2.2 + zeilen * 1.35); };
const sicher = t => betont(String(t).replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;'));
const tabelle = z => `<table class="h5p-table"><thead><tr>${z[0].map(x => `<th>${sicher(x)}</th>`).join('')}</tr></thead><tbody>${z.slice(1).map(r => `<tr>${r.map(x => `<td>${sicher(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const zeitfehler = (w, name, ende) => { const s = sekunden(w); return s === null ? [`${name}: Die Zeit «${w}» braucht die Form 1:05`] : s >= ende ? [`${name}: ${uhr(s)} liegt nach dem Schluss des Films`] : []; };
const inhalt = ({ zeit, zurueck, art, ...b }) => b;

export const interaktivfilm = {
  zweck: 'YouTube-Film, der für Fragen anhält, mit Kapitelmarken und Zusammenfassung am Schluss. Nur YouTube, SRF geht nicht (dafür «video» und ein «fragenset» darunter)',
  typen: ['H5P.InteractiveVideo', 'H5P.MultiChoice', 'H5P.TrueFalse', 'H5P.DragText', 'H5P.MarkTheWords', 'H5P.DragQuestion', 'H5P.GoToQuestion', 'H5P.Summary', 'H5P.Text', 'H5P.Table', 'H5P.Image'], vorgabe: 'interaktiver-film', punkte: '1 pro Frage, Lücke, Wort und Satz der Zusammenfassung', netz: 'youtube.com',
  felder: {
    titel: 'Titel des Films', adresse: 'Link zu YouTube', dauer: 'Länge des Films, z. B. "3:52" (aus kurslab_film_ansehen)',
    stopps: 'Hier hält der Film an. Regel: ein Stopp alle 60 bis 90 Sekunden, am Ende eines Gedankens. Liste aus { zeit: "1:05", … } mit einer Frage wie bei «fragenset» { titel, frage, richtig, warum, falsch: [2], korrektur } oder { titel, aussage, wahr, erklaerung }, oder mit { art: lueckentext | markieren | zuordnen, … } und den Feldern jenes Bausteins (kurz halten). Ohne Punkte: { zeit, art: sprung, frage, wahl: [{ text, zeit }] } lässt wählen, wo es weitergeht. Dazu möglich: zurueck: "0:47" bietet bei falscher Antwort den Sprung zu dieser Stelle an',
    zusammenfassung: 'erscheint kurz vor Schluss. Regel: ein Satz pro Minute Film. Liste aus { richtig, falsch: [2 Sätze], tipp }',
    kapitelmarken: 'zum Springen: Liste aus { zeit, titel }. Hat der Film auf YouTube schon Kapitel, diese nehmen und die Titel kürzen',
    einblendungen: 'am linken Rand, sparsam: Liste aus { zeit, bis, … } mit genau einem Inhalt: text (höchstens 160 Zeichen; **fett** für den Begriff, *kursiv* für Beispiel oder Fremdwort, <br> für eine neue Zeile) · text mit link: "https://…" · tabelle: [[Kopf, Kopf], [Zelle, Zelle]] · bild mit alt, lizenz, urheber wie beim Baustein «bild». anhalten: true hält den Film an, bis die Lernenden weiterklicken',
    vorspulen: 'false: Lernende können nicht vorspulen (Standard: sie können)',
  },
  pflicht: ['titel', 'adresse', 'dauer', 'stopps'],
  beispiel: {
    titel: 'Franchise und Selbstbehalt', adresse: 'https://www.youtube.com/watch?v=lxWjbf3eb74', dauer: '3:52',
    kapitelmarken: [{ zeit: '0:47', titel: 'Franchise' }],
    stopps: [{ zeit: '1:28', titel: 'Franchise', frage: 'Was ist die Franchise?', richtig: 'Der Betrag, den Sie pro Jahr zuerst selbst zahlen', warum: 'Danach kommt der Selbstbehalt.', falsch: ['Der Betrag, den Sie jeden Monat zahlen', 'Der Betrag, den die Krankenkasse zurückzahlt'], korrektur: 'Die Franchise zahlen Sie pro Jahr zuerst selbst.', zurueck: '0:47' }],
    zusammenfassung: [{ richtig: 'Die ersten Kosten im Jahr zahlen Sie selbst.', falsch: ['Die ersten Kosten im Jahr zahlt die Krankenkasse.', 'Die ersten Kosten im Jahr zahlt der Betrieb.'], tipp: 'Wer zahlt zuerst?' }],
    einblendungen: [{ zeit: '1:10', bis: '1:18', text: '**Franchise**<br>300 bis 2500 Franken *pro Jahr*' }],
  },
  fehler: b => {
    const ende = sekunden(b.dauer), f = []; if (!youtube(b.adresse)) f.push('«adresse» braucht den Link zu einem einzelnen Film auf YouTube. SRF-Filme laufen nur im Player von SRF: dafür «video» nehmen');
    if (!ende) return [...f, '«dauer» braucht die Form "3:52"'];
    let vorher = 0;
    b.stopps.forEach((s, i) => {
      const n = `Stopp ${i + 1}`, z = zeitfehler(s.zeit, n, ende), t = sekunden(s.zeit); f.push(...z);
      if (!z.length) { if (t < 5) f.push(`${n}: Vor 0:05 ist noch nichts zu sehen`); if (i && t - vorher < ABSTAND.kleinster) f.push(`${n}: Nur ${t - vorher} Sekunden nach dem letzten Stopp; mindestens ${ABSTAND.kleinster}`); vorher = t; }
      if (s.art === 'sprung') { f.push(...(s.frage ? [] : [`${n}: «frage» fehlt`]), ...(s.wahl?.length >= 2 && s.wahl.every(w => w.text) ? s.wahl.flatMap(w => zeitfehler(w.zeit, `${n}, wahl`, ende)) : [`${n}: «wahl» braucht mindestens zweimal { text, zeit }`])); return; }
      if (s.art === undefined) f.push(...frageFehler(s, n)); else if (!AUFGABEN[s.art]) f.push(`${n}: «${s.art}» geht im Film nicht, nur Fragen, ${Object.keys(AUFGABEN).join(', ')} und sprung. Grössere Aufgaben unter den Film stellen`);
      else f.push(...AUFGABEN[s.art].pflicht.filter(k => !s[k]).map(k => `${n}: «${k}» fehlt`), ...(AUFGABEN[s.art].pflicht.every(k => s[k]) ? AUFGABEN[s.art].fehler(s).map(t => `${n}: ${t}`) : []));
      if (s.zurueck !== undefined) { const r = zeitfehler(s.zurueck, `${n}, zurueck`, ende); f.push(...(r.length || sekunden(s.zurueck) < t ? r : [`${n}: «zurueck» muss vor dem Stopp liegen`])); }
    });
    (b.kapitelmarken ?? []).forEach((k, i) => f.push(...zeitfehler(k.zeit, `Kapitelmarke ${i + 1}`, ende), ...(k.titel ? [] : [`Kapitelmarke ${i + 1}: «titel» fehlt`])));
    (b.einblendungen ?? []).forEach((x, i) => {
      const n = `Einblendung ${i + 1}`, von = sekunden(x.zeit), bis = x.bis === undefined ? null : sekunden(x.bis); f.push(...zeitfehler(x.zeit, n, ende), ...(x.bis === undefined ? [] : zeitfehler(x.bis, n, ende + 1)));
      if (['text', 'tabelle', 'bild'].filter(k => x[k] !== undefined && x[k] !== '').length !== 1) f.push(`${n}: braucht genau eines von «text», «tabelle» und «bild»`);
      if (nackt(x.text).length > HOECHSTENS) f.push(`${n}: «text» hat ${nackt(x.text).length} Zeichen, am Rand ist Platz für ${HOECHSTENS}`); if (x.bild && !x.alt) f.push(`${n}: «alt» fehlt`);
      if (x.tabelle !== undefined && !(Array.isArray(x.tabelle) && x.tabelle.length >= 2 && x.tabelle.length <= 6 && x.tabelle.every(r => Array.isArray(r) && r.length === x.tabelle[0].length && r.length >= 1 && r.length <= 3))) f.push(`${n}: «tabelle» braucht 2 bis 6 Zeilen mit gleich vielen Spalten, höchstens 3`);
      if (bis !== null && von !== null && bis <= von) f.push(`${n}: «bis» muss nach «zeit» liegen`); if (x.link !== undefined && !/^https:\/\/[^\s"<>]+$/.test(x.link)) f.push(`${n}: «link» braucht eine https-Adresse`);
    });
    return [...f, ...(b.zusammenfassung ? zusammenfassung.fehler({ gruppen: b.zusammenfassung }).map(t => t.replace('Gruppe', 'Zusammenfassung, Satz')) : [])];
  },
  bauen: (b, ctx) => {
    const ende = sekunden(b.dauer), plan = filmplan(ende), zeiten = b.stopps.map(s => sekunden(s.zeit));
    [0, ...zeiten].forEach((t, i, l) => { const n = l[i + 1] ?? ende; if (n - t > ABSTAND.groesster + 15) ctx.hinweis(`«${b.titel}»: Zwischen ${uhr(t)} und ${uhr(n)} hält der Film nicht an. Üblich ist ein Stopp alle ${ABSTAND.richtig} bis ${ABSTAND.groesster} Sekunden.`); });
    if ((b.zusammenfassung?.length ?? 0) !== plan.saetze) ctx.hinweis(`«${b.titel}»: Die Zusammenfassung hat ${b.zusammenfassung?.length ?? 0} Sätze, üblich ist einer pro Minute, hier ${plan.saetze}.`);
    const action = k => ({ library: k.library, metadata: k.metadata, params: k.params });
    const saetze = k => ({ ...action(k), params: { ...k.params, intro: '<p>Bauen Sie die Zusammenfassung: Welcher Satz passt zum Film?</p>' } });
    // «zuordnen» bringt seinen Auftrag als eigenen Text mit; im Film steht nur die Aufgabe selbst.
    const aufgabe = (s, i) => (s.art === 'sprung' ? { library: 'H5P.GoToQuestion', metadata: { title: s.titel ?? `Wahl ${i + 1}` }, params: { text: s.frage, choices: s.wahl.map(w => ({ text: w.text, goTo: sekunden(w.zeit) })) } }
      : action(s.art ? [].concat(AUFGABEN[s.art].bauen(inhalt(s), ctx)).at(-1).content : frageKnoten(inhalt(s))));
    const einblendung = x => {
      if (x.bild) return { ...RAND, width: 14, action: { library: 'H5P.Image', metadata: { title: x.alt }, params: { file: ctx.vollbild({ name: x.alt, ...x }), alt: x.alt } } };
      if (x.tabelle) return { ...RAND, width: x.tabelle[0].length > 2 ? 14 : 10, height: Math.min(16.8, 2.2 + x.tabelle.length * 1.9), action: { library: 'H5P.Table', metadata: { title: 'Tabelle' }, params: { text: tabelle(x.tabelle) } } };
      return { ...RAND, height: hoehe(x.text), action: { library: 'H5P.Text', metadata: { title: 'Einblendung' }, params: { text: x.link ? `<p><a href="${x.link}" target="_blank">${betont(x.text)}</a></p>` : `<p>${betont(x.text)}</p>` } } };
    };
    const interactions = [
      ...b.stopps.map((s, i) => ({
        duration: { from: zeiten[i], to: Math.min(zeiten[i] + 1, ende) }, pause: true, displayType: 'poster', ...(s.art === 'zuordnen' ? { x: 14, y: 2, width: 29, height: 21 } : { x: 3, y: 4, width: 37.5, height: 19 }), label: `<p>${s.titel ?? `Frage ${i + 1}`}</p>`,
        action: aufgabe(s, i),
        ...(s.zurueck === undefined ? {} : { adaptivity: { wrong: { seekTo: sekunden(s.zurueck), allowOptOut: true, message: '<p>Schauen Sie die Stelle nochmals an.</p>', seekLabel: `Zurück zu ${uhr(sekunden(s.zurueck))}` } } }),
      })),
      ...(b.einblendungen ?? []).map(x => ({
        duration: { from: sekunden(x.zeit), to: x.bis === undefined ? Math.min(sekunden(x.zeit) + 8, ende) : sekunden(x.bis) }, pause: x.anhalten === true, displayType: 'poster', label: `<p>${nackt(x.text ?? x.alt ?? 'Übersicht').slice(0, 30)}</p>`, ...einblendung(x),
      })),
      // Als eigener Stopp statt als «summary» des Films: Der zeigt am Schluss bloss einen kleinen Knopf, den man leicht übersieht.
      ...(b.zusammenfassung?.length ? [{ duration: { from: ende - 2, to: ende - 1 }, pause: true, displayType: 'poster', x: 3, y: 4, width: 37.5, height: 19, label: '<p>Zusammenfassung</p>', action: saetze(zusammenfassung.bauen({ zu: 'sehen', gruppen: b.zusammenfassung }).content) }] : []),
    ].sort((x, y) => x.duration.from - y.duration.from);
    return knoten('H5P.InteractiveVideo', b.titel, {
      interactiveVideo: {
        video: { files: [{ path: youtube(b.adresse) }] },
        assets: { interactions, ...(b.kapitelmarken?.length ? { bookmarks: b.kapitelmarken.map(k => ({ time: sekunden(k.zeit), label: k.titel })) } : {}) },
      },
      override: { showSolutionButton: 'off', retryButton: 'on', showRewind10: true, preventSkippingMode: b.vorspulen === false ? 'forward' : 'none' },
    });
  },
};
