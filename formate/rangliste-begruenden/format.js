(function () {
  'use strict';
  var h = Kurslab.hilfe, zustand = new WeakMap(); // je Aufgabe: { fertig, geprueft }

  function stufen(s) { return (s.getAttribute('data-stufen') || '').split('|').map(h.knapp).filter(Boolean); }
  function eintraege(s) { return h.alle('ul > li', s); }
  // Die Einträge in der Reihenfolge des HTML (nicht der gemischten Anzeige): Danach richten sich die Antworten.
  function geordnet(s) { return h.alle('.rl-eintrag', s).sort(function (a, b) { return Number(a.getAttribute('data-nr')) - Number(b.getAttribute('data-nr')); }); }
  function wahlVon(li) { var r = h.alle('input', li).filter(function (i) { return i.checked; })[0]; return r ? Number(r.value) : -1; }
  // Stufe der Fachperson als Nummer ab 0; -1, wenn das Attribut fehlt oder nicht passt
  function sollVon(li, namen) {
    var v = h.knapp(li.getAttribute('data-stufe'));
    if (/^\d+$/.test(v)) { var n = Number(v) - 1; return n >= 0 && n < namen.length ? n : -1; }
    return v ? namen.map(function (x) { return x.toLowerCase(); }).indexOf(v.toLowerCase()) : -1;
  }
  function punkt(p) { return p === 1 ? '1 Punkt' : h.komma(p) + ' Punkte'; }

  function rm(s) { return s.querySelector('.rm'); }
  // Ergebnisse wegnehmen: nach einer Änderung muss neu geprüft werden
  function zuruecksetzen(s) {
    geordnet(s).forEach(function (x) {
      x.classList.remove('richtig', 'falsch', 'rl-nah'); x.querySelector('.rl-ergebnis').hidden = true;
      h.alle('label', x).forEach(function (l) { l.removeAttribute('data-fach'); });
    });
    var r = rm(s); if (r) { r.textContent = ''; r.className = 'rm'; }
  }
  function auffrischen(s) {
    var namen = stufen(s), l = geordnet(s), da = l.filter(function (x) { return wahlVon(x) >= 0; }).length;
    l.forEach(function (x) {
      var w = wahlVon(x); x.classList.toggle('rl-offen', w < 0); if (w >= 0) x.classList.remove('rl-mahnung');
      x.querySelector('.rl-stand').textContent = w < 0 ? '○ Noch nicht eingeordnet' : '● Eingeordnet: ' + namen[w];
    });
    s.querySelector('.rl-zaehler').textContent = da === l.length ? 'Alle ' + l.length + ' eingeordnet. Jetzt können Sie prüfen.' : 'Eingeordnet: ' + da + ' von ' + l.length;
  }
  function geaendert(s) {
    var z = zustand.get(s); if (!z) return;
    if (z.geprueft) zuruecksetzen(s); else { var r = rm(s); if (r) r.textContent = ''; }
    auffrischen(s);
    // Vor dem ersten Prüfen: Zwischenstand sichern, ohne Punkte. Danach gilt bis zum nächsten Prüfen der geprüfte Stand.
    if (!z.geprueft) z.fertig([0].concat(geordnet(s).map(wahlVon)));
  }

  Kurslab.typ('rangliste-begruenden', {
    knopf: 'Prüfen',
    max: function (s) { return eintraege(s).length; },
    bereit: function (s, k, fertig) {
      var ul = s.querySelector('ul'), namen = stufen(s), fach = h.knapp(s.getAttribute('data-fachperson')), fehler = false;
      var meld = function (t) { fehler = true; h.befund('«' + k + '»: ' + t); };
      if (!ul) return meld('braucht <ul> mit den Einträgen, je Eintrag ein <li>.');
      var li = h.alle(':scope > li', ul);
      if (li.length < 3 || li.length > 12) meld('braucht drei bis zwölf Einträge (<li>), hier sind es ' + li.length + '.');
      if (namen.length < 3 || namen.length > 5) meld('data-stufen braucht drei bis fünf Stufen, mit | getrennt (hier ' + namen.length + '). Bei zwei Stufen gäbe jede falsche Wahl noch einen halben Punkt.');
      if (namen.some(function (x, i) { return namen.indexOf(x) !== i; })) meld('data-stufen nennt eine Stufe zweimal.');
      if (!fach) meld('data-fachperson fehlt: Wer hat die Einordnung gemacht?');
      li.forEach(function (x, n) {
        var was = 'Eintrag ' + (n + 1) + ' («' + h.knapp(x.textContent).slice(0, 30) + '»)';
        if (!h.knapp(x.textContent)) meld('Eintrag ' + (n + 1) + ' hat keinen Text.');
        if (!x.hasAttribute('data-stufe')) meld(was + ': data-stufe fehlt.'); else if (namen.length && sollVon(x, namen) < 0) meld(was + ': data-stufe «' + x.getAttribute('data-stufe') + '» ist keine Nummer von 1 bis ' + namen.length + ' und keine der Stufen.');
        if (!h.knapp(x.getAttribute('data-grund'))) meld(was + ': data-grund fehlt, die Begründung der Fachperson.');
      });
      if (!fehler && li.every(function (x) { return sollVon(x, namen) === sollVon(li[0], namen); })) meld('Alle Einträge haben dieselbe Stufe. Dann gibt es nichts zu vergleichen.');
      if (fehler) return;

      var zaehler = h.neu('p', null, 'rl-zaehler'), regel = h.neu('p', 'Ordnen Sie jeden Eintrag einer Stufe zu. Danach sehen Sie die Einordnung von ' + fach + ' und die Begründung. Punkte je Eintrag: gleiche Stufe 1, eine Stufe daneben 0,5, sonst 0.', 'kk-leise rl-regel');
      zaehler.setAttribute('aria-live', 'polite'); ul.before(regel, zaehler); ul.classList.add('rl-liste');
      li.forEach(function (x, n) {
        var id = 'kk-rl-' + k + '-' + n, text = h.neu('span', h.knapp(x.textContent), 'rl-text'), stand = h.neu('span', null, 'rl-stand'), wahl = h.neu('div', null, 'rl-wahl'), erg = h.neu('div', null, 'rl-ergebnis');
        x.classList.add('rl-eintrag'); x.setAttribute('data-nr', n); text.id = id; wahl.setAttribute('role', 'radiogroup'); wahl.setAttribute('aria-labelledby', id);
        namen.forEach(function (name, i) {
          var l = h.neu('label'), r = h.neu('input'); r.type = 'radio'; r.name = id; r.value = String(i); r.addEventListener('change', function () { geaendert(s); });
          l.append(r, h.neu('span', name, 'rl-name')); wahl.appendChild(l);
        });
        erg.hidden = true; erg.append(h.neu('p', null, 'rl-urteil'), h.neu('p', null, 'rl-grund'));
        x.replaceChildren(stand, text, wahl, erg);
      });
      // Gemischt, je Person fest; nie schon nach Stufen geordnet, sonst verrät die Anzeige die Lösung
      var g = h.mischen(li, k), st = function (x) { return sollVon(x, namen); };
      for (var v = 0; v < g.length && g.every(function (x, i) { return !i || st(g[i - 1]) <= st(x); }); v++) g.push(g.shift());
      g.forEach(function (x) { ul.appendChild(x); });
      zustand.set(s, { fertig: fertig, geprueft: false }); auffrischen(s);
    },
    lesen: function (s) { var w = geordnet(s).map(wahlVon); return w.length && w.every(function (x) { return x >= 0; }) ? [1].concat(w) : null; },
    leer: function (s) {
      var o = geordnet(s).filter(function (x) { return wahlVon(x) < 0; }); o.forEach(function (x) { x.classList.add('rl-mahnung'); });
      var d = h.alle('.rl-eintrag.rl-offen', s).filter(function (x) { return x.getBoundingClientRect().height; })[0]; if (d && d.scrollIntoView) d.scrollIntoView({ block: 'center' });
      return o.length === 1 ? 'Ein Eintrag ist noch nicht eingeordnet. Ordnen Sie ihn ein, dann können Sie prüfen.' : 'Noch ' + o.length + ' Einträge sind nicht eingeordnet. Ordnen Sie alle ein, dann können Sie prüfen.';
    },
    setzen: function (s, a) {
      var l = geordnet(s), namen = stufen(s); if (!Array.isArray(a) || a.length !== l.length + 1) throw new Error('alter Stand');
      l.forEach(function (x, i) { var w = a[i + 1]; if (!(w >= -1 && w < namen.length)) throw new Error('alter Stand'); h.alle('input', x).forEach(function (r, n) { r.checked = n === w; }); });
      auffrischen(s);
    },
    werten: function (s, a) {
      var l = geordnet(s), namen = stufen(s), z = zustand.get(s), summe = 0, anzahl = [0, 0, 0];
      if (!Array.isArray(a) || a.length !== l.length + 1) throw new Error('alter Stand');
      if (a[0] !== 1) return { offen: true, text: '' };
      if (z) z.geprueft = true;
      l.forEach(function (x, i) {
        var w = a[i + 1], soll = sollVon(x, namen); if (!(w >= 0 && w < namen.length)) throw new Error('alter Stand');
        var d = Math.abs(w - soll), p = d === 0 ? 1 : d === 1 ? 0.5 : 0, urteil = x.querySelector('.rl-urteil'), grund = x.querySelector('.rl-grund');
        summe += p; anzahl[d === 0 ? 0 : d === 1 ? 1 : 2]++;
        x.classList.remove('richtig', 'falsch', 'rl-nah'); x.classList.add(d === 0 ? 'richtig' : d === 1 ? 'rl-nah' : 'falsch');
        urteil.textContent = d === 0 ? '✓ Gleiche Stufe wie die Fachperson: «' + namen[soll] + '». ' + punkt(p) + '.'
          : (d === 1 ? '≈ ' : '✗ ') + 'Sie: «' + namen[w] + '». Fachperson: «' + namen[soll] + '». ' + (d === 1 ? 'Eine Stufe daneben, ' : d + ' Stufen daneben, ') + punkt(p) + '.';
        grund.replaceChildren(h.neu('b', 'Begründung der Fachperson: '), document.createTextNode(h.knapp(x.getAttribute('data-grund'))));
        x.querySelector('.rl-ergebnis').hidden = false;
        h.alle('label', x).forEach(function (lb, n) { if (n === soll) lb.setAttribute('data-fach', ''); else lb.removeAttribute('data-fach'); });
      });
      var n = l.length;
      s.querySelector('.rl-zaehler').textContent = 'Geprüft: ' + h.komma(summe) + ' von ' + n + ' Punkten';
      return { punkte: h.rund(summe), von: n, text: h.komma(summe) + ' von ' + n + ' Punkten. Gleiche Stufe wie die Fachperson: ' + anzahl[0] + ' (je 1 Punkt), eine Stufe daneben: ' + anzahl[1] + ' (je 0,5 Punkte), weiter weg: ' + anzahl[2] + ' (kein Punkt). Lesen Sie bei jedem Eintrag die Begründung.' };
    },
    alsText: function (s, a) {
      var namen = stufen(s); return geordnet(s).map(function (x, i) { var w = a[i + 1]; return x.querySelector('.rl-text').textContent + ': ' + (w >= 0 && namen[w] ? namen[w] : 'offen'); }).join('\n');
    },
    loesen: function (s) { var namen = stufen(s); geordnet(s).forEach(function (x) { h.alle('input', x)[sollVon(x, namen)].click(); }); },
    falsch: function (s) { var namen = stufen(s), m = (namen.length - 1) / 2; geordnet(s).forEach(function (x) { h.alle('input', x)[sollVon(x, namen) <= m ? namen.length - 1 : 0].click(); }); }
  });
})();
