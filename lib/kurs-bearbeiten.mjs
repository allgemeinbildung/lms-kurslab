// Stellen in freiem HTML finden und direkt ändern. Der Parser kennt die Position jedes Elements in der Datei: Ersetzt wird nur
// der geänderte Text, alles andere bleibt Zeichen für Zeichen. Geschrieben wird hier nichts.
import { createHash } from 'node:crypto';
import { parse } from 'parse5';

const AUSLASSEN = new Set(['script', 'style', 'svg', 'template', 'iframe', 'textarea', 'select', 'noscript', 'object', 'canvas', 'math']);
const GANZ = new Set(['figure', 'details', 'table', 'ul', 'ol', 'dl', 'blockquote', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'button', 'label', 'pre', 'address']);
const IM_TEXT = new Set(['strong', 'em', 'b', 'i', 'u', 'sub', 'sup', 'a', 'br', 'span', 'code', 'small', 'abbr', 'mark', 'q', 'cite', 's', 'kbd', 'time', 'wbr']);
const attr = (n, a) => n.attrs?.find(x => x.name === a)?.value, klasse = (n, k) => (attr(n, 'class') ?? '').split(/\s+/).includes(k), ort = n => n.sourceCodeLocation;
const kinder = n => n.childNodes ?? [], istText = n => n.nodeName === '#text', knapp = t => t.replace(/[ \t\r\n]+/g, ' ').trim();
const textVon = n => (istText(n) ? n.value : AUSLASSEN.has(n.tagName) ? '' : kinder(n).map(textVon).join(''));
const schutz = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), schutzAttr = t => schutz(t).replace(/"/g, '&quot;');
const summe = t => createHash('sha256').update(t).digest('hex');
// Fett, Links und so weiter gehören zum Text. Elemente mit id oder data-… braucht ein Skript: Sie bleiben unangetastet.
const imText = n => istText(n) || (IM_TEXT.has(n.tagName) && !!ort(n) && !n.attrs.some(a => a.name === 'id' || a.name.startsWith('data-')) && kinder(n).every(imText));

const ART = { p: 'Absatz', ul: 'Liste', ol: 'Liste', dl: 'Liste', table: 'Tabelle', figure: 'Bild', details: 'Aufklappen', blockquote: 'Zitat', button: 'Knopf', label: 'Beschriftung', pre: 'Text', address: 'Adresse' };
// Die Blöcke einer Lektion in der Reihenfolge der Datei: ganze Aufgaben, sonst Absätze, Titel, Listen … Ihre Nummer verbindet Vorschau und Datei.
export function bloecke(html) {
  const aus = [], doc = parse(html, { sourceCodeLocationInfo: true });
  const dazu = (el, art) => { const l = ort(el); if (l?.startTag) aus.push({ nr: aus.length, el, von: l.startOffset, bis: l.endOffset, zeile: l.startLine, art, titel: knapp(textVon(el)).slice(0, 60) }); };
  (function gehe(n) {
    for (const k of kinder(n)) {
      if (!k.tagName || AUSLASSEN.has(k.tagName) || k.tagName === 'head') continue;
      const a = attr(k, 'data-aufgabe');
      if (a !== undefined) { const f = finden(k, x => klasse(x, 'frage')); dazu(k, `Aufgabe «${a}» (${attr(k, 'data-typ')})`); if (f && aus.at(-1)?.el === k) aus.at(-1).titel = knapp(textVon(f)).slice(0, 60); }
      else if (attr(k, 'data-karten') !== undefined) dazu(k, 'Lernkarten');
      else if (attr(k, 'data-bildpunkte') !== undefined) dazu(k, 'Bild mit Punkten');
      else if (GANZ.has(k.tagName)) dazu(k, /^h\d$/.test(k.tagName) ? 'Überschrift' : ART[k.tagName]);
      else if (k.tagName === 'img') dazu(k, 'Bild');
      else if (kinder(k).some(x => (istText(x) && knapp(x.value)) || (IM_TEXT.has(x.tagName) && knapp(textVon(x)))) && k.tagName !== 'body') dazu(k, 'Text');
      else gehe(k);
    }
  })(doc);
  return aus;
}
function finden(n, f) { for (const k of kinder(n)) { if (k.tagName && f(k)) return k; const r = finden(k, f); if (r) return r; } return null; }
// Nummern für die Vorschau; das Paket bekommt sie nie.
export function nummerieren(html) {
  let t = html; for (const b of bloecke(html).reverse()) { const i = ort(b.el).startOffset + 1 + b.el.tagName.length; t = `${t.slice(0, i)} data-kk-block="${b.nr}"${t.slice(i)}`; } return t;
}

const NAME = { li: 'Eintrag', button: 'Knopf', summary: 'Titel zum Aufklappen', td: 'Zelle', th: 'Kopfzelle', figcaption: 'Bildlegende', dt: 'Begriff', dd: 'Erklärung' };
const ATTR = { 'data-gut': 'Rückmeldung, wenn richtig', 'data-schlecht': 'Rückmeldung, wenn falsch', 'data-optionen': 'Auswahl (mit | trennen)', 'data-titel': 'Titel des Punkts', alt: 'Beschreibung für Screenreader' };
// Die Felder eines Blocks: { name, wert, art, … }. «wert» ist, was die Lehrperson sieht.
function felder(html, block, dazu = {}) {
  const aus = []; let antwort = 0;
  const attribut = (n, a, name) => { const w = attr(n, a), l = ort(n)?.attrs?.[a] ?? ort(n)?.startTag?.attrs?.[a]; if (w !== undefined && w !== '' && l) aus.push({ name, wert: w, art: 'attr', attr: a, von: l.startOffset, bis: l.endOffset }); };
  function laeufe(n, name) {
    let lauf = [];
    const zu = () => {
      if (lauf.some(k => /[\p{L}\p{N}]/u.test(textVon(k)))) {
        let von = ort(lauf[0]).startOffset, bis = ort(lauf.at(-1)).endOffset; const roh = html.slice(von, bis); von += roh.length - roh.trimStart().length; bis -= roh.length - roh.trimEnd().length;
        const reich = lauf.some(k => !istText(k)); aus.push({ name, art: reich ? 'html' : 'text', wert: knapp(reich ? html.slice(von, bis) : lauf.map(textVon).join('')), von, bis });
      } lauf = [];
    };
    const spaeter = [];
    for (const k of kinder(n)) {
      if (imText(k)) { lauf.push(k); continue; } zu(); if (!k.tagName) continue;
      if (n.tagName === 'label' && k.tagName === 'input') spaeter.push(k); else gehe(k, name); // zuerst der Text der Antwort, dann ob sie stimmt
    }
    zu(); for (const k of spaeter) gehe(k, name);
  }
  function gehe(n, name) {
    const t = n.tagName, wahl = t === 'input' && /^(radio|checkbox)$/i.test(attr(n, 'type') ?? ''); if (AUSLASSEN.has(t) && t !== 'select') return;
    if (/^h\d$/.test(t)) name = 'Überschrift'; else if (klasse(n, 'frage')) name = 'Frage'; else if (klasse(n, 'loesung')) name = 'Nach dem Prüfen'; else if (attr(n, 'data-richtig') !== undefined && !wahl) name = 'Gesuchtes Wort';
    else if (t === 'label' && finden(n, x => x.tagName === 'input' && /^(radio|checkbox)$/i.test(attr(x, 'type') ?? ''))) name = `Antwort ${++antwort}`; else name = NAME[t] ?? name;
    if (attr(n, 'data-text') !== undefined) {
      const l = ort(n), gut = kinder(n).every(k => istText(k) || (attr(k, 'data-richtig') !== undefined && kinder(k).every(istText))), roh = kinder(n).map(textVon).join('');
      if (gut && !roh.includes('*') && l.endTag) { aus.push({ name: 'Text, gesuchte Wörter zwischen *Sternen*', art: 'sterne', wert: knapp(kinder(n).map(k => (istText(k) ? k.value : `*${textVon(k)}*`)).join('')), von: l.startTag.endOffset, bis: l.endTag.startOffset }); return; }
    }
    if (t !== 'select') laeufe(n, name);
    if (wahl && attr(block.el, 'data-aufgabe') !== undefined) { const l = ort(n); aus.push({ name: `Antwort ${antwort} ist richtig`, art: 'schalter', wert: attr(n, 'data-richtig') !== undefined, von: l.startOffset + 1 + t.length, attrs: l.attrs?.['data-richtig'] ?? null }); }
    attribut(n, 'data-rm', `Rückmeldung zu Antwort ${antwort}`); attribut(n, 'data-loesung', t === 'select' ? 'Richtige Auswahl' : 'Lösung (Varianten mit | trennen)'); for (const [a, x] of Object.entries({ ...ATTR, ...dazu })) attribut(n, a, x);
  }
  gehe(block.el, 'Text'); return aus;
}

export const stelleText = (datei, b) => (b ? `${datei}, Zeile ${b.zeile}: ${b.art}${/^Aufgabe/.test(b.art) || !b.titel ? '' : ` «${b.titel}»`}` : datei);
const holen = (html, nr) => { const b = bloecke(html)[nr]; if (!b) throw new Error('Diese Stelle gibt es nicht mehr.'); return b; };
export function blockLesen(html, nr, dazu) {
  const b = holen(html, nr); return { felder: felder(html, b, dazu).map(({ name, wert }) => ({ name, wert })), summe: summe(html.slice(b.von, b.bis)), block: b };
}

// Zeilen, die der Browser beim Schreiben als Absatz anlegt, werden Umbrüche: Der Text steckt schon in einem Absatz oder einer Antwort.
const inZeile = t => t.replace(/<\/p>\s*<p>/g, '<br>').replace(/<\/?p>/g, '').replace(/(\s|<br>|&nbsp;)+$/g, '').trim();
const geruest = html => { const aus = []; (function gehe(n) { for (const k of kinder(n)) if (k.tagName) { if (!IM_TEXT.has(k.tagName)) aus.push(k.tagName); gehe(k); } })(parse(html)); return aus.join(' '); };
// Rückgabe: { text, aenderungen }. werte in der Reihenfolge der Felder.
export function blockAendern(html, nr, werte, gelesen, dazu) {
  const b = holen(html, nr), l = felder(html, b, dazu);
  if (summe(html.slice(b.von, b.bis)) !== gelesen) throw new Error('Diese Stelle wurde inzwischen geändert, zum Beispiel vom Chat. Öffnen Sie sie neu; Ihr Text steht noch im Formular.');
  if (!Array.isArray(werte) || werte.length !== l.length || werte.some((w, i) => typeof w !== typeof l[i].wert)) throw new Error('Das Formular passt nicht zu dieser Stelle. Öffnen Sie sie neu.');
  const teile = [], aenderungen = [];
  l.forEach((f, i) => {
    if (werte[i] === f.wert) return; const neu = typeof werte[i] === 'string' ? knapp(werte[i]) : werte[i], ersetzen = (von, bis, text) => teile.push({ von, bis, text });
    if (neu === f.wert) return; if (typeof neu === 'string' && !neu.replace(/<[^>]*>|&nbsp;/g, '').trim()) throw new Error(`Das Feld «${f.name}» ist leer.`);
    if (f.art === 'schalter') { if (neu) ersetzen(f.von, f.von, ' data-richtig'); else { let von = f.attrs.startOffset; while (/\s/.test(html[von - 1])) von--; ersetzen(von, f.attrs.endOffset, ''); } }
    else if (f.art === 'attr') ersetzen(f.von, f.bis, `${f.attr}="${schutzAttr(neu)}"`);
    else if (f.art === 'sterne') { const n = neu.split('*').length - 1; if (!n || n % 2 || /\*\s*\*/.test(neu)) throw new Error('Jedes gesuchte Wort braucht vorne und hinten einen Stern: *Wort*.'); ersetzen(f.von, f.bis, schutz(neu).replace(/\*([^*]+)\*/g, '<b data-richtig>$1</b>')); }
    else ersetzen(f.von, f.bis, f.art === 'html' ? inZeile(neu) : schutz(neu));
    aenderungen.push({ feld: f.name, alt: f.wert, neu });
  });
  if (!teile.length) return { text: html, aenderungen };
  let text = html; for (const t of teile.sort((x, y) => y.von - x.von)) text = text.slice(0, t.von) + t.text + text.slice(t.bis);

  // Bleibt der Aufbau der Seite gleich? Ein Tag ohne Ende verschiebt sonst alles danach.
  const neu = bloecke(text)[nr], laenger = text.length - html.length;
  if (!neu || neu.bis !== b.bis + laenger || (!l.some(f => f.art === 'sterne') && geruest(text) !== geruest(html))) throw new Error('Die Änderung würde den Aufbau der Seite verändern. Schreiben Sie dafür einen Kommentar.');
  if (attr(neu.el, 'data-typ') === 'auswahl') { let n = 0; (function zaehlen(x) { for (const k of kinder(x)) { if (k.tagName === 'input' && attr(k, 'data-richtig') !== undefined) n++; zaehlen(k); } })(neu.el); if (n !== 1) throw new Error(`Genau eine Antwort muss richtig sein, hier sind es ${n}.`); }
  const optionen = attr(neu.el, 'data-optionen')?.split('|').map(knapp);
  if (optionen) (function pruefe(x) { for (const k of kinder(x)) { const w = k.tagName === 'select' && !kinder(k).some(o => o.tagName) ? attr(k, 'data-loesung') : undefined; if (w !== undefined && !optionen.includes(w)) throw new Error(`Die Lösung «${w}» steht nicht in der Auswahl.`); pruefe(k); } })(neu.el);
  return { text, aenderungen };
}
