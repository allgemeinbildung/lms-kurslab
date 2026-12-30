// Prüft eine H5P-Quelle (oder content.json) gegen die Vorgaben in vorgaben/.
// Grenzwerte kommen aus den YAML-Köpfen, nicht aus dem Code.
import { PDF_TEXT } from './knoten.mjs';
import { vorgabe } from './vorgaben.mjs';

const DU_WOERTER = ['du', 'dich', 'dir', 'dein', 'deine', 'deinen', 'deinem', 'deiner', 'deines'];
const FRAGETYPEN = new Set([
  'H5P.MultiChoice', 'H5P.TrueFalse', 'H5P.Summary', 'H5P.DragText', 'H5P.Blanks',
  'H5P.Essay', 'H5P.SingleChoiceSet', 'H5P.MarkTheWords',
]);
// Schlüssel, deren Werte keine für Lernende sichtbaren Texte sind
const TECHNISCH = new Set(['library', 'subContentId', 'contentType', 'mime', 'path', 'url', 'src', 'id', 'type', 'copyright']);
const ABKUERZUNGEN = /\b(z\.\s?B|d\.\s?h|u\.\s?a|v\.\s?a|Fr|usw|bzw|ca|vgl|inkl|evtl|Nr|max|min|Mio|Mrd|ggf|resp|etc)\./gi;

export function bibliothek(knoten) {
  if (!knoten || typeof knoten !== 'object') return '';
  const l = typeof knoten.library === 'string' ? knoten.library : '';
  return l.split(' ')[0];
}

export function ohneHtml(text) {
  return String(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
}

export function saetzeZaehlen(text) {
  let t = ohneHtml(text);
  if (!t) return 0;
  t = t.replace(ABKUERZUNGEN, m => m.replace(/\./g, '\u0001'));
  t = t.replace(/(\d)\./g, '$1\u0001');
  return t.split(/[.!?]+(?:\s+|$)/).filter(s => s.trim()).length;
}

function pfadAnhaengen(pfad, schluessel) {
  if (typeof schluessel === 'number') return `${pfad}[${schluessel}]`;
  return pfad ? `${pfad}.${schluessel}` : schluessel;
}

// Alle Textwerte unterhalb eines Knotens; hält an verschachtelten Bibliotheken an.
function texte(knoten, pfad, aus = []) {
  if (typeof knoten === 'string') { aus.push({ pfad, text: knoten }); return aus; }
  if (Array.isArray(knoten)) { knoten.forEach((k, i) => texte(k, pfadAnhaengen(pfad, i), aus)); return aus; }
  if (knoten && typeof knoten === 'object') {
    for (const [k, v] of Object.entries(knoten)) {
      if (TECHNISCH.has(k)) continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.library === 'string') continue;
      texte(v, pfadAnhaengen(pfad, k), aus);
    }
  }
  return aus;
}

function alleStrings(knoten, pfad, aus = []) {
  if (knoten?.metadata?.title === PDF_TEXT) return aus;
  if (typeof knoten === 'string') { aus.push({ pfad, text: knoten }); return aus; }
  if (Array.isArray(knoten)) { knoten.forEach((k, i) => alleStrings(k, pfadAnhaengen(pfad, i), aus)); return aus; }
  if (knoten && typeof knoten === 'object') {
    for (const [k, v] of Object.entries(knoten)) alleStrings(v, pfadAnhaengen(pfad, k), aus);
  }
  return aus;
}

function sichtbar(knoten, pfad, aus = []) {
  if (knoten?.metadata?.title === PDF_TEXT) return aus;
  if (typeof knoten === 'string') { aus.push({ pfad, text: knoten }); return aus; }
  if (Array.isArray(knoten)) { knoten.forEach((k, i) => sichtbar(k, pfadAnhaengen(pfad, i), aus)); return aus; }
  if (knoten && typeof knoten === 'object') {
    for (const [k, v] of Object.entries(knoten)) {
      if (TECHNISCH.has(k)) continue;
      sichtbar(v, pfadAnhaengen(pfad, k), aus);
    }
  }
  return aus;
}

