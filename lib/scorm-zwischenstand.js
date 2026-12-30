/*
 * Zwischenstand für SCORM 1.2: meldet nach jeder beantworteten Frage die Punkte ans LMS, nicht
 * erst nach «Report absenden» des Interactive Book. Läuft vor scorm.js (h5p-embed) und stellt
 * diesem eine Hülle um die LMS-API hin (window.API), die in cmi.suspend_data vorne die eigenen
 * Punkte je Frage mitführt, damit sie nach einem Neustart weiterzählen.
 *
 * Gezählt werden «answered»-Aussagen einzelner Fragen (mit interactionType, nicht «compound»,
 * mit übergeordnetem Inhalt), je Frage die letzte. Das Maximum kommt aus dem Bau
 * (<meta name="h5p-zwischenstand-max">), aus content.json gerechnet.
 * Klassisches Skript (kein Modul), damit es vor scorm.js läuft.
 */
(function () {
  'use strict';
  var PREFIX = 'zs1:';
  var TRENNER = '~';

  function sucheApi() {
    var win = window.parent;
    for (var i = 0; win && i < 10; i++) {
      try { if (win.API) return win.API; } catch (e) { /* fremder Ursprung */ }
      if (win.parent === win) break;
      win = win.parent;
    }
    try { if (window.opener && window.opener.API) return window.opener.API; } catch (e) { /* nichts */ }
    return null;
  }

  var echt = sucheApi();
  if (!echt) return; // ohne LMS nichts tun; scorm.js meldet das selbst

  var punkte = {};       // Schlüssel der Frage -> erreichte Punkte
  var fremd = '';        // was scorm.js in suspend_data schreibt
  var gelesen = false;

  function teile(wert) {
    wert = wert || '';
    if (wert.indexOf(PREFIX) !== 0) return { punkte: {}, fremd: wert };
    var ende = wert.indexOf(TRENNER);
    if (ende < 0) return { punkte: {}, fremd: '' };
    var p = {};
    try { p = JSON.parse(wert.slice(PREFIX.length, ende)) || {}; } catch (e) { p = {}; }
    return { punkte: p, fremd: wert.slice(ende + 1) };
  }
  // SCORM 1.2 verlangt nur 4096 Zeichen, ein LMS darf mehr annehmen. Lehnt es den ganzen Stand ab, bleibt der
  // letzte angenommene Lernstand, zuletzt nur die Punkte: die gehen immer vor.
  var passend = '';
  function schreibe() {
    var kopf = PREFIX + JSON.stringify(punkte) + TRENNER;
    var r = echt.LMSSetValue('cmi.suspend_data', kopf + fremd);
    if (String(r) !== 'false') { passend = fremd; return r; }
    if (String(echt.LMSSetValue('cmi.suspend_data', kopf + passend)) === 'false') echt.LMSSetValue('cmi.suspend_data', kopf);
    return r;
  }
  function lies() {
    if (gelesen) return;
    gelesen = true;
    var t = teile(String(echt.LMSGetValue('cmi.suspend_data') || ''));
    punkte = t.punkte;
    fremd = passend = t.fremd;
  }

  window.API = {
    LMSInitialize: function (a) { var r = echt.LMSInitialize(a); lies(); return r; },
    LMSFinish: function (a) { return echt.LMSFinish(a); },
    LMSCommit: function (a) { return echt.LMSCommit(a); },
    LMSGetValue: function (k) {
      if (k === 'cmi.suspend_data') { lies(); return fremd; }
      return echt.LMSGetValue(k);
    },
    LMSSetValue: function (k, v) {
      if (k === 'cmi.suspend_data') { lies(); fremd = String(v); return schreibe(); }
      return echt.LMSSetValue(k, v);
    },
    LMSGetLastError: function () { return echt.LMSGetLastError(); },
    LMSGetErrorString: function (c) { return echt.LMSGetErrorString(c); },
    LMSGetDiagnostic: function (c) { return echt.LMSGetDiagnostic(c); },
  };

  function meta(name) {
    var m = document.querySelector('meta[name="' + name + '"]');
    return m ? Number(m.getAttribute('content')) : NaN;
  }

  function schluessel(st) {
    var id = (st.object && st.object.id) || '';
    var m = /subContentId=([^&#]+)/.exec(id);
    return m ? m[1].replace(/-/g, '').slice(0, 8) : id; // kurz, damit Platz für den Lernstand bleibt
  }

  function melde() {
    var max = meta('h5p-zwischenstand-max');
    if (!(max > 0)) return;
    var summe = 0;
    for (var k in punkte) if (Object.prototype.hasOwnProperty.call(punkte, k)) summe += Number(punkte[k]) || 0;
    var raw = Math.min(100, Math.round((summe / max) * 10000) / 100);
    var grenze = Number(echt.LMSGetValue('cmi.student_data.mastery_score'));
    if (!(grenze >= 0 && grenze <= 100)) grenze = meta('h5p-scorm-pass-mark');
    echt.LMSSetValue('cmi.core.score.min', '0');
    echt.LMSSetValue('cmi.core.score.max', '100');
    echt.LMSSetValue('cmi.core.score.raw', String(raw));
    var status = String(echt.LMSGetValue('cmi.core.lesson_status') || '');
    // Bestanden, sobald die Grenze erreicht ist; vorher «in Arbeit». Ein «failed» setzt erst der
    // abgesendete Bericht (scorm.js), nie ein Zwischenstand.
    if (grenze >= 0 && raw >= grenze) echt.LMSSetValue('cmi.core.lesson_status', 'passed');
    else if (status !== 'passed' && status !== 'failed' && status !== 'completed') echt.LMSSetValue('cmi.core.lesson_status', 'incomplete');
    schreibe();
    echt.LMSCommit('');
  }

  function verbinde() {
    var player = document.querySelector('h5p-player');
    if (!player) return;
    // Kurzfragen (SingleChoiceSet 1.11) werten die einzelne Antwort nach ihrem Platz in der gemischten Liste statt nach
    // richtig oder falsch (single-choice-set.js: userResponses = currentIndex). Diese Meldungen erreichen darum weder
    // den Zwischenstand noch die Einzelresultate von scorm.js. Es zählt der Schluss des Sets, dort stimmt die Summe.
    var sets = {};
    var kategorie = function (st) { return JSON.stringify((st.context && st.context.contextActivities && st.context.contextActivities.category) || ''); };
    document.addEventListener('xapi', function (ev) {
      var st = ev.detail && ev.detail.statement;
      if (!st || !st.object) return;
      if (/H5P\.SingleChoiceSet/.test(kategorie(st))) { sets[st.object.id] = true; return; }
      var eltern = st.context && st.context.contextActivities && st.context.contextActivities.parent;
      if (/\/answered$/.test((st.verb && st.verb.id) || '') && eltern && eltern[0] && sets[eltern[0].id]) ev.stopImmediatePropagation();
    }, true);
    player.addEventListener('xapi', function (ev) {
      var d = ev.detail || {};
      var st = d.statement;
      if (!st || !st.result || !st.result.score || typeof st.result.score.raw !== 'number') return;
      var verb = (st.verb && st.verb.id) || '';
      // Memory und Kurzfragen melden ihre Punkte am Schluss mit «completed».
      var schluss = /\/completed$/.test(verb) && /H5P\.(MemoryGame|SingleChoiceSet)/.test(kategorie(st));
      if (!schluss && !/\/answered$/.test(verb)) return;
      var def = (st.object && st.object.definition) || {};
      if (!schluss && (!def.interactionType || def.interactionType === 'compound')) return;
      var ctx = st.context && st.context.contextActivities;
      if (!ctx || !ctx.parent || !ctx.parent.length) return; // der Inhalt selbst, nicht eine Frage
      lies();
      punkte[schluessel(st)] = st.result.score.raw;
      melde();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', verbinde);
  else verbinde();
})();
