/*
 * Regler-Modell: ein kleines Rechenmodell. Lernende drehen an Reglern, sehen sofort die Wirkung auf mehrere Ergebnisse
 * und versuchen, alle Ziele gleichzeitig zu erreichen. Die Formeln liest ein eigener, kleiner Parser (kein eval).
 * Antwort im Lernstand: die Reglerwerte als Liste, z. B. [8, 40, 300]. Punkte: einer pro erreichtem Ziel.
 */
(function () {
  'use strict';
  var h = Kurslab.hilfe, ST = new WeakMap(), EPS = 1e-9, MAXREGLER = 6, MAXZIELE = 8;
  var FUNKTIONEN = { min: [1, 99], max: [1, 99], runden: [1, 2], abrunden: [1, 1], aufrunden: [1, 1], abs: [1, 1], wenn: [3, 3] };
  var NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;

  function runde(x, st) { if (!isFinite(x)) return x; var f = Math.pow(10, st || 0); return Math.round(x * f + (x >= 0 ? EPS : -EPS)) / f; }
  function stellenVon(zahlen) { var n = 0; zahlen.forEach(function (z) { var t = String(z), i = t.indexOf('.'); if (i >= 0) n = Math.max(n, t.length - i - 1); }); return n; }
  function zahl(v, st) {
    if (!isFinite(v)) return '–';
    var r = Number(v.toFixed(st)); if (r === 0) r = 0;
    return r.toLocaleString('de-CH', { maximumFractionDigits: st, minimumFractionDigits: 0 }).replace('-', '−');
  }
  function mitEinheit(text, einheit) { return einheit ? text + ' ' + einheit : text; }

  // ---- Formeln: + - * / ^ ( ), Vergleiche, min max runden abrunden aufrunden abs wenn ----
  function lexen(roh) {
    var text = roh.replace(/−/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/≠/g, '!='), aus = [], i = 0, m;
    while (i < text.length) {
      var rest = text.slice(i);
      if (/^\s/.test(rest)) { i++; continue; }
      if ((m = /^(\d+(\.\d+)?|\.\d+)/.exec(rest))) aus.push({ art: 'zahl', wert: Number(m[0]) });
      else if ((m = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(rest))) aus.push({ art: 'name', wert: m[0] });
      else if ((m = /^(<=|>=|==|!=|<>|[<>=+\-*\/^();,])/.exec(rest))) aus.push({ art: 'zeichen', wert: m[0] });
      else throw new Error(rest[0] === '%' ? 'Das Prozentzeichen kennt die Formel nicht. «5 % von x» schreiben Sie als x * 5 / 100.' : 'Das Zeichen «' + rest[0] + '» kann die Formel nicht lesen.');
      i += m[0].length;
    }
    return aus;
  }
  // namen: erlaubte Kürzel (Regler und frühere Ergebnisse), spaeter: Kürzel späterer Ergebnisse (nur für die Fehlermeldung)
  function kompiliere(text, namen, spaeter) {
    if (!text.trim()) throw new Error('Die Formel ist leer.');
    if (text.length > 300) throw new Error('Die Formel ist zu lang (höchstens 300 Zeichen). Teilen Sie sie in zwei Ergebnisse.');
    var tok = lexen(text), p = 0, benutzt = [];
    function fehler(t) { throw new Error(t); }
    function ist(w) { var t = tok[p]; return !!t && t.art === 'zeichen' && t.wert === w; }
    function nimm() { return tok[p++]; }
    function aufruf(fn, a) {
      if (fn === 'wenn') return function (e) { return a[0](e) ? a[1](e) : a[2](e); };
      if (fn === 'min' || fn === 'max') return function (e) { return Math[fn].apply(null, a.map(function (x) { return x(e); })); };
      if (fn === 'runden') return function (e) { return runde(a[0](e), a[1] ? a[1](e) : 0); };
      if (fn === 'abrunden') return function (e) { return Math.floor(a[0](e) + EPS); };
      if (fn === 'aufrunden') return function (e) { return Math.ceil(a[0](e) - EPS); };
      return function (e) { return Math.abs(a[0](e)); };
    }
    function atom() {
      var t = nimm(); if (!t) fehler('Die Formel hört zu früh auf. Es fehlt eine Zahl oder ein Kürzel.');
      if (t.art === 'zahl') return function () { return t.wert; };
      if (t.art === 'name') {
        if (ist('(')) {
          nimm(); var spec = FUNKTIONEN[t.wert];
          if (!spec) fehler(namen.indexOf(t.wert) >= 0 ? '«' + t.wert + '» ist ein Kürzel, keine Funktion. Fehlt ein Malzeichen: ' + t.wert + ' * (…)?' : '«' + t.wert + '» ist keine Funktion. Es gibt: ' + Object.keys(FUNKTIONEN).join(', ') + '.');
          var args = []; if (!ist(')')) { args.push(vergleich()); while (ist(';') || ist(',')) { nimm(); args.push(vergleich()); } }
          if (!ist(')')) fehler('Bei «' + t.wert + '(» fehlt die schliessende Klammer.');
          nimm();
          if (args.length < spec[0] || args.length > spec[1]) fehler('«' + t.wert + '» braucht ' + (spec[0] === spec[1] ? spec[0] : spec[1] === 99 ? 'mindestens ' + spec[0] : spec[0] + ' bis ' + spec[1]) + ' Werte, hier sind es ' + args.length + '.');
          return aufruf(t.wert, args);
        }
        if (FUNKTIONEN[t.wert]) fehler('«' + t.wert + '» ist eine Funktion; danach muss eine Klammer folgen: ' + t.wert + '(…).');
        if (namen.indexOf(t.wert) < 0) fehler(spaeter.indexOf(t.wert) >= 0 ? 'Das Ergebnis «' + t.wert + '» steht weiter unten. Ein Ergebnis darf nur Regler und Ergebnisse darüber benutzen.' : 'Das Kürzel «' + t.wert + '» gibt es nicht. Bekannt sind: ' + (namen.join(', ') || 'keines') + '.');
        if (benutzt.indexOf(t.wert) < 0) benutzt.push(t.wert);
        return function (e) { return e[t.wert]; };
      }
      if (t.wert === '(') { var x = vergleich(); if (!ist(')')) fehler('Eine Klammer wird nicht geschlossen.'); nimm(); return x; }
      return fehler(t.wert === ',' || t.wert === ';' ? 'Ein Komma oder Strichpunkt gehört nur zwischen die Werte einer Funktion. Dezimalzahlen schreiben Sie mit Punkt (0.8).' : 'Das Zeichen «' + t.wert + '» steht an der falschen Stelle.');
    }
    function potenz() { var b = atom(); if (ist('^')) { nimm(); var x = einstellig(); return function (e) { return Math.pow(b(e), x(e)); }; } return b; }
    function einstellig() { if (ist('-')) { nimm(); var x = einstellig(); return function (e) { return -x(e); }; } if (ist('+')) { nimm(); return einstellig(); } return potenz(); }
    function produkt() {
      var l = einstellig();
      while (ist('*') || ist('/')) { var mal = nimm().wert === '*', r = einstellig(); l = (function (a, b) { return mal ? function (e) { return a(e) * b(e); } : function (e) { return a(e) / b(e); }; })(l, r); }
      return l;
    }
    function summe() {
      var l = produkt();
      while (ist('+') || ist('-')) { var plus = nimm().wert === '+', r = produkt(); l = (function (a, b) { return plus ? function (e) { return a(e) + b(e); } : function (e) { return a(e) - b(e); }; })(l, r); }
      return l;
    }
    function vergleich() {
      var l = summe(), t = tok[p];
      if (t && t.art === 'zeichen' && /^(<|>|<=|>=|==|=|!=|<>)$/.test(t.wert)) {
        nimm(); var r = summe(), op = t.wert;
        return function (e) {
          var a = l(e), b = r(e);
          return (op === '<' ? a < b - EPS : op === '>' ? a > b + EPS : op === '<=' ? a <= b + EPS : op === '>=' ? a >= b - EPS : op === '==' || op === '=' ? Math.abs(a - b) <= EPS : Math.abs(a - b) > EPS) ? 1 : 0;
        };
      }
      return l;
    }
    var f = vergleich();
    if (p < tok.length) { var r = tok[p]; fehler(r.wert === ',' || r.wert === ';' ? 'Ein Komma oder Strichpunkt gehört nur zwischen die Werte einer Funktion. Dezimalzahlen schreiben Sie mit Punkt (0.8).' : 'Vor «' + r.wert + '» fehlt ein Rechenzeichen (+ - * /).'); }
    return { f: f, benutzt: benutzt };
  }

  // ---- Ziele ----
  function zielLesen(text) {
    var t = h.knapp(text).replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/,/g, '.'), m;
    if ((m = /^(>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/.exec(t))) return { op: m[1], a: Number(m[2]) };
    if ((m = /^(-?\d+(?:\.\d+)?)\s+bis\s+(-?\d+(?:\.\d+)?)$/.exec(t)) && Number(m[1]) <= Number(m[2])) return { op: 'bis', a: Number(m[1]), b: Number(m[2]) };
    return null;
  }
  function zielOk(z, v) {
    if (!isFinite(v)) return false;
    return z.op === '>=' ? v >= z.a - EPS : z.op === '<=' ? v <= z.a + EPS : z.op === '>' ? v > z.a + EPS : z.op === '<' ? v < z.a - EPS : v >= z.a - EPS && v <= z.b + EPS;
  }
  function zielText(z, einheit) {
    var e = function (v) { return mitEinheit(zahl(v, 2), einheit); };
    return z.op === '>=' ? 'mindestens ' + e(z.a) : z.op === '<=' ? 'höchstens ' + e(z.a) : z.op === '>' ? 'mehr als ' + e(z.a) : z.op === '<' ? 'weniger als ' + e(z.a) : 'zwischen ' + e(z.a) + ' und ' + e(z.b);
  }

  // ---- Rechnen ----
  function ausrechnen(m, werte) {
    var env = {};
    m.regler.forEach(function (r, i) { env[r.k] = werte[i]; });
    return m.erg.map(function (x) {
      var v = x.f(env); if (!isFinite(v)) v = NaN; env[x.k] = v;
      var anzeige = runde(v, x.stellen); return { wert: v, ok: x.ziel ? zielOk(x.ziel, anzeige) : null };
    });
  }
  var zaehle = function (aus) { return aus.filter(function (a) { return a.ok === true; }).length; };
  function ecken(m) {
    var aus = []; for (var b = 0; b < (1 << m.regler.length); b++) aus.push(m.regler.map(function (r, i) { return b & (1 << i) ? r.bis : r.von; }));
    return aus;
  }
  function einrasten(r, v) {
    var x = r.von + Math.round((v - r.von) / r.schritt) * r.schritt;
    return Number(Math.min(r.bis, Math.max(r.von, x)).toFixed(r.dez));
  }
  var schluessel = function (werte) { return JSON.stringify(werte); };

  // ---- Aufbau lesen und prüfen ----
  function lesenAufbau(s, k) {
    var fehl = [];
    function bef(t) { fehl.push(t); h.befund('«' + k + '»: ' + t); }
    var rListen = h.alle('[data-regler]', s), eListen = h.alle('[data-ergebnisse]', s);
    if (rListen.length !== 1) bef('Es braucht genau eine Liste <ul data-regler> mit den Reglern, hier sind es ' + rListen.length + '.');
    if (eListen.length !== 1) bef('Es braucht genau eine Liste <ul data-ergebnisse> mit den Ergebnissen, hier sind es ' + eListen.length + '.');
    if (fehl.length) return null;
    var rli = h.alle(':scope > li', rListen[0]), eli = h.alle(':scope > li', eListen[0]);
    if (rli.length < 2 || rli.length > MAXREGLER) bef('Ein Modell hat 2 bis ' + MAXREGLER + ' Regler, hier sind es ' + rli.length + '. Mit einem Regler gibt es nichts abzuwägen.');
    if (eli.length < 2) bef('Es braucht mindestens zwei Ergebnisse (<li data-formel>).');

    function zahlAttr(el, a, wo, pflicht, sonst) {
      var w = el.getAttribute(a);
      if (w === null || !w.trim()) { if (pflicht) bef(wo + ': ' + a + ' fehlt.'); return sonst; }
      if (!/^\s*-?\d+([.,]\d+)?\s*$/.test(w)) { bef(wo + ': ' + a + '="' + w + '" ist keine Zahl (Dezimalzahlen mit Punkt).'); return sonst; }
      return Number(w.replace(',', '.'));
    }
    var m = { regler: [], erg: [], ziele: 0 }, kuerzel = [];
    var alleRegler = rli.map(function (li) { return li.getAttribute('data-kuerzel') || ''; }), alleErg = eli.map(function (li) { return li.getAttribute('data-kuerzel') || ''; }).filter(Boolean);
    function kuerzelPruefen(wert, wo, pflicht) {
      if (!wert) { if (pflicht) bef(wo + ': data-kuerzel fehlt (ein kurzes Wort ohne Leerzeichen, z. B. job).'); return null; }
      if (!NAME.test(wert)) { bef(wo + ': data-kuerzel="' + wert + '" muss mit einem Buchstaben beginnen und darf nur Buchstaben, Ziffern und _ enthalten.'); return null; }
      if (FUNKTIONEN[wert]) { bef(wo + ': «' + wert + '» ist der Name einer Funktion und kann kein Kürzel sein.'); return null; }
      if (kuerzel.indexOf(wert) >= 0) { bef(wo + ': Das Kürzel «' + wert + '» gibt es schon.'); return null; }
      kuerzel.push(wert); return wert;
    }
    rli.forEach(function (li, n) {
      var name = h.knapp(li.textContent), wo = 'Regler ' + (name ? '«' + name + '»' : (n + 1));
      if (!name) bef(wo + ' hat keinen Namen (Text im <li>).');
      var kz = kuerzelPruefen(li.getAttribute('data-kuerzel') || '', wo, true);
      var von = zahlAttr(li, 'data-von', wo, true), bis = zahlAttr(li, 'data-bis', wo, true), schritt = zahlAttr(li, 'data-schritt', wo, false, 1), start = zahlAttr(li, 'data-start', wo, true), muster = zahlAttr(li, 'data-muster', wo, true);
      var r = { k: kz || 'regler' + n, name: name || 'Regler ' + (n + 1), info: h.knapp(li.getAttribute('data-info') || ''), einheit: h.knapp(li.getAttribute('data-einheit') || ''), von: von, bis: bis, schritt: schritt, start: start, muster: muster };
      if (von !== undefined && bis !== undefined) {
        if (!(von < bis)) bef(wo + ': data-von muss kleiner sein als data-bis.');
        else if (!(schritt > 0)) bef(wo + ': data-schritt muss grösser als 0 sein.');
        else {
          var raster = function (v) { var q = (v - von) / schritt; return Math.abs(q - Math.round(q)) < 1e-6; };
          if (!raster(bis)) bef(wo + ': Von «' + von + '» bis «' + bis + '» geht nicht auf in Schritten von ' + schritt + '.');
          [['data-start', start], ['data-muster', muster]].forEach(function (p) {
            if (p[1] === undefined) return;
            if (p[1] < von || p[1] > bis) bef(wo + ': ' + p[0] + '="' + p[1] + '" liegt ausserhalb von ' + von + ' bis ' + bis + '.');
            else if (!raster(p[1])) bef(wo + ': ' + p[0] + '="' + p[1] + '" lässt sich mit dem Regler nicht einstellen (Schritt ' + schritt + ' ab ' + von + ').');
          });
          if ((bis - von) / schritt > 5000) bef(wo + ': Der Schritt ist zu klein, der Regler hätte über 5000 Stellungen.');
        }
      }
      r.dez = stellenVon([von, bis, schritt]); m.regler.push(r);
    });
    var namenBisher = m.regler.map(function (r) { return r.k; });
    eli.forEach(function (li, n) {
      var name = h.knapp(li.textContent), wo = 'Ergebnis ' + (name ? '«' + name + '»' : (n + 1));
      if (!name) bef(wo + ' hat keinen Namen (Text im <li>).');
      var kz = kuerzelPruefen(li.getAttribute('data-kuerzel') || '', wo, false);
      var x = { k: kz || '_e' + n, name: name || 'Ergebnis ' + (n + 1), einheit: h.knapp(li.getAttribute('data-einheit') || ''), hinweis: h.knapp(li.getAttribute('data-hinweis') || ''), formel: li.getAttribute('data-formel') || '', ziel: null, benutzt: [] };
      var st = li.getAttribute('data-stellen'); x.stellen = st === null || st === '' ? 2 : Number(st);
      if (!(x.stellen >= 0 && x.stellen <= 6 && x.stellen % 1 === 0)) { bef(wo + ': data-stellen="' + st + '" ist keine ganze Zahl von 0 bis 6.'); x.stellen = 2; }
      if (!x.formel.trim()) { bef(wo + ': data-formel fehlt.'); x.f = function () { return NaN; }; }
      else {
        try {
          var spaeter = alleErg.filter(function (q) { return namenBisher.indexOf(q) < 0; }).concat(alleRegler.filter(function (q) { return namenBisher.indexOf(q) < 0; }));
          var c = kompiliere(x.formel, namenBisher, spaeter); x.f = c.f; x.benutzt = c.benutzt;
        } catch (e) { bef(wo + ', Formel «' + x.formel + '»: ' + e.message); x.f = function () { return NaN; }; }
      }
      if (li.hasAttribute('data-ziel')) {
        x.ziel = zielLesen(li.getAttribute('data-ziel'));
        if (!x.ziel) bef(wo + ': data-ziel="' + li.getAttribute('data-ziel') + '" ist kein Vergleich. Erlaubt: «>= 1500», «<= 5», «> 0», «< 10» oder «10 bis 20».'); else m.ziele++;
      }
      ['data-von', 'data-bis'].forEach(function (a) { x[a === 'data-von' ? 'von' : 'bis'] = zahlAttr(li, a, wo, false, undefined); });
      m.erg.push(x); if (kz) namenBisher.push(kz); // ohne data-kuerzel darf keine Formel das Ergebnis benutzen
    });
    if (m.ziele < 2 && !fehl.length) bef('Es braucht mindestens zwei Ziele (data-ziel). Mit einem einzigen Ziel muss niemand abwägen.');
    if (m.ziele > MAXZIELE) bef('Mehr als ' + MAXZIELE + ' Ziele sind zu viel auf einmal, hier sind es ' + m.ziele + '.');
    if (fehl.length) return null;

    // Abhängigkeiten: von welchen Reglern hängt ein Ergebnis ab (für den Hinweis)?
    var abh = {}; m.erg.forEach(function (x) {
      var set = []; x.benutzt.forEach(function (n) { if (abh[n]) abh[n].forEach(function (q) { if (set.indexOf(q) < 0) set.push(q); }); else if (set.indexOf(n) < 0) set.push(n); });
      abh[x.k] = set; x.regler = m.regler.filter(function (r) { return set.indexOf(r.k) >= 0; }).map(function (r) { return r.name; });
    });

    // Rechenproben: nichts ist keine Zahl, Startwerte erfüllen nicht alles, die Musterlösung schon, jeder Regler wirkt
    var starts = m.regler.map(function (r) { return r.start; }), muster = m.regler.map(function (r) { return r.muster; });
    var beschreibe = function (w) { return m.regler.map(function (r, i) { return r.name + ' ' + zahl(w[i], r.dez) + (r.einheit ? ' ' + r.einheit : ''); }).join(', '); };
    ecken(m).concat([starts, muster]).forEach(function (w) {
      ausrechnen(m, w).forEach(function (a, i) { if (!isFinite(a.wert)) bef('Das Ergebnis «' + m.erg[i].name + '» ist bei «' + beschreibe(w) + '» keine Zahl (Division durch null?).'); });
    });
    // Auch zwischen den Ecken kann etwas keine Zahl sein (1 / (x - 5)): jeden Regler einzeln durchfahren
    var gemeldet = {};
    m.regler.forEach(function (r, i) {
      var n = Math.round((r.bis - r.von) / r.schritt), gross = Math.max(1, Math.floor(n / 400));
      [starts, muster].forEach(function (basis) {
        for (var q = 0; q <= n; q += gross) {
          var w = basis.slice(); w[i] = einrasten(r, r.von + q * r.schritt);
          ausrechnen(m, w).forEach(function (a, j) { var id = i + '|' + j; if (!isFinite(a.wert) && !gemeldet[id]) { gemeldet[id] = true; bef('Das Ergebnis «' + m.erg[j].name + '» ist bei «' + beschreibe(w) + '» keine Zahl (Division durch null?).'); } });
        }
      });
    });
    if (fehl.length) return null;
    var aStart = ausrechnen(m, starts), aMuster = ausrechnen(m, muster);
    if (zaehle(aStart) >= m.ziele) bef('Die Startwerte (' + beschreibe(starts) + ') erfüllen schon alle ' + m.ziele + ' Ziele. Dann gibt es nichts zu tun: Setzen Sie data-start anders.');
    if (zaehle(aMuster) < m.ziele) bef('Die Musterlösung (' + beschreibe(muster) + ') erreicht nur ' + zaehle(aMuster) + ' von ' + m.ziele + ' Zielen. Nicht erreicht: ' + m.erg.filter(function (x, i) { return aMuster[i].ok === false; }).map(function (x, i) { var j = m.erg.indexOf(x); return '«' + x.name + '» (' + zahl(aMuster[j].wert, x.stellen) + ', Ziel ' + zielText(x.ziel, x.einheit) + ')'; }).join('; ') + '. Prüfen Sie data-muster, die Formeln und die Ziele.');
    m.regler.forEach(function (r, i) {
      var lo = starts.slice(), hi = starts.slice(); lo[i] = r.von; hi[i] = r.bis; var a = ausrechnen(m, lo), b = ausrechnen(m, hi);
      if (a.every(function (q, j) { return Math.abs(q.wert - b[j].wert) < EPS; })) bef('Der Regler «' + r.name + '» verändert kein Ergebnis. Kommt sein Kürzel «' + r.k + '» in einer Formel vor?');
    });
    // Bereich der Balken: aus den Ecken des Modells, wenn die Lehrperson nichts angibt
    var alle = ecken(m).map(function (w) { return ausrechnen(m, w); });
    m.erg.forEach(function (x, i) {
      var werte = alle.map(function (a) { return a[i].wert; }); if (x.ziel) { werte.push(x.ziel.a); if (x.ziel.op === 'bis') werte.push(x.ziel.b); }
      if (x.von === undefined) x.von = Math.min.apply(null, werte); if (x.bis === undefined) x.bis = Math.max.apply(null, werte);
      if (!(x.von < x.bis)) { if (x.von !== undefined && x.bis !== undefined && x.von > x.bis) bef('Ergebnis «' + x.name + '»: data-von ist grösser als data-bis.'); x.bis = x.von + 1; }
    });
    if (fehl.length) return null;
    m.starts = starts; m.muster = muster; m.listen = [rListen[0], eListen[0]]; return m;
  }

  // ---- Bedienelemente ----
  function bauen(s, k, m) {
    var feld = h.neu('div', null, 'rg-feld'), spalten = h.neu('div', null, 'rg-spalten'), sr = h.neu('div', null, 'rg-regler'), se = h.neu('div', null, 'rg-ergebnisse');
    sr.setAttribute('role', 'group'); sr.setAttribute('aria-label', 'Regler'); se.setAttribute('role', 'group'); se.setAttribute('aria-label', 'Ergebnisse');
    m.regler.forEach(function (r, i) {
      var id = 'rg-' + k + '-' + i, karte = h.neu('div', null, 'rg-r'), kopf = h.neu('div', null, 'rg-kopf'), name = h.neu('label', r.name, 'rg-name'), zf = h.neu('span', null, 'rg-zahlfeld');
      var num = document.createElement('input'), rng = document.createElement('input'), mit = function (v) { return mitEinheit(zahl(v, r.dez), r.einheit); };
      name.setAttribute('for', id + '-r');
      rng.type = 'range'; rng.id = id + '-r'; rng.min = r.von; rng.max = r.bis; rng.step = r.schritt; rng.value = r.start;
      num.type = 'number'; num.id = id + '-z'; num.min = r.von; num.max = r.bis; num.step = r.schritt; num.value = r.start; num.setAttribute('inputmode', r.dez ? 'decimal' : 'numeric'); num.setAttribute('aria-label', r.name + ', Zahl eingeben');
      zf.append(num); if (r.einheit) zf.append(h.neu('span', r.einheit, 'rg-einheit'));
      kopf.append(name, zf); karte.append(kopf);
      if (r.info) { var info = h.neu('p', r.info, 'rg-info'); info.id = id + '-i'; rng.setAttribute('aria-describedby', info.id); karte.append(info); }
      var enden = h.neu('div', null, 'rg-enden'); enden.setAttribute('aria-hidden', 'true'); enden.append(h.neu('span', mit(r.von)), h.neu('span', mit(r.bis)));
      karte.append(rng, enden); sr.append(karte); r.num = num; r.rng = rng; r.mit = mit; rng.setAttribute('aria-valuetext', mit(r.start));
      rng.addEventListener('input', function () { setze(m, i, Number(rng.value), 'rng'); });
      num.addEventListener('input', function () { if (num.value === '' || !isFinite(Number(num.value))) return; setze(m, i, Number(num.value), 'num'); });
      num.addEventListener('change', function () { num.value = String(m.werte[i]); });
    });
    m.erg.forEach(function (x) {
      var karte = h.neu('div', null, 'rg-e'), wert = h.neu('p', null, 'rg-wert'), balken = h.neu('div', null, 'rg-balken');
      x.zahlEl = h.neu('span', null, 'rg-zahl'); wert.append(x.zahlEl); if (x.einheit) wert.append(' ', h.neu('span', x.einheit, 'rg-ein'));
      balken.setAttribute('aria-hidden', 'true'); x.fuellEl = h.neu('span', null, 'rg-fuell'); balken.append(x.fuellEl);
      var pos = function (v) { return Math.max(0, Math.min(100, (v - x.von) / (x.bis - x.von) * 100)); };
      if (x.ziel) {
        var zone = h.neu('span', null, 'rg-zone'), a = pos(x.ziel.a), links = x.ziel.op === '>=' || x.ziel.op === '>' || x.ziel.op === 'bis', rechts = x.ziel.op === '<=' || x.ziel.op === '<' || x.ziel.op === 'bis';
        var von = x.ziel.op === '<=' || x.ziel.op === '<' ? 0 : a, bis = x.ziel.op === 'bis' ? pos(x.ziel.b) : x.ziel.op === '<=' || x.ziel.op === '<' ? a : 100;
        zone.style.left = von + '%'; zone.style.width = Math.max(0.5, bis - von) + '%'; zone.setAttribute('data-kante', links && rechts ? 'beide' : links ? 'links' : 'rechts'); balken.append(zone);
      }
      karte.append(h.neu('p', x.name, 'rg-ename'), wert, balken);
      if (x.ziel) { x.zielEl = h.neu('p', null, 'rg-ziel'); karte.append(x.zielEl); } else karte.setAttribute('data-stand', 'frei');
      x.pos = pos; x.karte = karte; se.append(karte);
    });
    m.stand = h.neu('p', null, 'rg-stand'); m.stand.setAttribute('role', 'status');
    var zurueck = h.neu('button', 'Startwerte', 'rg-zurueck'); zurueck.setAttribute('aria-label', 'Alle Regler auf die Startwerte zurücksetzen');
    zurueck.onclick = function () { m.werte = m.starts.slice(); zeigeWerte(m); zeichne(m); melden(m, true); };
    sr.append(zurueck); spalten.append(sr, se); feld.append(spalten, m.stand);
    m.listen[0].replaceWith(feld); m.listen[1].remove();
  }
  function zeigeWerte(m) { m.regler.forEach(function (r, i) { r.rng.value = m.werte[i]; r.num.value = m.werte[i]; r.rng.setAttribute('aria-valuetext', r.mit(m.werte[i])); }); }
  function zeichne(m) {
    var aus = ausrechnen(m, m.werte);
    m.erg.forEach(function (x, i) {
      var a = aus[i], v = runde(a.wert, x.stellen);
      x.zahlEl.textContent = zahl(a.wert, x.stellen); x.fuellEl.style.width = (isFinite(a.wert) ? x.pos(a.wert) : 0) + '%';
      if (x.ziel) { x.karte.setAttribute('data-stand', a.ok ? 'ok' : 'offen'); x.zielEl.textContent = 'Ziel: ' + zielText(x.ziel, x.einheit) + (a.ok ? ' · erreicht ✓' : ' · noch nicht erreicht'); }
    });
    return aus;
  }
  function melden(m, sofort) {
    clearTimeout(m.zeit);
    var text = function () {
      var n = zaehle(ausrechnen(m, m.werte)), t = 'Ziele erreicht: ' + n + ' von ' + m.ziele + '.';
      if (m.geprueft !== null && m.geprueft !== schluessel(m.werte)) t += ' Die geänderten Werte sind noch nicht geprüft.';
      m.stand.textContent = t;
    };
    if (sofort) text(); else m.zeit = setTimeout(text, 350);
  }
  function setze(m, i, v, quelle) {
    var r = m.regler[i]; v = einrasten(r, v); m.werte[i] = v; m.beruehrt = true;
    if (quelle !== 'rng') r.rng.value = v; if (quelle !== 'num') r.num.value = v; r.rng.setAttribute('aria-valuetext', r.mit(v));
    zeichne(m); melden(m, false);
  }
  function pruefeAntwort(m, a) {
    if (!Array.isArray(a) || a.length !== m.regler.length || a.some(function (v) { return typeof v !== 'number' || !isFinite(v); })) throw new Error('Der alte Stand passt nicht mehr zu den Reglern.');
    return a.map(function (v, i) { return einrasten(m.regler[i], v); });
  }
  // Eingabe wie ein Mensch: Zahl ins Zahlenfeld schreiben
  function eingeben(r, v) {
    r.num.value = String(v); r.num.dispatchEvent(new Event('input', { bubbles: true })); r.num.dispatchEvent(new Event('change', { bubbles: true }));
  }

  Kurslab.typ('regler-modell', {
    knopf: 'Prüfen',
    max: function (s) { var m = ST.get(s); return m ? m.ziele : 0; },
    bereit: function (s, k) {
      var m = lesenAufbau(s, k); if (!m) return;
      m.werte = m.starts.slice(); m.beruehrt = false; m.geprueft = null; m.zeit = null; bauen(s, k, m); zeichne(m); melden(m, true); ST.set(s, m);
    },
    lesen: function (s) { var m = ST.get(s); return m && m.beruehrt ? m.werte.slice() : null; },
    leer: function () { return 'Drehen Sie zuerst an einem Regler. Danach können Sie prüfen, welche Ziele Sie erreicht haben.'; },
    setzen: function (s, a) { var m = ST.get(s); m.werte = pruefeAntwort(m, a); m.beruehrt = true; zeigeWerte(m); zeichne(m); },
    werten: function (s, a) {
      var m = ST.get(s), w = pruefeAntwort(m, a), aus = ausrechnen(m, w), n = zaehle(aus);
      m.werte = w; m.geprueft = schluessel(w); clearTimeout(m.zeit); zeigeWerte(m); zeichne(m); melden(m, true);
      var offen = m.erg.filter(function (x, i) { return aus[i].ok === false; });
      var text = n === m.ziele ? 'Alle ' + m.ziele + ' Ziele erreicht.' : n + ' von ' + m.ziele + ' Zielen erreicht. Noch offen: ' + offen.map(function (x) {
        return '«' + x.name + '» (' + zielText(x.ziel, x.einheit) + '). ' + (x.hinweis || (x.regler.length ? 'Darauf wirken: ' + x.regler.join(', ') + '.' : ''));
      }).join(' ');
      return { punkte: n, von: m.ziele, text: text.trim() };
    },
    alsText: function (s, a) {
      var m = ST.get(s), w = pruefeAntwort(m, a), n = zaehle(ausrechnen(m, w));
      return m.regler.map(function (r, i) { return r.name + ': ' + mitEinheit(zahl(w[i], r.dez), r.einheit); }).join('; ') + ' – ' + n + ' von ' + m.ziele + ' Zielen erreicht';
    },
    loesen: function (s) { var m = ST.get(s); m.regler.forEach(function (r, i) { eingeben(r, m.muster[i]); }); },
    falsch: function (s) {
      // Die beste Antwort, die noch ein Ziel verfehlt: Musterlösung mit einem Regler am Rand, sonst eine Ecke
      var m = ST.get(s), kandidaten = [];
      m.regler.forEach(function (r, i) { [r.von, r.bis].forEach(function (v) { var w = m.muster.slice(); w[i] = v; kandidaten.push(w); }); });
      kandidaten = kandidaten.concat(ecken(m), [m.starts]);
      var beste = null, bestN = -1; kandidaten.forEach(function (w) { var n = zaehle(ausrechnen(m, w)); if (n < m.ziele && n > bestN) { bestN = n; beste = w; } });
      (beste || m.starts).forEach(function (v, i) { eingeben(m.regler[i], v); });
    }
  });
})();
