(function () {
  'use strict';
  var h = Kurslab.hilfe, Z = new WeakMap(), PUNKT = '’';

  // 1200 -> «1’200», 12.5 -> «12,50»
  function zahl(n) {
    n = h.rund(n); var t = String(Math.abs(n)).split('.'), g = t[0].replace(/\B(?=(\d{3})+(?!\d))/g, PUNKT);
    return (n < 0 ? '-' : '') + g + (t[1] ? ',' + (t[1].length < 2 ? t[1] + '0' : t[1]) : '');
  }
  function menge(z, n) { return zahl(n) + ' ' + z.einheit; }
  function num(el, a) { var t = el.getAttribute(a); if (t === null || !String(t).trim()) return NaN; var n = Number(String(t).replace(',', '.')); return isFinite(n) ? n : NaN; }
  function zuBetrag(x, max) { x = Number(x); return isFinite(x) && x > 0 ? Math.min(h.rund(x), max) : 0; }
  function eingabe(z, p) { return zuBetrag(String(p.feld.value).replace(',', '.'), z.betrag); }
  function summe(z) { return h.rund(z.posten.reduce(function (n, p) { return n + eingabe(z, p); }, 0)); }
  // Eine runde Schrittweite, die höchstens 100 Schritte ergibt
  function schrittFuer(betrag) { for (var m = 1; ; m *= 10) for (var f = 0; f < 3; f++) { var s = [1, 2, 5][f] * m; if (betrag / s <= 100) return s; } }
  function stufe(p, x) { return x < p.min ? 'wenig' : p.reich !== null && x >= p.reich ? 'reichlich' : 'genug'; }

  // Der Betrag, der alle Bedingungen erfüllt: erst die Pflichtposten, dann die Wünsche, solange es reicht
  function loesung(z) {
    var w = z.posten.map(function (p) { return p.art === 'pflicht' ? p.min : 0; }), rest = z.betrag - w.reduce(function (a, b) { return a + b; }, 0);
    z.posten.forEach(function (p, i) { if (p.art === 'wunsch' && rest >= p.min) { w[i] = p.min; rest -= p.min; } });
    if (z.alles && rest > 0) w[0] = h.rund(w[0] + rest);
    return w;
  }
  function eintragen(p, x) {
    p.feld.value = String(x);
    p.feld.dispatchEvent(new Event('input', { bubbles: true })); p.feld.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Die Kasse oben: Rest, Balken, Ansage für Screenreader
  function zeichnen(s, laut) {
    var z = Z.get(s), sum = summe(z), rest = h.rund(z.betrag - sum),
      t = rest < 0 ? 'Überzogen um ' + menge(z, -rest) : rest === 0 ? 'Alles verteilt' : 'Noch frei: ' + menge(z, rest);
    z.restEl.textContent = t; z.vonEl.textContent = 'verteilt ' + zahl(sum) + ' von ' + menge(z, z.betrag);
    z.kasse.className = 'kasse' + (rest < 0 ? ' ueber' : rest === 0 ? ' voll' : '');
    z.fuell.style.width = Math.min(100, sum / z.betrag * 100) + '%';
    if (laut) { clearTimeout(z.timer); z.timer = setTimeout(function () { z.ansage.textContent = t + ', ' + z.vonEl.textContent; }, 400); }
  }
  // Nach einer Änderung gilt die Rückmeldung der letzten Prüfung nicht mehr
  function veraltet(s) {
    var z = Z.get(s); if (!z.gezeigt) return; z.gezeigt = false;
    z.posten.forEach(function (p) { p.folge.hidden = true; p.vorgabe.hidden = !z.offen; });
    var rm = s.querySelector('.rm'); if (rm) { rm.textContent = ''; rm.className = 'rm'; }
  }
  function aendern(s, p, richtung) {
    var z = Z.get(s), v = eingabe(z, p), q = z.schritt, n = richtung > 0 ? Math.floor(v / q + 1e-9) * q + q : Math.ceil(v / q - 1e-9) * q - q;
    p.feld.value = String(zuBetrag(n, z.betrag)); veraltet(s); zeichnen(s, true);
  }
  function folge(z, p, x, t) {
    var pf = p.art === 'pflicht', gut = t !== 'wenig';
    p.folge.className = 'folge ' + (gut ? 'gut' : pf ? 'schlecht' : 'neutral');
    p.chip.textContent = t === 'reichlich' ? 'Reichlich bedacht' : pf ? (gut ? 'Pflicht gedeckt' : 'Pflicht nicht gedeckt') : (gut ? 'Wunsch erfüllt' : 'Wunsch nicht erfüllt');
    p.satz.textContent = h.knapp(p.texte[t].textContent);
    p.zahlen.textContent = 'Ihr Betrag: ' + menge(z, x) + ' · Minimum: ' + menge(z, p.min) + (p.reich !== null ? ' · reichlich ab ' + menge(z, p.reich) : '');
    p.folge.hidden = false; p.vorgabe.hidden = false;
  }

  Kurslab.typ('budget-verteilen', {
    knopf: 'Prüfen',
    max: function (s) { return h.alle('li[data-art=pflicht]', s).length + (s.getAttribute('data-alles') === 'ja' ? 1 : 0) || 1; },

    bereit: function (s, k) {
      var z = { posten: [], kaputt: false, gezeigt: false }; Z.set(s, z);
      var bef = function (t) { h.befund('«' + k + '»: ' + t); }, fatal = function (t) { z.kaputt = true; bef(t); };

      z.betrag = num(s, 'data-betrag'); if (!(z.betrag > 0)) fatal('data-betrag fehlt oder ist keine Zahl grösser als 0.');
      z.einheit = (s.getAttribute('data-einheit') || 'Franken').trim();
      if (s.getAttribute('data-schritt') === null) z.schritt = z.betrag > 0 ? schrittFuer(z.betrag) : 1;
      else { z.schritt = num(s, 'data-schritt'); if (!(z.schritt > 0) || (z.betrag > 0 && z.schritt > z.betrag)) { fatal('data-schritt muss eine Zahl grösser als 0 sein, höchstens so gross wie data-betrag.'); z.schritt = 1; } }
      ['data-alles', 'data-offen'].forEach(function (a) { var t = s.getAttribute(a); if (t !== null && !/^(ja|nein)$/.test(t)) bef(a + ' ist «' + t + '», erlaubt sind «ja» und «nein».'); });
      z.alles = s.getAttribute('data-alles') === 'ja'; z.offen = s.getAttribute('data-offen') === 'ja';

      var ul = s.querySelector('ul'); if (!ul) { fatal('braucht eine <ul> mit den Posten, je Posten ein <li>.'); return; }
      var lis = Array.prototype.filter.call(ul.children, function (c) { return c.tagName === 'LI'; });
      if (lis.length < 2) fatal('braucht mindestens zwei Posten (<li>), sonst gibt es nichts zu verteilen.');

      lis.forEach(function (li, n) {
        var b = li.querySelector('b'), name = b ? h.knapp(b.textContent) : '', wo = 'Posten ' + (n + 1) + (name ? ' «' + name + '»' : '') + ': ';
        if (!name) fatal(wo + 'der Name fehlt (erstes <b> im <li>).');
        var min = num(li, 'data-min'); if (!(min > 0)) fatal(wo + 'data-min fehlt oder ist keine Zahl grösser als 0.'); else if (z.betrag > 0 && min > z.betrag) fatal(wo + 'data-min ist grösser als der ganze Betrag.');
        var art = li.getAttribute('data-art'); if (art !== 'pflicht' && art !== 'wunsch') fatal(wo + 'data-art muss «pflicht» oder «wunsch» heissen.');
        var reich = null; if (li.hasAttribute('data-reichlich') && min > 0) { reich = num(li, 'data-reichlich'); if (!(reich > min) || reich > z.betrag) { fatal(wo + 'data-reichlich muss eine Zahl sein, grösser als data-min und höchstens data-betrag.'); reich = null; } }
        var texte = { wenig: li.querySelector('.wenig'), genug: li.querySelector('.genug'), reichlich: li.querySelector('.reichlich') };
        ['wenig', 'genug'].forEach(function (t) { if (!texte[t] || !h.knapp(texte[t].textContent)) fatal(wo + 'braucht <p class="' + t + '"> mit der Folge in Worten.'); });
        if (li.hasAttribute('data-reichlich') && reich !== null && (!texte.reichlich || !h.knapp(texte.reichlich.textContent))) fatal(wo + 'mit data-reichlich braucht der Posten auch <p class="reichlich">.');
        if (texte.reichlich && !li.hasAttribute('data-reichlich')) fatal(wo + '<p class="reichlich"> ohne data-reichlich: Ab welchem Betrag ist es reichlich?');
        z.posten.push({ li: li, name: name || 'Posten ' + (n + 1), min: min, art: art, reich: reich, texte: texte });
      });
      // Die Summen prüfen wir auch bei anderen Fehlern, damit die Lehrperson alles auf einmal sieht
      if (z.betrag > 0 && z.posten.length > 1) {
        var gut = z.posten.filter(function (p) { return p.min > 0; }), pflicht = gut.filter(function (p) { return p.art === 'pflicht'; }),
          sp = pflicht.reduce(function (a, p) { return a + p.min; }, 0), sa = gut.reduce(function (a, p) { return a + p.min; }, 0);
        if (!pflicht.length) bef('Kein Posten ist «pflicht». Punkte gibt es nur für gedeckte Pflichtposten.');
        if (sp > z.betrag) bef('Die Pflichtposten brauchen zusammen ' + menge(z, sp) + ', der Betrag ist nur ' + menge(z, z.betrag) + '. Niemand kann alle Pflichten decken.');
        if (sa <= z.betrag && gut.length === z.posten.length) bef('Alle Minima zusammen (' + menge(z, sa) + ') passen in den Betrag (' + menge(z, z.betrag) + '). Dann gibt es nichts abzuwägen.');
      }
      if (z.kaputt) return;

      // Kasse
      var kasse = h.neu('div', null, 'kasse'), zeile = h.neu('div', null, 'kasse-zeile'), balken = h.neu('div', null, 'balken');
      z.kasse = kasse; z.restEl = h.neu('span', null, 'kasse-rest'); z.vonEl = h.neu('span', null, 'kasse-von'); z.fuell = h.neu('span', null, 'fuell');
      z.ansage = h.neu('p', null, 'ansage'); z.ansage.setAttribute('role', 'status'); balken.setAttribute('aria-hidden', 'true');
      balken.append(z.fuell); zeile.append(z.restEl, z.vonEl); kasse.append(zeile, balken, z.ansage); ul.before(kasse); ul.classList.add('postenliste');

      z.posten.forEach(function (p) {
        var li = p.li; li.classList.add('posten');
        ['wenig', 'genug', 'reichlich'].forEach(function (t) { if (p.texte[t]) p.texte[t].hidden = true; });
        p.vorgabe = h.neu('p', (p.art === 'pflicht' ? 'Pflicht' : 'Wunsch') + ', mindestens ' + menge(z, p.min), 'vorgabe'); p.vorgabe.hidden = !z.offen;
        var zeileE = h.neu('div', null, 'eingabe'), minus = h.neu('button', '−', 'schritt'), plus = h.neu('button', '+', 'schritt'), feld = h.neu('input', null, 'betrag');
        minus.setAttribute('aria-label', p.name + ': ' + menge(z, z.schritt) + ' weniger'); plus.setAttribute('aria-label', p.name + ': ' + menge(z, z.schritt) + ' mehr');
        feld.type = 'number'; feld.min = '0'; feld.max = String(z.betrag); feld.step = String(z.schritt); feld.value = '0'; feld.setAttribute('inputmode', 'decimal');
        feld.setAttribute('aria-label', p.name + ', Betrag in ' + z.einheit);
        p.feld = feld;
        minus.onclick = function () { aendern(s, p, -1); }; plus.onclick = function () { aendern(s, p, 1); };
        feld.oninput = function () { veraltet(s); zeichnen(s, false); };
        feld.onchange = function () { feld.value = String(eingabe(z, p)); veraltet(s); zeichnen(s, true); };
        zeileE.append(minus, feld, plus, h.neu('span', z.einheit, 'einheit'));
        p.folge = h.neu('div', null, 'folge'); p.folge.hidden = true; p.chip = h.neu('strong', null, 'chip'); p.satz = h.neu('p', null, 'satz'); p.zahlen = h.neu('p', null, 'zahlen');
        p.folge.append(p.chip, p.satz, p.zahlen); li.append(p.vorgabe, zeileE, p.folge);
      });
      zeichnen(s, false);
    },

    lesen: function (s) {
      var z = Z.get(s); if (!z || z.kaputt) return null;
      var w = z.posten.map(function (p) { return eingabe(z, p); });
      return w.some(function (x) { return x > 0; }) ? w : null;
    },
    leer: function (s) { var z = Z.get(s); return !z || z.kaputt ? 'Diese Aufgabe ist falsch aufgebaut. Bitte melden Sie es Ihrer Lehrperson.' : 'Bitte verteilen Sie zuerst Ihren Betrag auf die Posten.'; },
    setzen: function (s, a) {
      var z = Z.get(s); if (!z || z.kaputt || !Array.isArray(a) || a.length !== z.posten.length) throw new Error('Der alte Stand passt nicht zur Aufgabe.');
      z.posten.forEach(function (p, i) { p.feld.value = String(zuBetrag(a[i], z.betrag)); }); zeichnen(s, false);
    },

    werten: function (s, a) {
      var z = Z.get(s);
      if (!z || z.kaputt || !Array.isArray(a) || a.length !== z.posten.length) return { punkte: 0, von: 1, text: 'Diese Aufgabe ist falsch aufgebaut. Bitte melden Sie es Ihrer Lehrperson.' };
      var sum = 0, fehlt = [], pflicht = z.posten.filter(function (p) { return p.art === 'pflicht'; }).length;
      z.posten.forEach(function (p, i) {
        var x = zuBetrag(a[i], z.betrag), t = stufe(p, x); sum += x; if (p.art === 'pflicht' && t === 'wenig') fehlt.push('«' + p.name + '»');
        folge(z, p, x, t);
      });
      z.gezeigt = true; sum = h.rund(sum);
      var rest = h.rund(z.betrag - sum), ok1 = !fehlt.length, ok2 = rest >= 0, ok3 = rest === 0, von = pflicht + (z.alles ? 1 : 0), punkte = ok2 ? pflicht - fehlt.length + (z.alles && ok3 ? 1 : 0) : 0, teile = [];
      if (!ok1) teile.push(fehlt.length === 1 ? 'Der Pflichtposten ' + fehlt[0] + ' ist nicht gedeckt.' : 'Die Pflichtposten ' + fehlt.join(', ') + ' sind nicht gedeckt.');
      if (!ok2) teile.push('Sie haben ' + menge(z, -rest) + ' mehr verteilt, als Sie haben. Darum gibt es noch keine Punkte: Nehmen Sie bei einem Posten etwas weg.');
      if (z.alles && ok2 && !ok3) teile.push('Es sind noch ' + menge(z, rest) + ' nicht verteilt.');
      if (ok1 && ok2 && (ok3 || !z.alles)) teile.push('Alle Pflichtposten sind gedeckt' + (z.alles ? ', und der ganze Betrag ist verteilt.' : ', und Sie haben nicht mehr verteilt, als Sie haben.'));
      if (ok2 && !(z.alles && !ok3)) teile.push('Rest: ' + menge(z, rest) + '.');
      if (ok1 && ok2 && (ok3 || !z.alles)) teile.push('Es gibt mehrere gute Verteilungen. Lesen Sie bei jedem Posten, was Ihr Betrag bewirkt.');
      return { punkte: punkte, von: von, text: teile.join(' ') };
    },
    alsText: function (s, a) {
      var z = Z.get(s); if (!z || z.kaputt || !Array.isArray(a)) return '–';
      var sum = 0, t = z.posten.map(function (p, i) { var x = zuBetrag(a[i], z.betrag); sum += x; return p.name + ': ' + zahl(x); }).join('; ');
      return t + '; Rest: ' + menge(z, h.rund(z.betrag - sum));
    },

    loesen: function (s) { var z = Z.get(s), w = loesung(z); z.posten.forEach(function (p, i) { eintragen(p, w[i]); }); },
    // Typischer Denkfehler: alles auf einen Wunsch, die Pflichtposten bleiben leer
    falsch: function (s) {
      var z = Z.get(s), n = z.posten.findIndex(function (p) { return p.art === 'wunsch'; }); if (n < 0) n = z.posten.length - 1;
      z.posten.forEach(function (p, i) { eintragen(p, i === n ? z.betrag : 0); });
    }
  });
})();
