(function () {
  'use strict';
  // Drei Fragen: ein Fragenbudget, ein Entscheid. Antwort: { f: [Nummern der gestellten Fragen in der Reihenfolge], e: Nummer der gewählten Möglichkeit }.
  // Ohne e ist die Aufgabe offen: Die gestellten Fragen gehen beim Neustart nicht verloren und geben keine Gratisfragen.
  var h = Kurslab.hilfe, M = new WeakMap();
  var wort = function (n) { return n === 1 ? 'Frage' : 'Fragen'; };
  var ganz = function (n) { return typeof n === 'number' && n >= 0 && n === Math.floor(n); };

  function modell(s) { var m = M.get(s); if (!m) throw new Error('Der Aufbau dieser Aufgabe ist fehlerhaft.'); return m; }
  function gestellt(m) {
    return m.fragen.filter(function (li) { return li.hasAttribute('data-gestellt'); })
      .sort(function (a, b) { return Number(a.getAttribute('data-gestellt')) - Number(b.getAttribute('data-gestellt')); })
      .map(function (li) { return Number(li.getAttribute('data-nr')); });
  }
  function gewaehlt(m) { var r = m.radios.filter(function (x) { return x.checked; })[0]; return r ? Number(r.value) : null; }
  function pruefe(m, a) {
    if (!a || typeof a !== 'object' || !Array.isArray(a.f) || a.f.length > m.budget) throw new Error('Der alte Stand passt nicht mehr.');
    a.f.forEach(function (n, i) { if (!ganz(n) || n >= m.fragen.length || a.f.indexOf(n) !== i) throw new Error('Der alte Stand passt nicht mehr.'); });
    if (a.e !== undefined && a.e !== null && (!ganz(a.e) || a.e >= m.radios.length)) throw new Error('Der alte Stand passt nicht mehr.');
  }

  // Budget, Sperren und Beschriftung nach jeder Änderung neu aus dem Stand ableiten
  function anzeigen(m) {
    var n = gestellt(m).length, rest = m.budget - n;
    m.pips.forEach(function (p, i) { p.classList.toggle('verbraucht', i < n); });
    m.budgetText.textContent = m.entschieden ? 'Entschieden mit ' + n + ' von ' + m.budget + ' ' + wort(m.budget)
      : rest > 0 ? 'Noch ' + rest + ' von ' + m.budget + ' ' + wort(m.budget) + ' übrig'
      : (m.budget === 1 ? 'Die Frage ist gestellt. Entscheiden Sie jetzt.' : 'Alle ' + m.budget + ' Fragen sind gestellt. Entscheiden Sie jetzt.');
    m.fragen.forEach(function (li) {
      var da = li.hasAttribute('data-gestellt'), aus = !da && (rest < 1 || m.entschieden);
      li.querySelector('.ds-frage').setAttribute('aria-disabled', String(da || aus)); li.classList.toggle('ds-aus', aus);
    });
  }
  function stelle(m, nr, laut) {
    var li = m.fragen[nr], b = li.querySelector('.ds-frage'), a = li.querySelector('.ds-antwort'), n = gestellt(m).length + 1;
    li.setAttribute('data-gestellt', String(n)); li.classList.add('gestellt'); b.setAttribute('data-reihe', String(n)); b.setAttribute('aria-describedby', a.id); a.hidden = false;
    if (laut) m.ansage.textContent = 'Antwort auf «' + b.textContent + '»: ' + a.textContent;
    anzeigen(m);
  }

  // Die Auswertung: trägt der Entscheid, welche Fragen waren entscheidend, was wurde nicht gefragt
  function marke(text, art) { return h.neu('span', text, 'ds-marke ' + art); }
  function eintrag(d, kopf) {
    var li = h.neu('li'), p = h.neu('p', null, 'ds-f');
    p.append(kopf, document.createTextNode(' '), h.neu('b', d.frage)); li.append(p, h.neu('p', d.antwort, 'ds-a'), h.neu('p', d.warum, 'ds-w')); return li;
  }
  function auswerten(m, a, daten) {
    var teile = [], richtig = a.e === m.richtig, w = m.daten.filter(function (d) { return d.wichtig; }), fehlend = w.filter(function (d) { return a.f.indexOf(d.nr) < 0; });
    var art = richtig && !fehlend.length ? 'gut' : richtig ? 'mittel' : 'schlecht';
    var urteil = h.neu('p', null, 'ds-urteil ' + art);
    urteil.append(h.neu('span', richtig ? '✓' : '✗', 'ds-zeichen'), h.neu('span', art === 'gut' ? 'Ihr Entscheid trägt.' : art === 'mittel' ? 'Richtig entschieden, aber nicht belegt.' : 'Der Entscheid trägt nicht.'));
    teile.push(urteil, h.neu('p', art === 'gut' ? 'Sie haben alles gefragt, was ihn begründet.'
      : art === 'mittel' ? 'Ihnen fehlten Antworten, die ihn hätten kippen können. Ohne sie wussten Sie nicht sicher, ob er richtig ist.'
      : fehlend.length ? 'Ihnen fehlten Antworten, die ihn verändert hätten. Die Fragen dazu stehen unten.' : 'Sie hatten alle entscheidenden Antworten, aber sie anders gedeutet. Lesen Sie die Begründung.', 'ds-satz'));
    var wahl = h.neu('p'); wahl.append(h.neu('b', 'Ihre Wahl: '), document.createTextNode('«' + m.texte[a.e] + '»')); teile.push(wahl);
    if (m.begruendung[a.e]) teile.push(h.neu('p', m.begruendung[a.e], 'ds-satz'));
    if (!richtig) {
      var gut = h.neu('p'); gut.append(h.neu('b', 'Tragfähig wäre gewesen: '), document.createTextNode('«' + m.texte[m.richtig] + '»')); teile.push(gut);
      if (m.begruendung[m.richtig]) teile.push(h.neu('p', m.begruendung[m.richtig], 'ds-satz'));
    }
    teile.push(h.neu('p', 'Die entscheidenden Fragen: ' + (w.length - fehlend.length) + ' von ' + w.length + ' gestellt', 'ds-kopf'));
    var l1 = h.neu('ul', null, 'ds-liste');
    w.forEach(function (d) { var da = a.f.indexOf(d.nr) >= 0; l1.appendChild(eintrag(d, marke(da ? '✓ Gestellt' : '✗ Nicht gestellt', da ? 'gut' : 'schlecht'))); }); teile.push(l1);
    var uebrig = m.daten.filter(function (d) { return !d.wichtig; }), mit = uebrig.filter(function (d) { return a.f.indexOf(d.nr) >= 0; }), ohne = uebrig.filter(function (d) { return a.f.indexOf(d.nr) < 0; });
    if (mit.length) {
      teile.push(h.neu('p', 'Gestellt, aber nicht entscheidend', 'ds-kopf'));
      var l2 = h.neu('ul', null, 'ds-liste'); mit.forEach(function (d) { l2.appendChild(eintrag(d, marke('Gestellt, ändert nichts', 'neutral'))); }); teile.push(l2);
    }
    if (ohne.length) {
      var det = h.neu('details'), l3 = h.neu('ul', null, 'ds-liste'); det.appendChild(h.neu('summary', 'Weitere Fragen, die Sie nicht gestellt haben (' + ohne.length + ')'));
      ohne.forEach(function (d) { l3.appendChild(eintrag(d, marke('Nicht gestellt, nicht entscheidend', 'neutral'))); }); det.appendChild(l3); teile.push(det);
    }
    teile.push(h.neu('p', 'Punkte: Entscheid ' + (richtig ? 1 : 0) + ' + entscheidende Fragen ' + (w.length - fehlend.length) + ' = ' + daten.punkte + ' von ' + daten.von + '.', 'ds-punkte'));
    m.auswertung.hidden = false; m.auswertung.replaceChildren.apply(m.auswertung, teile);
  }

  Kurslab.typ('drei-fragen', {
    max: function (s) { var m = M.get(s); return m ? m.von : 1; },
    bereit: function (s, k, melden) {
      var fl = s.querySelector('ul.fragen'), ol = s.querySelector('ul.optionen'), ok = true, id = 'ds-' + k;
      var fehler = function (t) { ok = false; h.befund('«' + k + '»: ' + t); };
      if (!fl) return h.befund('«' + k + '»: braucht <ul class="fragen"> mit den Fragen, die gestellt werden dürfen.');
      if (!ol) return h.befund('«' + k + '»: braucht <ul class="optionen"> mit den Möglichkeiten zum Entscheiden.');
      var roh = s.getAttribute('data-fragen'), budget = roh === null ? 3 : Number(roh);
      if (roh !== null && (roh.trim() === '' || !ganz(budget) || budget < 1)) { fehler('data-fragen ist die Zahl der erlaubten Fragen, eine ganze Zahl ab 1 (hier «' + roh + '»).'); budget = 3; }
      var lis = h.alle(':scope > li', fl), opt = h.alle(':scope > li', ol), richtige = opt.filter(function (li) { return li.hasAttribute('data-richtig'); });
      lis.forEach(function (li, n) {
        var c = h.alle(':scope > *', li);
        if (c.length < 2 || c.length > 3) fehler('Frage ' + (n + 1) + ' braucht zwei Elemente (Frage, Antwort) und freiwillig ein drittes (Warum), hier sind es ' + c.length + '.');
        else if (!h.knapp(c[0].textContent) || !h.knapp(c[1].textContent)) fehler('Frage ' + (n + 1) + ': Frage oder Antwort ist leer.');
      });
      var wichtig = lis.filter(function (li) { return li.hasAttribute('data-wichtig'); }).length;
      if (lis.length <= budget) fehler('Es gibt ' + lis.length + ' Fragen, aber nur ' + budget + ' ' + (budget === 1 ? 'darf' : 'dürfen') + ' gestellt werden. Es braucht mehr Fragen als das Budget, sonst gibt es nichts zu wählen.');
      if (!wichtig) fehler('Keine Frage hat data-wichtig. Mindestens eine Frage muss den Entscheid tragen.');
      if (wichtig > budget) fehler('Es gibt ' + wichtig + ' entscheidende Fragen (data-wichtig), aber nur ' + budget + ' ' + (budget === 1 ? 'darf' : 'dürfen') + ' gestellt werden: Die volle Punktzahl wäre nicht erreichbar.');
      if (opt.length < 2) fehler('Es braucht mindestens zwei Möglichkeiten in <ul class="optionen">.');
      if (richtige.length !== 1) fehler('Genau eine Möglichkeit braucht data-richtig, hier sind es ' + richtige.length + '.');
      if (!ok) return;

      var m = { budget: budget, fragen: lis, daten: [], texte: [], begruendung: [], radios: [], richtig: opt.indexOf(richtige[0]), wichtig: wichtig, von: 1 + wichtig, entschieden: false, pips: [] };
      // Hinweis und Fragenbudget
      var kopfF = h.neu('p', 'Fragen stellen', 'ds-kopf'), hinweis = h.neu('p', 'Sie dürfen ' + budget + ' von ' + lis.length + ' Fragen stellen. Jede Antwort bleibt sichtbar, und eine gestellte Frage lässt sich nicht zurücknehmen. Sie dürfen auch mit weniger Fragen entscheiden, der Entscheid ist dann endgültig. Punkte gibt es für den richtigen Entscheid und für jede entscheidende Frage, die Sie stellen. Welche das sind, sehen Sie nach dem Entscheid.', 'ds-hinweis');
      var leiste = h.neu('div', null, 'ds-budget'), pips = h.neu('span', null, 'ds-pips'); pips.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < budget; i++) { var p = h.neu('span', null, 'ds-pip'); pips.appendChild(p); m.pips.push(p); }
      m.budgetText = h.neu('span', null, 'ds-budgettext'); leiste.append(pips, m.budgetText);
      m.ansage = h.neu('p', null, 'ds-nur-vorlesen'); m.ansage.setAttribute('role', 'status');
      fl.before(kopfF, hinweis, leiste, m.ansage);
      // Fragen
      lis.forEach(function (li, nr) {
        var c = h.alle(':scope > *', li), q = h.knapp(c[0].textContent), a = c[1], warum = c[2] ? h.knapp(c[2].textContent) : '', w = li.hasAttribute('data-wichtig');
        m.daten.push({ nr: nr, wichtig: w, frage: q, antwort: h.knapp(a.textContent), warum: warum || (w ? 'Diese Frage ist entscheidend: Ohne die Antwort lässt sich der Entscheid nicht begründen.' : 'Diese Antwort ändert den Entscheid nicht.') });
        var b = h.neu('button', q, 'ds-frage'); b.setAttribute('aria-disabled', 'false'); a.className = 'ds-antwort'; a.id = id + '-a' + nr; a.hidden = true;
        li.setAttribute('data-nr', String(nr)); li.replaceChildren(b, a);
        b.onclick = function () {
          if (m.entschieden || li.hasAttribute('data-gestellt')) return;
          if (budget - gestellt(m).length < 1) { m.ansage.textContent = 'Ihr Fragenbudget ist aufgebraucht. Entscheiden Sie jetzt.'; return; }
          stelle(m, nr, true); fertig({ f: gestellt(m) });
        };
      });
      h.mischen(lis, k + '-fragen').forEach(function (li) { fl.appendChild(li); });
      // Möglichkeiten und Entscheid
      var kopfO = h.neu('p', 'Ihr Entscheid', 'ds-kopf'), gruppe = h.neu('div', null, 'ds-optionen'), labels = [];
      kopfO.id = id + '-entscheid'; gruppe.setAttribute('role', 'radiogroup'); gruppe.setAttribute('aria-labelledby', kopfO.id);
      opt.forEach(function (li, nr) {
        var l = h.neu('label', null, 'ds-option'), r = document.createElement('input'), t = h.knapp(li.textContent);
        r.type = 'radio'; r.name = id + '-wahl'; r.value = String(nr); l.append(r, h.neu('span', t, 'ds-text')); m.radios.push(r); labels.push(l);
        m.texte.push(t); m.begruendung.push(li.getAttribute('data-rm') || '');
      });
      (s.hasAttribute('data-fest') ? labels : h.mischen(labels, k + '-optionen')).forEach(function (l) { gruppe.appendChild(l); });
      gruppe.addEventListener('change', function () { m.radios.forEach(function (r) { r.parentNode.classList.toggle('gewaehlt', r.checked); }); m.meldung.textContent = ''; });
      m.meldung = h.neu('p', null, 'ds-meldung'); m.meldung.setAttribute('role', 'status');
      m.knopf = h.neu('button', 'Entscheiden', 'ds-entscheiden'); m.auswertung = h.neu('div', null, 'ds-auswertung'); m.auswertung.hidden = true;
      m.auswertung.setAttribute('role', 'group'); m.auswertung.setAttribute('aria-label', 'Auswertung'); m.auswertung.tabIndex = -1;
      ol.replaceWith(kopfO, gruppe, m.meldung, m.knopf, m.auswertung);
      m.knopf.onclick = function () {
        if (m.entschieden) return; var e = gewaehlt(m);
        if (e === null) { m.meldung.textContent = 'Wählen Sie zuerst eine Möglichkeit.'; return; }
        fertig({ f: gestellt(m), e: e }); m.auswertung.focus();
      };
      M.set(s, m); anzeigen(m);
      function fertig(a) { melden(a); }
    },
    lesen: function (s) { var m = modell(s), f = gestellt(m), e = gewaehlt(m); if (!f.length && e === null) return null; var a = { f: f }; if (e !== null) a.e = e; return a; },
    setzen: function (s, a) {
      var m = modell(s); pruefe(m, a); a.f.forEach(function (n) { if (!m.fragen[n].hasAttribute('data-gestellt')) stelle(m, n, false); });
      if (a.e !== undefined && a.e !== null) { m.radios[a.e].checked = true; m.radios.forEach(function (r) { r.parentNode.classList.toggle('gewaehlt', r.checked); }); }
    },
    werten: function (s, a) {
      var m = modell(s); pruefe(m, a);
      if (a.e === undefined || a.e === null) { m.entschieden = false; anzeigen(m); return { offen: true, text: '' }; }
      var richtig = a.e === m.richtig, gut = a.f.filter(function (n) { return m.daten[n].wichtig; }).length, r = { punkte: (richtig ? 1 : 0) + gut, von: m.von };
      m.entschieden = true; m.radios.forEach(function (x, n) {
        var l = x.parentNode; x.disabled = true; l.classList.remove('richtig', 'falsch'); l.classList.toggle('gewaehlt', n === a.e);
        if (n === a.e) l.classList.add(richtig ? 'richtig' : 'falsch'); else if (n === m.richtig) l.classList.add('richtig');
      });
      m.knopf.hidden = true; m.meldung.textContent = ''; anzeigen(m); auswerten(m, a, r);
      r.text = r.punkte + ' von ' + r.von + ' Punkten: Entscheid ' + (richtig ? 'richtig' : 'nicht tragfähig') + ', ' + gut + ' von ' + m.wichtig + ' entscheidenden Fragen gestellt.';
      return r;
    },
    alsText: function (s, a) {
      var m = modell(s); pruefe(m, a);
      return 'Fragen: ' + (a.f.length ? a.f.map(function (n) { return m.daten[n].frage; }).join('; ') : '(keine)') + ' · Entscheid: ' + (a.e === undefined || a.e === null ? '(offen)' : m.texte[a.e]);
    },
    loesen: function (s) {
      var m = modell(s); m.daten.filter(function (d) { return d.wichtig; }).forEach(function (d) { m.fragen[d.nr].querySelector('.ds-frage').click(); });
      m.radios[m.richtig].click(); m.knopf.click();
    },
    falsch: function (s) {
      var m = modell(s), uebrig = m.daten.filter(function (d) { return !d.wichtig; }), falsch = m.radios.filter(function (r, n) { return n !== m.richtig; })[0];
      uebrig.slice(0, Math.min(2, m.budget)).forEach(function (d) { m.fragen[d.nr].querySelector('.ds-frage').click(); });
      falsch.click(); m.knopf.click();
    }
  });
})();
