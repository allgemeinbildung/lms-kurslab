/*
 * Laufzeit für SCORM-Kurse aus freiem HTML. Klassisches Skript ohne Abhängigkeiten; der Packer legt es bei und bindet es
 * als erstes Skript in jede Lektion ein. Wer eine Lektion schreibt, benutzt nur Attribute (siehe vorgaben/scorm-kurs.md)
 * oder für eigene Übungen window.Kurslab.
 *
 * Mit LMS (SCORM 1.2): Nach jeder Antwort gehen Punkte, Status und Lernstand ans LMS. Eine Lektion meldet ihren ANTEIL am
 * Kurs (0 bis «gewicht»): OLAT zählt die Punkte aller Lektionen eines Pakets zusammen, die Anteile ergeben zusammen 100.
 * Ohne LMS läuft alles über localStorage, nichts wirft.
 */
(function () {
  'use strict';
  if (window.Kurslab) return;
  var PREFIX = 'kk1:', GRENZE = 4000; // SCORM 1.2 garantiert 4096 Zeichen
  var beginn = Date.now();

  function alle(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function eigen(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function neu(tag, text, klasse) { var e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (klasse) e.className = klasse; if (tag === 'button') e.type = 'button'; return e; }
  function meta(name) { var m = document.querySelector('meta[name="kurslab-' + name + '"]'); return m ? m.getAttribute('content') : null; }
  function zahlMeta(name, sonst) { var w = meta(name), n = Number(w); return w === null || w === '' || !isFinite(n) ? sonst : n; }
  function rund(n) { return Math.round(n * 100) / 100; }
  function komma(n) { return String(rund(n)).replace('.', ','); }
  function knapp(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }

  var ID = meta('id') || location.pathname, TITEL = meta('titel') || document.title || 'Lektion';
  var GEWICHT = zahlMeta('gewicht', 100), BESTEHEN = zahlMeta('bestehen', 60), FREITEXT = zahlMeta('freitext', 1), LEKTIONEN = zahlMeta('lektionen', 1);
  var befunde = []; // Fehler im Aufbau der Lektion, für die Prüfung vor dem Speichern
  function befund(text) { befunde.push(text); if (window.console) console.info('kurslab: ' + text); }

  // ---- LMS ----
  function sucheApi() {
    var w = window.parent;
    for (var i = 0; w && w !== window && i < 10; i++) {
      try { if (w.API) return w.API; } catch (e) { /* fremder Ursprung */ }
      if (w.parent === w) break;
      w = w.parent;
    }
    try { if (window.opener && window.opener.API) return window.opener.API; } catch (e) { /* nichts */ }
    return null;
  }
  var api = null;
  try {
    api = sucheApi();
    if (api && String(api.LMSInitialize('')) !== 'true' && String(api.LMSGetLastError()) !== '101') api = null; // 101: läuft schon
  } catch (e) { api = null; }
  function lies(k) { if (!api) return ''; try { var v = api.LMSGetValue(k); return v === null || v === undefined ? '' : String(v); } catch (e) { return ''; } }
  function setze(k, v) { if (!api) return true; try { return String(api.LMSSetValue(k, String(v))) !== 'false'; } catch (e) { return false; } }
  function commit() { if (api) try { api.LMSCommit(''); } catch (e) { /* weiter */ } }

  // ---- Lernstand ----
  var person = lies('cmi.core.student_id') || 'ohne-lms', SPEICHER = 'kurslab:' + ID + ':' + person;
  var aufgaben = [], nach = {}, antworten = {}, fehlend = [], gesehen = {}, wege = [], seite = 0, status = '', hoerer = [];
  function lokal() { try { return JSON.parse(localStorage.getItem(SPEICHER) || 'null') || {}; } catch (e) { return {}; } }
  (function laden() {
    var l = lokal(), la = l.a || {}, d = l;
    if (api) {
      var roh = lies('cmi.suspend_data'); d = {};
      if (roh.indexOf(PREFIX) === 0) try { d = JSON.parse(roh.slice(PREFIX.length)) || {}; } catch (e) { d = {}; }
      status = lies('cmi.core.lesson_status');
      if (status === 'not attempted' || status === '') { status = 'incomplete'; setze('cmi.core.lesson_status', status); commit(); }
    }
    var a = d.a || {};
    for (var k in a) if (eigen(a, k) && Array.isArray(a[k])) {
      if (a[k].length > 1) antworten[k] = { punkte: Number(a[k][0]) || 0, antwort: a[k][1] };
      else { antworten[k] = { punkte: Number(a[k][0]) || 0, antwort: la[k] && la[k].length > 1 ? la[k][1] : null }; if (antworten[k].antwort === null) fehlend.push(k); }
    }
    (d.s || []).forEach(function (n) { gesehen[n] = true; });
    wege = Array.isArray(d.w) ? d.w.map(function (w) { return Array.isArray(w) ? w.map(String) : []; }) : [];
    seite = Number(api ? lies('cmi.core.lesson_location') : d.p) || 0;
  })();
  function alsListe() { var a = {}; for (var k in antworten) if (eigen(antworten, k)) a[k] = [antworten[k].punkte, antworten[k].antwort]; return a; }
  // Passt der Stand nicht ins LMS, bleiben die längsten Texte nur auf diesem Gerät. Die Punkte gehen immer mit.
  function lernstand() {
    var a = alsListe(), d = { a: a, s: Object.keys(gesehen).map(Number), w: wege }, t = PREFIX + JSON.stringify(d);
    while (t.length > GRENZE) {
      var lang = null, n = 0;
      for (var k in a) if (a[k].length > 1) { var l = JSON.stringify(a[k][1]).length; if (l > n) { n = l; lang = k; } }
      if (lang === null) break;
      a[lang] = [a[lang][0]]; t = PREFIX + JSON.stringify(d);
    }
    return t;
  }
  function rechne() {
    var max = 0, p = 0;
    aufgaben.forEach(function (a) { max += a.max; if (antworten[a.schluessel]) p += Math.min(a.max, Number(antworten[a.schluessel].punkte) || 0); });
    return { erreicht: rund(p), maximum: rund(max), prozent: max > 0 ? Math.min(100, rund(p / max * 100)) : 0 };
  }
  function sichern() {
    try { localStorage.setItem(SPEICHER, JSON.stringify({ a: alsListe(), s: Object.keys(gesehen).map(Number), w: wege, p: seite })); } catch (e) { /* ohne Speicher */ }
    if (!api) return;
    var r = rechne();
    if (r.maximum > 0) {
      // Vor der ersten Antwort keine Punkte melden, sonst steht im LMS schon beim Öffnen «Nicht bestanden».
      if (aufgaben.some(function (a) { return antworten[a.schluessel]; })) { setze('cmi.core.score.min', '0'); setze('cmi.core.score.max', String(GEWICHT)); setze('cmi.core.score.raw', String(rund(r.erreicht / r.maximum * GEWICHT))); }
      status = status === 'passed' || r.prozent >= BESTEHEN ? 'passed' : 'incomplete';
    // Ohne Punkte zählt eine Lektion als bestanden, sobald alle Seiten offen waren. OLAT verlangt bei «Passed übertragen» jede Lektion.
    } else if (status === 'passed' || seiten.every(function (s, i) { return gesehen[i]; })) status = 'passed';
    setze('cmi.core.lesson_status', status); setze('cmi.core.lesson_location', seite); setze('cmi.suspend_data', lernstand()); commit();
  }
  // Einzelne Antworten (cmi.interactions): ein Eintrag pro Prüfen, der Reihe nach. Freie Texte und Meinungen gehen nie mit, nur dass
  // es eine Antwort gibt. Kennt das LMS das nicht, ist nach dem ersten Versuch Schluss; Punkte und Lernstand hängen nicht daran.
  var einzeln = zahlMeta('einzelantworten', 1) === 1, laufnr = -1;
  function melde(a, e) {
    if (!api || !einzeln) return;
    if (laufnr < 0) laufnr = Number(lies('cmi.interactions._count')) || 0;
    var p = 'cmi.interactions.' + laufnr + '.', z = function (n) { return ('0' + n).slice(-2); }, j = new Date();
    if (!setze(p + 'id', (a.schluessel.replace(/[^A-Za-z0-9_-]+/g, '-') || 'aufgabe').slice(0, 200))) { einzeln = false; return; }
    setze(p + 'time', z(j.getHours()) + ':' + z(j.getMinutes()) + ':' + z(j.getSeconds())); setze(p + 'type', 'fill-in'); setze(p + 'weighting', String(a.max));
    setze(p + 'student_response', a.neutral ? 'gespeichert' : knapp(a.alsText ? a.alsText(e.antwort) : lesbar(e.antwort)).slice(0, 255));
    setze(p + 'result', a.neutral || !a.max ? 'neutral' : e.punkte >= a.max ? 'correct' : e.punkte > 0 ? String(rund(e.punkte / a.max)) : 'wrong'); laufnr++;
  }
  var beendet = false;
  function beenden() {
    if (beendet || !api) return; beendet = true;
    var s = Math.max(0, (Date.now() - beginn) / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), z = (s % 60).toFixed(2);
    setze('cmi.core.session_time', ('000' + h).slice(-4) + ':' + ('0' + m).slice(-2) + ':' + ('0' + z).slice(-5)); setze('cmi.core.exit', 'suspend'); commit();
    try { api.LMSFinish(''); } catch (e) { /* weiter */ }
  }
  window.addEventListener('pagehide', beenden); window.addEventListener('beforeunload', beenden);

  // ---- Öffentliche Aufrufe ----
  function stand() { var r = rechne(); r.titel = TITEL; r.lms = !!api; r.status = status; r.aufgaben = aufgaben.length; r.beantwortet = aufgaben.filter(function (a) { return antworten[a.schluessel] && !a.offen; }).length; r.fehlend = fehlend.slice(); return r; }
  function kopie(k) { var e = antworten[k]; return e ? { antwort: e.antwort, punkte: e.punkte } : null; }
  // Fester Zufall je Person: gleiche Fragen und gleiche Reihenfolge nach jedem Neustart, ohne etwas zu speichern.
  function zufall(name) {
    var s = person + '|' + ID + '|' + name, h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function mischen(liste, name) { var l = liste.slice(), z = zufall(name); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(z() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; }
  var Kurslab = window.Kurslab = {
    aufgabe: function (schluessel, o) {
      schluessel = String(schluessel); o = o || {}; var max = Number(o.max);
      if (!(max >= 0)) { befund('Aufgabe «' + schluessel + '»: «max» fehlt.'); max = 0; }
      if (nach[schluessel]) befund('Der Schlüssel «' + schluessel + '» kommt zweimal vor.');
      else { nach[schluessel] = { schluessel: schluessel }; aufgaben.push(nach[schluessel]); }
      var a = nach[schluessel]; a.frage = knapp(o.frage) || schluessel; a.max = max; a.alsText = o.alsText; a.eigene = !o.intern; a.neutral = !!o.neutral; a.loesen = o.loesen; a.falsch = o.falsch;
      return kopie(schluessel);
    },
    antwort: function (schluessel, o) {
      var a = nach[String(schluessel)]; if (!a) { befund('Antwort zu «' + schluessel + '», aber die Aufgabe ist nicht angemeldet (Kurslab.aufgabe).'); return stand(); }
      var vorher = antworten[a.schluessel] && !a.offen ? JSON.stringify(antworten[a.schluessel]) : ''; a.offen = !!o.offen; // offen: angefangen, noch nicht fertig
      antworten[a.schluessel] = { antwort: o.antwort === undefined ? null : o.antwort, punkte: rund(Math.max(0, Math.min(a.max, Number(o.punkte) || 0))) };
      fehlend = fehlend.filter(function (k) { return k !== a.schluessel; });
      if (!a.offen && JSON.stringify(antworten[a.schluessel]) !== vorher) melde(a, antworten[a.schluessel]);
      sichern(); hoerer.forEach(function (f) { f(a.schluessel); }); return stand();
    },
    gespeichert: function (k) { return kopie(String(k)); },
    beiAntwort: function (f) { hoerer.push(f); },
    // Ein neues Format anmelden (formate/<name>/format.js), siehe vorgaben/format-bauen.md
    typ: function (name, def) {
      if (eigen(TYPEN, name)) return befund('Das Format «' + name + '» gibt es schon.');
      var fehlt = ['bereit', 'lesen', 'setzen', 'werten', 'alsText', 'loesen'].filter(function (f) { return typeof (def || {})[f] !== 'function'; }); if (def && def.max === undefined) fehlt.push('max');
      if (fehlt.length) return befund('Dem Format «' + name + '» fehlt: ' + fehlt.join(', ') + '.');
      def.format = true; TYPEN[name] = def;
    },
    hilfe: { alle: alle, neu: neu, knapp: knapp, komma: komma, rund: rund, mischen: mischen, befund: befund },
    // Für die Prüfung: bedient eine Übung über ihre eigenen Bedienelemente. null: Die Übung kann das nicht.
    probe: function (k, was) { var a = nach[k]; return a && typeof a[was] === 'function' ? Promise.resolve(a[was]()).then(function () { return true; }) : null; },
    stand: stand, zufall: zufall, exportHtml: exportHtml, exportieren: exportieren,
    pruefung: function () { return { befunde: befunde.slice(), aufgaben: aufgaben.map(function (a) { return { schluessel: a.schluessel, max: a.max, eigene: a.eigene, neutral: a.neutral, loesbar: typeof a.loesen === 'function' }; }), seiten: seiten.length, stand: stand() }; },
  };

  // ---- Antworten als Datei ----
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function lesbar(v) { return v === null || v === undefined || v === '' ? '–' : v === true ? 'Ja' : v === false ? 'Nein' : Array.isArray(v) ? v.map(lesbar).join(', ') : typeof v === 'object' ? Object.keys(v).map(function (k) { return k + ': ' + lesbar(v[k]); }).join('\n') : String(v); }
  function exportHtml() {
    var r = rechne(), name = lies('cmi.core.student_name');
    var zeilen = aufgaben.map(function (a, i) {
      var e = antworten[a.schluessel], t = !e ? '–' : fehlend.indexOf(a.schluessel) >= 0 ? '(auf diesem Gerät nicht gespeichert)' : a.alsText ? a.alsText(e.antwort) : lesbar(e.antwort);
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(a.frage) + '</td><td class="a">' + esc(t) + '</td><td class="p">' + (e ? komma(e.punkte) : '–') + ' / ' + komma(a.max) + '</td></tr>';
    }).concat(wegTexte().map(function (w) { return '<tr><td>–</td><td>' + esc(w[0]) + '</td><td class="a">' + esc(w[1]) + '</td><td class="p">–</td></tr>'; })).join('\n');
    return '<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><title>' + esc(TITEL) + ': Antworten</title><style>body{font:15px/1.45 system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 16px}' +
      'table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:6px 8px;text-align:left;vertical-align:top}td.a{white-space:pre-wrap}td.p{white-space:nowrap}@media print{body{margin:0}}</style></head><body>\n<h1>' + esc(TITEL) + '</h1>\n<p>' +
      (name ? 'Name: ' + esc(name) + ' · ' : '') + esc(new Date().toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })) + '</p>\n<table><thead><tr><th>Nr.</th><th>Aufgabe</th><th>Antwort</th><th>Punkte</th></tr></thead><tbody>\n' + zeilen +
      '\n</tbody></table>\n<p><b>Total: ' + komma(r.erreicht) + ' von ' + komma(r.maximum) + ' Punkten (' + komma(r.prozent) + ' %)</b></p>\n</body></html>\n';
  }
  function exportieren() {
    var url = URL.createObjectURL(new Blob([exportHtml()], { type: 'text/html;charset=utf-8' })), a = neu('a');
    a.href = url; a.download = (TITEL.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lektion') + '-antworten.html';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  // ---- Aufgabentypen ----
  // bereit: einrichten · lesen: Antwort oder null · setzen: gespeicherte Antwort zeigen · werten: { teil: 0 bis 1, von: natürliches Maximum }
  function norm(t) { return knapp(t).toLowerCase().replace(/[’`]/g, "'"); }
  function faerben(el, ok) { el.classList.remove('richtig', 'falsch'); el.classList.add(ok ? 'richtig' : 'falsch'); }
  function wahl(s) { return alle('input[type=radio],input[type=checkbox]', s); }
  function wahlText(i) { return knapp((i.closest('label') || i.parentNode).textContent); }
  function optionen(s, k, art) {
    var l = wahl(s), r = l.filter(function (i) { return i.hasAttribute('data-richtig'); });
    if (l.length < 2) befund('«' + k + '»: braucht mindestens zwei Antworten (<label><input type="' + art + '">).');
    if (l.some(function (i) { return i.type !== art; })) befund('«' + k + '»: alle Antworten brauchen type="' + art + '".');
    if (art === 'radio' && r.length !== 1) befund('«' + k + '»: genau eine Antwort braucht data-richtig, hier sind es ' + r.length + '.');
    l.forEach(function (i, n) { i.name = 'kk-' + k; i.value = String(n); if (!i.closest('label')) befund('«' + k + '»: Antwort ' + (n + 1) + ' steht nicht in einem <label>.'); });
    if (s.hasAttribute('data-fest') || l.some(function (i) { return !i.closest('label'); })) return;
    var labels = l.map(function (i) { return i.closest('label'); }), plaetze = labels.map(function (x) { var p = document.createComment(''); x.parentNode.replaceChild(p, x); return p; });
    mischen(labels, k).forEach(function (x, n) { plaetze[n].parentNode.replaceChild(x, plaetze[n]); });
  }
  function felder(s) { return alle('[data-loesung]', s); }
  var luecken = {
    knopf: 'Prüfen', max: function (s) { return felder(s).length; },
    bereit: function (s, k) {
      var f = felder(s); if (!f.length) befund('«' + k + '»: kein Feld mit data-loesung.');
      var vorrat = (s.getAttribute('data-optionen') || '').split('|').map(knapp).filter(Boolean);
      f.forEach(function (x, n) {
        if (x.tagName === 'SELECT') {
          if (!x.options.length) { x.add(new Option('bitte wählen', '')); mischen(vorrat, k).forEach(function (o) { x.add(new Option(o, o)); }); }
          if (!alle('option', x).some(function (o) { return o.value === x.getAttribute('data-loesung'); })) befund('«' + k + '»: Die Lösung «' + x.getAttribute('data-loesung') + '» fehlt in der Auswahl.');
        } else { x.autocomplete = 'off'; x.spellcheck = false; }
        if (!x.closest('label') && !x.getAttribute('aria-label')) x.setAttribute('aria-label', 'Lücke ' + (n + 1));
      });
    },
    lesen: function (s) { var a = felder(s).map(function (x) { return x.value.trim(); }); return a.some(Boolean) ? a : null; },
    setzen: function (s, a) { felder(s).forEach(function (x, n) { x.value = a[n] || ''; }); },
    werten: function (s, a) { var p = 0, f = felder(s); f.forEach(function (x, n) { var ok = x.getAttribute('data-loesung').split('|').map(norm).indexOf(norm(a[n] || '')) >= 0; faerben(x, ok); if (ok) p++; }); return { punkte: p, von: f.length }; },
  };
  var TYPEN = {
    auswahl: {
      knopf: 'Prüfen', max: function () { return 1; }, bereit: function (s, k) { optionen(s, k, 'radio'); },
      lesen: function (s) { var i = wahl(s).filter(function (x) { return x.checked; })[0]; return i ? Number(i.value) : null; },
      setzen: function (s, a) { wahl(s).forEach(function (i) { i.checked = Number(i.value) === a; }); },
      werten: function (s, a) {
        var text = ''; wahl(s).forEach(function (i) { var l = i.closest('label') || i.parentNode; l.classList.remove('richtig', 'falsch'); if (Number(i.value) === a) { faerben(l, i.hasAttribute('data-richtig')); text = i.getAttribute('data-rm') || ''; } });
        var ok = wahl(s).some(function (i) { return Number(i.value) === a && i.hasAttribute('data-richtig'); }); return { punkte: ok ? 1 : 0, von: 1, text: text };
      },
      alsText: function (s, a) { var i = wahl(s).filter(function (x) { return Number(x.value) === a; })[0]; return i ? wahlText(i) : '–'; },
    },
    mehrfach: {
      knopf: 'Prüfen', max: function (s) { return s.getAttribute('data-wertung') === 'einzeln' ? wahl(s).length : 1; }, bereit: function (s, k) { optionen(s, k, 'checkbox'); },
      lesen: function (s) { return wahl(s).filter(function (i) { return i.checked; }).map(function (i) { return Number(i.value); }).sort(function (a, b) { return a - b; }); },
      setzen: function (s, a) { wahl(s).forEach(function (i) { i.checked = a.indexOf(Number(i.value)) >= 0; }); },
      werten: function (s, a) {
        var l = wahl(s), n = l.length, p = 0, w = s.getAttribute('data-wertung');
        l.forEach(function (i) { var ok = (a.indexOf(Number(i.value)) >= 0) === i.hasAttribute('data-richtig'); if (ok) p++; faerben(i.closest('label') || i.parentNode, ok); });
        if (w === 'einzeln') return { punkte: p, von: n };
        return { punkte: p === n ? 1 : w === 'kprim' && p === n - 1 ? 0.5 : 0, von: 1, text: p === n ? '' : p + ' von ' + n + ' Aussagen stimmen.' };
      },
      alsText: function (s, a) { return wahl(s).filter(function (i) { return a.indexOf(Number(i.value)) >= 0; }).map(wahlText).join('; ') || '(nichts angekreuzt)'; },
    },
    luecken: luecken, zuordnung: luecken,
    reihenfolge: {
      knopf: 'Prüfen', max: function () { return 1; },
      bereit: function (s, k) {
        var ol = s.querySelector('ol'); if (!ol || ol.children.length < 3) return befund('«' + k + '»: braucht <ol> mit mindestens drei <li> in der richtigen Reihenfolge.');
        var li = alle('li', ol); li.forEach(function (x, n) {
          x.setAttribute('data-nr', n); var t = neu('span', null, 'kk-satz'), z = neu('span', null, 'kk-schieben'); while (x.firstChild) t.appendChild(x.firstChild);
          [['↑', 'nach oben', -1], ['↓', 'nach unten', 1]].forEach(function (d) {
            var b = neu('button', d[0]); b.setAttribute('aria-label', knapp(t.textContent) + ' ' + d[1]);
            b.onclick = function () { var p = d[2] < 0 ? x.previousElementSibling : x.nextElementSibling; if (p) { ol.insertBefore(d[2] < 0 ? x : p, d[2] < 0 ? p : x); b.focus(); } }; z.appendChild(b);
          }); x.append(t, z);
        });
        var g = mischen(li, k); if (g.every(function (x, n) { return x === li[n]; })) g.push(g.shift()); g.forEach(function (x) { ol.appendChild(x); });
      },
      lesen: function (s) { return alle('ol > li', s).map(function (x) { return Number(x.getAttribute('data-nr')); }); },
      setzen: function (s, a) { var ol = s.querySelector('ol'); a.forEach(function (n) { var x = ol.querySelector('li[data-nr="' + n + '"]'); if (x) ol.appendChild(x); }); },
      werten: function (s, a) { var gut = 0; alle('ol > li', s).forEach(function (x, n) { var ok = a[n] === n; faerben(x, ok); if (ok) gut++; }); return { punkte: gut === a.length ? 1 : 0, von: 1, text: gut === a.length ? '' : gut + ' von ' + a.length + ' stehen am richtigen Platz.' }; },
      alsText: function (s, a) { return a.map(function (n, i) { var x = s.querySelector('li[data-nr="' + n + '"] .kk-satz'); return (i + 1) + '. ' + (x ? knapp(x.textContent) : ''); }).join('\n'); },
    },
    markieren: {
      knopf: 'Prüfen', max: function (s) { return alle('.kk-wort[data-richtig]', s).length; },
      bereit: function (s, k) {
        var t = s.querySelector('[data-text]'); if (!t || !t.querySelector('[data-richtig]')) return befund('«' + k + '»: braucht einen Text mit data-text und darin <b data-richtig> um jedes gesuchte Wort.');
        var n = 0; (function gehe(el, richtig) {
          Array.prototype.slice.call(el.childNodes).forEach(function (c) {
            if (c.nodeType === 1) { var r = c.hasAttribute('data-richtig'); gehe(c, richtig || r); if (r) while (c.firstChild) c.parentNode.insertBefore(c.firstChild, c); if (r) c.remove(); return; }
            if (c.nodeType !== 3) return;
            var f = document.createDocumentFragment(), teile = richtig ? [c.data] : c.data.split(/([\p{L}\p{N}][\p{L}\p{N}'’.-]*[\p{L}\p{N}]|[\p{L}\p{N}])/u);
            teile.forEach(function (w) {
              if (!richtig && !/[\p{L}\p{N}]/u.test(w)) return f.append(w);
              var b = neu('span', w, 'kk-wort'); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', 'false'); b.tabIndex = 0; b.setAttribute('data-nr', n++); if (richtig) b.setAttribute('data-richtig', ''); f.append(b);
            }); c.replaceWith(f);
          });
        })(t, false);
        function um(ev) { var w = ev.target.closest('.kk-wort'); if (!w || s.classList.contains('gesperrt') || (ev.type === 'keydown' && ev.key !== ' ' && ev.key !== 'Enter')) return; ev.preventDefault(); w.classList.remove('richtig', 'falsch'); w.setAttribute('aria-checked', w.getAttribute('aria-checked') !== 'true'); }
        t.addEventListener('click', um); t.addEventListener('keydown', um);
      },
      lesen: function (s) { var a = alle('.kk-wort[aria-checked=true]', s).map(function (w) { return Number(w.getAttribute('data-nr')); }); return a.length ? a : null; },
      setzen: function (s, a) { alle('.kk-wort', s).forEach(function (w) { w.setAttribute('aria-checked', a.indexOf(Number(w.getAttribute('data-nr'))) >= 0); }); },
      werten: function (s, a) {
        var gut = 0, zuviel = 0, von = 0; alle('.kk-wort', s).forEach(function (w) { var r = w.hasAttribute('data-richtig'), an = a.indexOf(Number(w.getAttribute('data-nr'))) >= 0; w.classList.remove('richtig', 'falsch'); if (r) von++; if (an) { faerben(w, r); if (r) gut++; else zuviel++; } });
        return { punkte: Math.max(0, gut - zuviel), von: von, text: gut + ' von ' + von + ' gefunden' + (zuviel ? ', ' + zuviel + ' zu viel (je ein Punkt Abzug)' : '') + '.' };
      },
      alsText: function (s, a) { return a.map(function (n) { var w = s.querySelector('.kk-wort[data-nr="' + n + '"]'); return w ? w.textContent : ''; }).join(', '); },
    },
    paare: {
      max: function () { return 1; },
      bereit: function (s, k, fertig) {
        var ul = s.querySelector('ul'), li = ul ? alle('li', ul) : []; if (li.length < 2 || li.some(function (x) { return x.children.length !== 2; })) return befund('«' + k + '»: braucht <ul> mit <li>, in jedem genau zwei Elemente (<span> oder <img>).');
        var brett = neu('div', null, 'kk-brett'), karten = [], offen = [], ruht = false, ansage = neu('p', null, 'kk-leise'); ansage.setAttribute('role', 'status');
        li.forEach(function (x, n) { [0, 1].forEach(function (h) { var b = neu('button', null, 'kk-karte'), inhalt = x.children[0]; inhalt.classList.add('kk-inhalt'); b.setAttribute('data-paar', n); b.appendChild(inhalt); karten.push(b); }); });
        var name = function (b) { var i = b.firstChild; return i.tagName === 'IMG' ? i.alt : knapp(i.textContent); };
        mischen(karten, k).forEach(function (b, n) { b.setAttribute('aria-label', 'Karte ' + (n + 1) + ', verdeckt'); brett.appendChild(b);
          b.onclick = function () {
            if (ruht || b.classList.contains('offen')) return; b.classList.add('offen'); b.setAttribute('aria-label', name(b)); offen.push(b); ansage.textContent = name(b); if (offen.length < 2) return;
            var a = offen, passt = a[0].getAttribute('data-paar') === a[1].getAttribute('data-paar'); offen = [];
            if (passt) { a.forEach(function (x) { x.classList.add('richtig'); }); ansage.textContent = 'Passt: ' + name(a[0]) + ' und ' + name(a[1]) + '.'; if (karten.every(function (x) { return x.classList.contains('offen'); })) fertig(true); return; }
            ruht = true; setTimeout(function () { a.forEach(function (x) { x.classList.remove('offen'); x.setAttribute('aria-label', 'Karte, verdeckt'); }); ruht = false; }, 1100);
          };
        });
        ul.replaceWith(brett); brett.after(ansage);
      },
      setzen: function (s) { alle('.kk-karte', s).forEach(function (b) { b.classList.add('offen', 'richtig'); }); },
      werten: function () { return { punkte: 1, von: 1, text: 'Alle Paare gefunden.' }; }, alsText: function () { return 'Alle Paare gefunden'; },
    },
    freitext: {
      knopf: 'Speichern', max: function () { return FREITEXT; }, neutral: true,
      bereit: function (s, k) { var t = s.querySelector('textarea'); if (!t) return befund('«' + k + '»: braucht ein <textarea>.'); if (!t.closest('label') && !t.getAttribute('aria-label')) t.setAttribute('aria-label', 'Ihre Antwort'); },
      lesen: function (s) { var t = s.querySelector('textarea').value.trim(), min = Number(s.getAttribute('data-mindestens')) || 1; return t.length < min ? null : t; },
      leer: function (s) { var min = Number(s.getAttribute('data-mindestens')) || 1; return min > 1 ? 'Bitte schreiben Sie mindestens ' + min + ' Zeichen.' : 'Bitte schreiben Sie zuerst Ihre Antwort.'; },
      setzen: function (s, a) { s.querySelector('textarea').value = a; },
      werten: function () { return { punkte: 1, von: 1, text: 'Gespeichert.' + (s0('.loesung') ? ' Vergleichen Sie mit der Musterlösung.' : '') }; },
    },
  };
  var jetzt = null; function s0(sel) { return jetzt && jetzt.querySelector(sel); }

  function einrichten(s) {
    var k = s.getAttribute('data-aufgabe'), art = s.getAttribute('data-typ'), T = eigen(TYPEN, art) ? TYPEN[art] : null; s.classList.add('aufgabe');
    if (!T) return befund('«' + k + '»: Den Typ «' + art + '» gibt es nicht. Vorhanden: ' + Object.keys(TYPEN).join(', ') + '. Eigene Übungen melden sich mit Kurslab.aufgabe an, ohne data-aufgabe.');
    var frage = s.querySelector('.frage'), loesung = s.querySelector('.loesung'), rm = neu('p', null, 'rm'); rm.setAttribute('role', 'status');
    if (!frage) befund('«' + k + '»: Die Frage fehlt (Element mit class="frage").');
    if (loesung) loesung.hidden = true;
    if ((T.format || /^(auswahl|mehrfach|reihenfolge)$/.test(art)) && frage) { frage.id = frage.id || 'kk-frage-' + k; s.setAttribute('role', 'group'); s.setAttribute('aria-labelledby', frage.id); }
    var sperren = !!s.closest('[data-sperren]');
    T.bereit(s, k, function (a) { abgeben(a); });
    var von = typeof T.max === 'function' ? T.max(s) : T.max, max = s.hasAttribute('data-max') ? Number(s.getAttribute('data-max')) : von;
    if (!isFinite(max) || max < 0) { befund('«' + k + '»: data-max ist keine Zahl.'); max = von; }
    var alt = Kurslab.aufgabe(k, { frage: frage ? frage.textContent : k, max: max, intern: true, neutral: T.neutral, alsText: T.alsText ? function (a) { return T.alsText(s, a); } : null, loesen: T.loesen && function () { return T.loesen(s); }, falsch: T.falsch && function () { return T.falsch(s); } });
    s.append(rm);
    function zeigen(a) {
      jetzt = s; var r = T.werten(s, a), ok = r.punkte >= r.von;
      if (r.offen) { rm.textContent = r.text || ''; rm.className = 'rm'; nach[k].offen = true; return { punkte: 0, offen: true }; }
      rm.textContent = r.text || (T.neutral ? '' : s.getAttribute(ok ? 'data-gut' : 'data-schlecht') || (ok ? 'Richtig.' : r.von > 1 ? komma(r.punkte) + ' von ' + r.von + ' richtig.' : 'Das stimmt noch nicht.'));
      rm.className = 'rm' + (T.neutral ? '' : ok ? ' richtig' : r.punkte > 0 ? ' teilweise' : ' falsch'); if (loesung) loesung.hidden = false;
      if (sperren) { s.classList.add('gesperrt'); alle('input,select,textarea,button', s).forEach(function (x) { x.disabled = true; }); }
      return { punkte: r.von > 0 ? r.punkte / r.von * max : 0 };
    }
    function abgeben(a) { var r = zeigen(a); Kurslab.antwort(k, { antwort: a, punkte: r.punkte, offen: r.offen }); }
    if (T.knopf) {
      var b = neu('button', T.knopf, 'kk-pruefen'); rm.before(b);
      b.onclick = function () { var a = T.lesen(s); if (a === null) { rm.className = 'rm'; rm.textContent = T.leer ? T.leer(s) : 'Bitte beantworten Sie zuerst die Aufgabe.'; } else abgeben(a); };
    }
    if (alt && alt.antwort !== null) try { T.setzen(s, alt.antwort); zeigen(alt.antwort); } catch (e) { /* Der alte Stand passt nicht mehr zur Aufgabe. */ }
  }

  // ---- Fragen ziehen und einzeln zeigen ----
  function ziehen(box, nr) {
    var l = alle('[data-aufgabe]', box), n = Number(box.getAttribute('data-ziehen')); if (!(n >= 1 && n <= l.length)) return befund('data-ziehen="' + box.getAttribute('data-ziehen') + '": Im Vorrat sind ' + l.length + ' Aufgaben.');
    var wert = function (s) { return s.getAttribute('data-max') || (/^(auswahl|reihenfolge|paare)$/.test(s.getAttribute('data-typ')) || (s.getAttribute('data-typ') === 'mehrfach' && s.getAttribute('data-wertung') !== 'einzeln') ? '1' : typeof (TYPEN[s.getAttribute('data-typ')] || {}).max === 'number' ? String(TYPEN[s.getAttribute('data-typ')].max) : '?'); };
    if (l.some(function (s) { return wert(s) !== wert(l[0]) || wert(s) === '?'; })) befund('data-ziehen: Alle Aufgaben im Vorrat müssen gleich viele Punkte geben (data-max setzen), sonst ist das Maximum je Person verschieden.');
    var g = mischen(l, 'ziehen' + nr); g.slice(n).forEach(function (s) { s.remove(); }); g.slice(0, n).forEach(function (s) { box.appendChild(s); });
  }
  function schritte(box) {
    var l = alle('[data-aufgabe]', box), i = 0; if (l.length < 2) return;
    var nav = neu('div', null, 'kk-schritte'), zur = neu('button', 'Zurück'), wei = neu('button', 'Weiter'), wo = neu('span'); wo.setAttribute('role', 'status'); nav.append(zur, wo, wei); box.appendChild(nav);
    function zeige(n, fokus) { i = n; l.forEach(function (s, j) { s.hidden = j !== n; }); zur.disabled = !n; wei.disabled = n === l.length - 1; wo.textContent = 'Frage ' + (n + 1) + ' von ' + l.length + ', ' + l.filter(function (s) { return kopie(s.getAttribute('data-aufgabe')); }).length + ' beantwortet'; if (fokus) { l[n].tabIndex = -1; l[n].focus({ preventScroll: true }); } }
    zur.onclick = function () { zeige(i - 1, true); }; wei.onclick = function () { zeige(i + 1, true); }; hoerer.push(function () { zeige(i); });
    var o = l.findIndex(function (s) { return !kopie(s.getAttribute('data-aufgabe')); }); zeige(o < 0 ? 0 : o);
  }

  // ---- Bausteine ohne Punkte ----
  function karten(box) {
    alle(':scope > *', box).forEach(function (k) {
      if (k.children.length !== 2) return befund('data-karten: Jede Karte braucht genau zwei Elemente, Vorderseite und Rückseite.');
      var v = k.children[0], h = k.children[1], b = neu('button', 'Umdrehen'); h.hidden = true; k.classList.add('kk-lernkarte'); k.setAttribute('aria-live', 'polite'); k.appendChild(b); b.onclick = function () { v.hidden = !v.hidden; h.hidden = !h.hidden; };
    });
  }
  function bildpunkte(box) {
    var bild = box.querySelector('img'), rahmen = neu('div', null, 'kk-bild'), text = neu('div', null, 'kk-punkttext'); if (!bild) return befund('data-bildpunkte: Das Bild fehlt.'); bild.before(rahmen); rahmen.appendChild(bild); rahmen.after(text); text.setAttribute('aria-live', 'polite');
    alle('[data-x][data-y]', box).forEach(function (p, i) {
      var x = Number(p.getAttribute('data-x')), y = Number(p.getAttribute('data-y')), b = neu('button', String(i + 1)); if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) befund('data-bildpunkte: data-x und data-y sind Prozente von 0 bis 100.');
      b.style.left = x + '%'; b.style.top = y + '%'; b.setAttribute('aria-label', p.getAttribute('data-titel') || 'Punkt ' + (i + 1)); b.setAttribute('aria-expanded', 'false'); rahmen.appendChild(b); text.appendChild(p); p.hidden = true;
      if (p.getAttribute('data-titel')) p.prepend(neu('b', p.getAttribute('data-titel')));
      b.onclick = function () { var auf = p.hidden; alle(':scope > *', text).forEach(function (q) { q.hidden = true; }); alle('button', rahmen).forEach(function (q) { q.setAttribute('aria-expanded', 'false'); }); p.hidden = !auf; b.setAttribute('aria-expanded', String(auf)); };
    });
  }
  // Der Weg durch die Szenen gehört zum Lernstand: Nach einem Neustart geht es an derselben Stelle weiter.
  var MAXWEG = 40;
  function szenen(box, nr) {
    var l = alle('[data-szene]', box), kennung = function (s) { return s.getAttribute('data-szene'); }, da = l.map(kennung);
    function zeige(id, fokus) {
      var z = l.filter(function (s) { return kennung(s) === id; })[0]; if (!z) return; l.forEach(function (s) { s.hidden = s !== z; });
      if (fokus) { z.tabIndex = -1; z.focus(); wege[nr].push(id); if (wege[nr].length > MAXWEG) wege[nr].splice(0, 1); sichern(); }
    }
    alle('[data-zu]', box).forEach(function (b) { if (!l.some(function (s) { return s.getAttribute('data-szene') === b.getAttribute('data-zu'); })) befund('data-zu="' + b.getAttribute('data-zu') + '": Diese Szene gibt es nicht.'); if (b.tagName !== 'BUTTON') befund('data-zu gehört auf ein <button>.'); b.type = 'button'; b.addEventListener('click', function () { zeige(b.getAttribute('data-zu'), true); }); });
    while (wege.length <= nr) wege.push([]); // keine Lücken: Der Lernstand ist JSON
    if (!l.length) return befund('data-szenen: Es gibt keine Szene (data-szene).');
    var erreicht = [da[0]]; for (var i = 0; i < erreicht.length; i++) { var s = l[da.indexOf(erreicht[i])]; if (s) alle('[data-zu]', s).forEach(function (b) { var z = b.getAttribute('data-zu'); if (erreicht.indexOf(z) < 0) erreicht.push(z); }); }
    da.forEach(function (id, n) { if (da.indexOf(id) !== n) befund('data-szenen: Die Szene «' + id + '» kommt zweimal vor.'); else if (erreicht.indexOf(id) < 0) befund('data-szenen: Zur Szene «' + id + '» führt kein Knopf.'); });
    if (!wege[nr].length || wege[nr].some(function (id) { return da.indexOf(id) < 0; })) wege[nr] = [da[0]];
    zeige(wege[nr][wege[nr].length - 1]);
  }
  // Für den Download: welche Knöpfe jemand der Reihe nach gewählt hat
  function wegTexte() {
    return alle('[data-szenen]').map(function (box, nr) {
      var w = wege[nr] || [], wahl = [], szene = function (id) { return alle('[data-szene]', box).filter(function (s) { return s.getAttribute('data-szene') === id; })[0]; };
      for (var i = 1; i < w.length; i++) { var s = szene(w[i - 1]), b = s && alle('[data-zu]', s).filter(function (x) { return x.getAttribute('data-zu') === w[i]; })[0]; wahl.push(i + '. ' + (b ? knapp(b.textContent) : w[i])); }
      return ['Entscheidungsweg' + (box.getAttribute('data-titel') ? ': ' + box.getAttribute('data-titel') : ''), wahl.join('\n') || '–'];
    });
  }
  function aufnahme(box) {
    var b = neu('button', 'Aufnehmen'), t = neu('p', null, 'kk-leise'), rec = null; t.setAttribute('role', 'status'); box.append(b, t);
    b.onclick = function () {
      if (rec) { rec.stop(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) { t.textContent = 'Dieser Browser kann hier nicht aufnehmen.'; return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (strom) {
        var teile = []; rec = new MediaRecorder(strom); rec.ondataavailable = function (e) { teile.push(e.data); };
        rec.onstop = function () {
          var typ = rec.mimeType || 'audio/webm', url = URL.createObjectURL(new Blob(teile, { type: typ })), a = neu('audio'), d = neu('a', 'Aufnahme herunterladen'); strom.getTracks().forEach(function (x) { x.stop(); }); rec = null;
          a.controls = true; a.src = url; d.href = url; d.download = 'aufnahme.' + (/mp4/.test(typ) ? 'm4a' : /ogg/.test(typ) ? 'ogg' : 'webm'); alle('audio,a', box).forEach(function (x) { x.remove(); }); box.append(a, d); b.textContent = 'Neu aufnehmen'; t.textContent = 'Fertig. Laden Sie die Aufnahme herunter, sie wird nicht gespeichert.';
        };
        rec.start(); b.textContent = 'Stopp'; t.textContent = 'Aufnahme läuft …';
      }, function () { t.textContent = 'Kein Zugriff auf das Mikrofon. Erlauben Sie es im Browser, oder nehmen Sie mit dem Handy auf.'; });
    };
  }
  // YouTube mit Halt bei data-bei (Sekunden). Kein fremdes Skript: Der Rahmen wird über postMessage gesteuert.
  var filme = [];
  function film(box, nr) {
    var id = box.getAttribute('data-film'); if (!/^[\w-]{11}$/.test(id)) return befund('data-film braucht die YouTube-Kennung mit 11 Zeichen, nicht «' + id + '».');
    var fragen = alle('[data-bei]', box).sort(function (a, b) { return a.getAttribute('data-bei') - b.getAttribute('data-bei'); }), buehne = neu('div', null, 'kk-film'), i = neu('iframe'), ueber = neu('div', null, 'kk-filmfrage'), weiter = neu('button', 'Weiter im Film'), offen = null, erledigt = [], platz = null;
    fragen.forEach(function (f) { if (!(Number(f.getAttribute('data-bei')) > 0) || !f.hasAttribute('data-aufgabe')) befund('data-bei: braucht Sekunden und gehört auf eine Aufgabe.'); });
    i.title = box.getAttribute('data-titel') || 'Film'; i.allow = 'encrypted-media; picture-in-picture'; i.referrerPolicy = 'strict-origin-when-cross-origin';
    i.src = 'https://www.youtube-nocookie.com/embed/' + id + '?enablejsapi=1&rel=0&fs=0&playsinline=1' + (/^http/.test(location.origin) ? '&origin=' + encodeURIComponent(location.origin) : '');
    ueber.hidden = true; ueber.append(weiter); buehne.append(ueber); box.prepend(buehne);
    fragen.forEach(function (f) { var s = Number(f.getAttribute('data-bei')); f.prepend(neu('p', 'Bei ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2), 'kk-leise')); });
    function senden(o) { o.id = nr + 1; o.channel = 'widget'; try { i.contentWindow.postMessage(JSON.stringify(o), '*'); } catch (e) { /* noch nicht bereit */ } }
    function befehl(f) { senden({ event: 'command', func: f, args: [] }); }
    var verbunden = false; i.addEventListener('load', function () { var n = 0, t = setInterval(function () { if (verbunden || ++n > 40) return clearInterval(t); senden({ event: 'listening' }); }, 400); });
    window.addEventListener('message', function (ev) { if (ev.source !== i.contentWindow) return; var d = ev.data; if (typeof d === 'string') try { d = JSON.parse(d); } catch (e) { return; } if (!d) return; verbunden = true; if (d.info && typeof d.info.currentTime === 'number') zeit(d.info.currentTime); });
    function zeit(t) {
      if (offen) return; var f = fragen.filter(function (x) { return erledigt.indexOf(x) < 0 && !kopie(x.getAttribute('data-aufgabe')) && Number(x.getAttribute('data-bei')) <= t + 0.25; })[0]; if (!f) return;
      befehl('pauseVideo'); offen = f; platz = document.createComment(''); f.replaceWith(platz); ueber.prepend(f); ueber.hidden = false; var x = f.querySelector('input,select,textarea,button'); if (x) x.focus({ preventScroll: true });
    }
    weiter.onclick = function () { if (!offen) return; erledigt.push(offen); platz.replaceWith(offen); offen = null; ueber.hidden = true; befehl('playVideo'); };
    // Erst laden, wenn die Seite mit dem Film offen ist, und anhalten, wenn sie verlassen wird.
    new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { if (!i.parentNode) buehne.prepend(i); } else if (i.parentNode && !buehne.offsetParent) befehl('pauseVideo'); }).observe(buehne);
    filme.push({ zeit: zeit, offen: function () { return offen && offen.getAttribute('data-aufgabe'); }, weiter: function () { weiter.click(); } });
  }
  Kurslab.filme = filme; // für die Prüfung: Filmzeit ohne YouTube setzen

  // ---- Seiten, Stand und Knöpfe ----
  var seiten = [], seitenknoepfe = [];
  function zeigeSeite(n, fokus) {
    seite = Math.max(0, Math.min(seiten.length - 1, n)); gesehen[seite] = true; seiten.forEach(function (s, i) { s.hidden = i !== seite; });
    seitenknoepfe.forEach(function (b, i) { if (i === seite) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var f = document.querySelector('.kk-blaettern'); if (f) { f.children[0].disabled = seite === 0; f.children[1].textContent = 'Seite ' + (seite + 1) + ' von ' + seiten.length; f.children[2].disabled = seite === seiten.length - 1; }
    if (fokus) { window.scrollTo(0, 0); var h = seiten[seite].querySelector('h1,h2,h3') || seiten[seite]; h.tabIndex = -1; h.focus({ preventScroll: true }); sichern(); }
  }
  Kurslab.seite = function (n) { zeigeSeite(n, true); };
  function aufbauen() {
    alle('[data-ziehen]').forEach(ziehen); alle('[data-aufgabe]').forEach(einrichten); alle('[data-schritte]').forEach(schritte);
    alle('[data-karten]').forEach(karten); alle('[data-bildpunkte]').forEach(bildpunkte); alle('[data-szenen]').forEach(szenen); alle('[data-aufnahme]').forEach(aufnahme); alle('[data-film]').forEach(film);
    var haupt = document.querySelector('main') || document.body; seiten = alle('[data-seite]');
    if (seiten.length === 1) seiten = [];
    if (seiten.length) {
      var nav = neu('nav', null, 'kk-seiten'), blaettern = neu('div', null, 'kk-blaettern'), z = neu('button', 'Zurück'), w = neu('button', 'Weiter'); nav.setAttribute('aria-label', 'Seiten');
      seitenknoepfe = seiten.map(function (s, i) { var b = neu('button', s.getAttribute('data-seite') || 'Seite ' + (i + 1)); b.onclick = function () { zeigeSeite(i, true); }; nav.appendChild(b); return b; });
      seiten[0].before(nav); z.onclick = function () { zeigeSeite(seite - 1, true); }; w.onclick = function () { zeigeSeite(seite + 1, true); }; blaettern.append(z, neu('span'), w); seiten[seiten.length - 1].after(blaettern);
    } else seiten = [haupt];
    var layout = meta('layout'), logo = meta('logo'), kopfText = meta('kopf'); if (layout) document.documentElement.setAttribute('data-layout', layout);
    if (logo || kopfText) {
      var kopf = neu('header', null, 'kk-kopf'); if (logo) { var bild = neu('img'); bild.src = logo; bild.alt = meta('logo-alt') || ''; kopf.append(bild); } if (kopfText) kopf.append(neu('span', kopfText));
      if (haupt === document.body) haupt.prepend(kopf); else haupt.before(kopf);
    }
    var fuss = neu('footer', null, 'kk-fuss'), text = neu('p', null, 'kk-stand'), hinweis = neu('p', null, 'kk-leise'); text.setAttribute('role', 'status'); fuss.append(text, hinweis);
    // Eigene Übungen dürfen sich auch später im selben Skript anmelden: erst danach steht das Maximum fest.
    function auffrischen() {
      var r = rechne(); text.textContent = r.maximum > 0 ? 'Stand: ' + komma(r.erreicht) + ' von ' + komma(r.maximum) + ' Punkten' : '';
      hinweis.textContent = fehlend.length ? 'Lange Antworten sind auf diesem Gerät nicht gespeichert (' + fehlend.length + '). Die Punkte sind da. Für die Datei bitte neu schreiben.' : r.maximum > 0 && api ? 'Ihre Punkte gehen nach jeder Antwort an die Lernplattform. Bis Sie ' + (LEKTIONEN > 1 ? 'im ganzen Kurs ' : '') + BESTEHEN + ' % erreicht haben, kann dort «Nicht bestanden» stehen.' : '';
    }
    if (aufgaben.length || document.querySelector('[data-szenen]')) { var b = neu('button', 'Meine Antworten herunterladen'); b.onclick = exportieren; fuss.append(b); }
    if (meta('fuss')) fuss.append(neu('p', meta('fuss'), 'kk-leise kk-fusszeile'));
    haupt.appendChild(fuss); hoerer.push(auffrischen); zeigeSeite(seite, false); auffrischen(); sichern();
    document.documentElement.setAttribute('data-kurslab', 'bereit');
  }
  // DOMContentLoaded erst nach allen Skripten der Lektion: Eigene Übungen haben sich dann angemeldet.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aufbauen); else aufbauen();
})();