const NUR = /(?<![\p{L}\p{N}])nur(?![\p{L}\p{N}])/iu;
const ZEITMARKE = /\b\d{1,2}:\d{2}\b/;
const DU = new RegExp(`(?<![\\p{L}\\p{N}])(?:${DU_WOERTER.join('|')})(?![\\p{L}\\p{N}])`, 'iu');

function laufen(knoten, pfad, besuche) {
  if (Array.isArray(knoten)) { knoten.forEach((k, i) => laufen(k, pfadAnhaengen(pfad, i), besuche)); return; }
  if (!knoten || typeof knoten !== 'object') return;
  if (typeof knoten.library === 'string') besuche(knoten, pfad);
  for (const [k, v] of Object.entries(knoten)) laufen(v, pfadAnhaengen(pfad, k), besuche);
}

export function pruefen(quelle, { scorm = true } = {}) {
  const fehler = [];
  const warnungen = [];
  const f = (regel, pfad, text) => fehler.push({ regel, pfad, text });
  const w = (regel, pfad, text) => warnungen.push({ regel, pfad, text });

  const allgemein = vorgabe('allgemein').kopf;
  const verstehen = vorgabe('verstaendnis-pruefen').kopf;
  const zusammenfassen = vorgabe('zusammenfassen').kopf;
  const richtigMax = verstehen.rueckmeldung?.richtig_saetze_max;
  const falschMax = verstehen.rueckmeldung?.falsch_saetze_max;
  const gruppenGroesse = zusammenfassen.aussagen_pro_gruppe;
  const std = allgemein.metadaten ?? {};

  // Metadaten (nur bei einer Quelle, content.json hat keine)
  const hatKopf = ['title', 'language', 'license', 'authors'].some(k => k in quelle);
  const wurzelTyp = typeof quelle?.type === 'string' && quelle.type.startsWith('H5P.') ? quelle.type : '';
  if (hatKopf || wurzelTyp) {
    for (const k of ['title', 'language', 'license', 'authors']) {
      const v = quelle[k];
      const leer = v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length === 0);
      if (leer) f('metadaten', k, `Das Feld «${k}» fehlt; jede Quelle braucht title, language, license und authors.`);
    }
    if (quelle.license !== undefined && std.lizenz !== undefined) {
      const lizenzOk = quelle.license === std.lizenz;
      const versionOk = String(quelle.licenseVersion ?? '') === String(std.lizenz_version ?? '');
      if (!lizenzOk || !versionOk) {
        w('lizenz', 'license', `Lizenz «${quelle.license}${quelle.licenseVersion ? ' ' + quelle.licenseVersion : ''}» weicht vom Standard «${std.lizenz} ${std.lizenz_version}» ab.`);
      }
    }
  }

  // Eszett: jeder Text
  for (const s of alleStrings(quelle, '')) {
    if (s.text.includes('ß')) f('eszett', s.pfad, 'Der Text enthält ein Eszett; Schweizer Schreibweise verlangt «ss».');
  }

  // Sie-Form
  if (quelle?.language === 'de') {
    const wurzel = quelle.params ?? quelle;
    for (const s of sichtbar(wurzel, quelle.params ? 'params' : '')) {
      const t = ohneHtml(s.text);
      const m = DU.exec(t);
      if (m) w('sie-form', s.pfad, `Der Text enthält das Du-Wort «${m[0]}»; Deutsch steht in der Sie-Form.`);
    }
  }

  const knoten = (k, pfad) => {
    const lib = bibliothek(k);
    const p = k.params ?? {};
    const pp = pfadAnhaengen(pfad, 'params');

    if (lib === 'H5P.QuestionSet' && 'poolSize' in p) {
      if (scorm) f('poolsize', pfadAnhaengen(pp, 'poolSize'), 'Das Fragenset hat «poolSize»; alle Fragen müssen angezeigt werden.');
      else w('poolsize', pfadAnhaengen(pp, 'poolSize'), 'Das Fragenset zeigt eine Zufallsauswahl («poolSize»); erlaubt ist das nur, wenn es gewollt ist und kein SCORM gebaut wird.');
    }
    if (lib === 'H5P.InteractiveBook' && scorm && p.showCoverPage === true) {
      f('deckblatt', pfadAnhaengen(pp, 'showCoverPage'), 'Interactive Book mit Deckblatt ist für SCORM nicht erlaubt; das Deckblatt muss aus sein.');
    }

    if (lib === 'H5P.MultiChoice') {
      (p.answers ?? []).forEach((a, i) => {
        const ap = pfadAnhaengen(pfadAnhaengen(pp, 'answers'), i);
        const fb = a?.tipsAndFeedback?.chosenFeedback;
        if (!ohneHtml(fb)) {
          f('rueckmeldung-fehlt', pfadAnhaengen(pfadAnhaengen(ap, 'tipsAndFeedback'), 'chosenFeedback'), 'Die Antwort hat keine Rückmeldung (chosenFeedback); jede Antwort braucht eine.');
        } else {
          const n = saetzeZaehlen(fb);
          const max = a.correct ? richtigMax : falschMax;
          if (max !== undefined && n > max) {
            w('rueckmeldung-lang', pfadAnhaengen(pfadAnhaengen(ap, 'tipsAndFeedback'), 'chosenFeedback'),
              `Die Rückmeldung zu einer ${a.correct ? 'richtigen' : 'falschen'} Antwort hat ${n} Sätze; erlaubt sind höchstens ${max}.`);
          }
        }
        if (NUR.test(ohneHtml(a?.text))) {
          w('nur', pfadAnhaengen(ap, 'text'), 'Die Antwort enthält das Wort «nur»; es verrät die falsche Antwort.');
        }
      });
    }

    if (lib === 'H5P.TrueFalse' && NUR.test(ohneHtml(p.question))) {
      w('nur', pfadAnhaengen(pp, 'question'), 'Die Aussage enthält das Wort «nur»; es verrät die falsche Antwort.');
    }

    if (lib === 'H5P.SingleChoiceSet') {
      (p.choices ?? []).forEach((c, i) => (c?.answers ?? []).forEach((a, j) => {
        if (NUR.test(ohneHtml(a))) w('nur', `${pp}.choices[${i}].answers[${j}]`, 'Die Antwort enthält das Wort «nur»; es verrät die falsche Antwort.');
      }));
    }

    if (lib === 'H5P.Summary') {
      (p.summaries ?? []).forEach((g, i) => {
        const gp = pfadAnhaengen(pfadAnhaengen(pp, 'summaries'), i);
        const aussagen = g?.summary ?? [];
        if (gruppenGroesse !== undefined && aussagen.length !== gruppenGroesse) {
          w('summary-gruppe', pfadAnhaengen(gp, 'summary'), `Die Gruppe hat ${aussagen.length} Aussagen; verlangt sind ${gruppenGroesse}.`);
        }
        aussagen.forEach((a, j) => {
          if (j >= 1 && NUR.test(ohneHtml(a))) {
            w('nur', pfadAnhaengen(pfadAnhaengen(gp, 'summary'), j), 'Die falsche Aussage enthält das Wort «nur»; es verrät die falsche Antwort.');
          }
        });
      });
    }

    if (lib === 'H5P.DragText' && typeof p.textField === 'string') {
      for (const m of p.textField.matchAll(/\*([^*]+)\*/g)) {
        if (!m[1].includes(':')) {
          w('lueckentipp', pfadAnhaengen(pp, 'textField'), `Die Lücke «${m[1]}» hat keinen Tipp; erwartet wird «*Wort:Tipp*».`);
        }
      }
    }

    if (FRAGETYPEN.has(lib)) {
      for (const s of texte(p, pp)) {
        const m = ZEITMARKE.exec(ohneHtml(s.text));
        if (m) w('zeitmarke', s.pfad, `Der Text enthält die Zeitmarke «${m[0]}»; Zeitmarken stehen nur, wenn sie an den Untertiteln geprüft sind.`);
      }
    }
  };

  if (wurzelTyp) {
    knoten({ library: wurzelTyp, params: quelle.params ?? {} }, '');
    // Wurzel: Pfade beginnen bei params, nicht bei einer Schachtelung
  }
  laufen(quelle.params ?? quelle, quelle.params ? 'params' : '', knoten);
  return { fehler, warnungen };
}
