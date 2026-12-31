(function () {
  'use strict';
  var h = Kurslab.hilfe;
  var STUFEN = ['geraten', 'ziemlich sicher', 'ganz sicher'], PUNKTE = ['●○○', '●●○', '●●●'], JANEIN = ['stimmt', 'stimmt nicht'];
  var ZUSTAND = new WeakMap(); // je Aufgabe: Karten, erste Antwort, Auswertung

  function zu(s) { return ZUSTAND.get(s) || { karten: [], erste: null, bild: null }; }
  function wahl(liste) { var i = liste.filter(function (x) { return x.input.checked; })[0]; return i ? Number(i.input.value) : -1; }
  function selA(k) { return wahl(k.opt); }
  function selZ(k) { return wahl(k.stufen); }
  function nummern(l) { return (l.length > 1 ? 'Fragen ' : 'Frage ') + (l.length > 1 ? l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1] : l[0]); }
  function ganzzahl(a, n) { return Array.isArray(a) && a.length === n && a.every(function (x) { return x === -1 || (x >= 0 && x <= 9 && Math.floor(x) === x); }); }

  // Der erste Eindruck zählt für das Bild: Auf diese Antwort bezog sich die Einschätzung.
  function satz(ok, z, vorn) {
    var t;
    if (ok) t = z === 0 ? 'Sie haben geraten und lagen richtig. Lesen Sie die Begründung, damit aus dem Glück Wissen wird.' : z === 1 ? 'Sie waren ziemlich sicher und lagen richtig.' : 'Sie waren sich ganz sicher und lagen richtig.';
    else t = z === 0 ? 'Sie haben geraten, und die Antwort stimmte nicht. Jetzt kennen Sie den Grund.' : (z === 1 ? 'Sie waren ziemlich sicher, die Antwort stimmte aber nicht.' : 'Sie waren sich ganz sicher, die Antwort stimmte aber nicht.') + ' Hier lohnt sich ein genauer Blick auf die Begründung.';
    return vorn ? 'Erste Antwort: ' + t : t;
  }

  Kurslab.typ('wie-sicher', {
    knopf: 'Alle Fragen prüfen',
    max: function (s) { return zu(s).karten.length; },

    bereit: function (s, k, fertig) {
      var st = { karten: [], erste: null, bild: null }; ZUSTAND.set(s, st);
      var ol = s.querySelector('ol'); if (!ol) return h.befund('«' + k + '»: braucht eine <ol> mit den Fragen, je Frage ein <li>.');
      var li = h.alle(':scope > li', ol);
      if (li.length < 3 || li.length > 8) return h.befund('«' + k + '»: braucht drei bis acht Fragen (je ein <li>), hier sind es ' + li.length + '.');

      var plan = [], fehler = 0;
      li.forEach(function (x, n) {
        var nr = 'Frage ' + (n + 1) + ': ', p = x.querySelector(':scope > p:not(.grund)'), grund = x.querySelector(':scope > p.grund'), ul = x.querySelector(':scope > ul'), r = x.getAttribute('data-richtig');
        var opts = ul ? h.alle(':scope > li', ul) : null, anzahl = opts ? opts.length : 2, richtig = -1;
        function schlecht(t) { fehler++; h.befund('«' + k + '» ' + nr + t); }
        if (!p) schlecht('braucht einen Absatz <p> mit der Frage oder Aussage.');
        if (!grund) schlecht('braucht <p class="grund"> mit der Begründung.');
        if (opts && (anzahl < 2 || anzahl > 6)) schlecht('braucht in der <ul> zwei bis sechs Antworten, hier sind es ' + anzahl + '.');
        if (r === null) schlecht('braucht data-richtig' + (opts ? ' mit der Nummer der richtigen Antwort.' : ' mit «stimmt» oder «stimmt nicht».'));
        else if (opts) { var z = Number(r); if (r.trim() !== '' && Math.floor(z) === z && z >= 1 && z <= anzahl) richtig = z - 1; else schlecht('data-richtig="' + r + '" ist keine Nummer von 1 bis ' + anzahl + '.'); }
        else { richtig = JANEIN.indexOf(r.trim()); if (richtig < 0) schlecht('ohne <ul> ist data-richtig «stimmt» oder «stimmt nicht», nicht «' + r + '».'); }
        plan.push({ li: x, p: p, grund: grund, opts: opts, richtig: richtig });
      });
      if (fehler) return;

      var regel = h.neu('p', 'So geht es: Wählen Sie bei jeder Frage eine Antwort und sagen Sie dazu, wie sicher Sie sind. Geprüft werden alle Fragen zusammen. Punkte: 1 für jede richtige Antwort. Ihre Einschätzung gibt keine Punkte, es lohnt sich also nicht, sie zu beschönigen. Sagen Sie, wie es Ihnen wirklich geht.', 'ws-regel');
      ol.before(regel); ol.classList.add('ws-liste');

      plan.forEach(function (q, n) {
        var kopf = h.neu('div', null, 'ws-kopf'), chip = h.neu('span', null, 'ws-chip'), id = 'ws-' + k + '-f' + n;
        kopf.append(h.neu('span', 'Frage ' + (n + 1) + ' von ' + plan.length, 'ws-nr'), chip);
        q.p.classList.add('ws-text'); q.p.id = id;
        var fest = !q.opts || s.hasAttribute('data-fest') || q.li.hasAttribute('data-fest');
        var reihe = (q.opts ? q.opts.map(function (o) { return { inhalt: o }; }) : JANEIN.map(function (t) { return { text: t }; })).map(function (o, i) {
          var lab = h.neu('label'), inp = h.neu('input'), t = h.neu('span', o.text || null, 'ws-opt'), marke = h.neu('span', null, 'ws-marke');
          if (o.inhalt) while (o.inhalt.firstChild) t.appendChild(o.inhalt.firstChild);
          inp.type = 'radio'; inp.name = 'ws-' + k + '-a' + n; inp.value = String(i); lab.append(inp, t, marke);
          return { input: inp, label: lab, text: h.knapp(t.textContent), marke: marke };
        });
        var gruppe = h.neu('div', null, 'ws-antworten' + (q.opts ? '' : ' ws-zwei')); gruppe.setAttribute('role', 'radiogroup'); gruppe.setAttribute('aria-labelledby', id);
        (fest ? reihe : h.mischen(reihe, k + '-' + n)).forEach(function (o) { gruppe.appendChild(o.label); });

        var sicher = h.neu('div', null, 'ws-sicher'), titel = h.neu('span', 'Wie sicher sind Sie?', 'ws-sicher-titel'), stufen = h.neu('div', null, 'ws-stufen');
        sicher.setAttribute('role', 'radiogroup'); sicher.setAttribute('aria-label', 'Wie sicher sind Sie bei Frage ' + (n + 1) + '?'); titel.setAttribute('aria-hidden', 'true');
        var sz = STUFEN.map(function (t, i) {
          var lab = h.neu('label', null, 'ws-stufe'), inp = h.neu('input'), dots = h.neu('span', PUNKTE[i], 'ws-punkte');
          inp.type = 'radio'; inp.name = 'ws-' + k + '-z' + n; inp.value = String(i); dots.setAttribute('aria-hidden', 'true'); lab.append(inp, dots, h.neu('span', t, 'ws-stufentext')); stufen.appendChild(lab);
          return { input: inp };
        });
        sicher.append(titel, stufen);

        var aus = h.neu('div', null, 'ws-auswertung'), urteil = h.neu('p', null, 'ws-urteil'), eins = h.neu('p', null, 'ws-einschaetzung'), erst = h.neu('p', null, 'ws-erst');
        aus.hidden = true; aus.append(urteil, eins, erst, q.grund);
        q.li.replaceChildren(kopf, q.p, gruppe, sicher, aus); q.li.classList.add('ws-frage');
        var karte = { li: q.li, chip: chip, opt: reihe, stufen: sz, richtig: q.richtig, texte: reihe.slice().sort(function (a, b) { return Number(a.input.value) - Number(b.input.value); }).map(function (o) { return o.text; }), aus: aus, urteil: urteil, eins: eins, erst: erst };
        st.karten.push(karte);
        q.li.addEventListener('change', function () {
          if (!st.erste) return fertig({ a: st.karten.map(selA), z: st.karten.map(selZ) }); // Zwischenstand, noch keine Punkte
          // Nach dem Prüfen: Die Anzeige dieser Frage ist überholt, bis wieder geprüft wird.
          karte.li.className = 'ws-frage'; karte.chip.textContent = ''; karte.opt.forEach(function (o) { o.label.classList.remove('ws-gut', 'ws-schlecht'); o.marke.textContent = ''; });
          if (st.bild) st.bild.hidden = true;
          var rm = s.querySelector('.rm'); if (rm) { rm.className = 'rm'; rm.textContent = 'Sie haben etwas geändert. Drücken Sie nochmals «Alle Fragen prüfen», damit die Punkte stimmen.'; }
        });
      });
      ol.replaceChildren.apply(ol, plan.map(function (q) { return q.li; }));
      st.bild = h.neu('div', null, 'ws-bild'); st.bild.hidden = true;
    },

    // Alles oder nichts: Fehlt eine Antwort oder Einschätzung, gibt es null, und «leer» sagt, welche.
    lesen: function (s) {
      var st = zu(s); if (!st.karten.length) return null;
      var a = st.karten.map(selA), z = st.karten.map(selZ); if (a.indexOf(-1) >= 0 || z.indexOf(-1) >= 0) return null;
      return { a: a, z: z, f: st.erste || [a.slice(), z.slice()] };
    },
    leer: function (s) {
      var st = zu(s); if (!st.karten.length) return 'Diese Übung ist nicht richtig aufgebaut. Bitte melden Sie es Ihrer Lehrperson.';
      var fehlt = []; st.karten.forEach(function (k, i) { var a = selA(k) < 0, z = selZ(k) < 0; if (a || z) fehlt.push('Frage ' + (i + 1) + ' (' + (a && z ? 'Antwort und Einschätzung' : a ? 'Antwort' : 'Einschätzung') + ')'); });
      return 'Bitte ergänzen Sie noch: ' + fehlt.join(', ') + '.';
    },
    setzen: function (s, a) {
      var st = zu(s), n = st.karten.length;
      if (!a || !ganzzahl(a.a, n) || !ganzzahl(a.z, n) || (a.f !== undefined && !(Array.isArray(a.f) && ganzzahl(a.f[0], n) && ganzzahl(a.f[1], n) && a.f[0].indexOf(-1) < 0 && a.f[1].indexOf(-1) < 0))) throw new Error('Der alte Stand passt nicht mehr.');
      st.karten.forEach(function (k, i) { k.opt.forEach(function (o) { o.input.checked = Number(o.input.value) === a.a[i]; }); k.stufen.forEach(function (o) { o.input.checked = Number(o.input.value) === a.z[i]; }); });
      st.erste = a.f || null;
    },

    werten: function (s, a) {
      var st = zu(s), n = st.karten.length; if (!a.f) return { offen: true, punkte: 0, von: n, text: '' };
      st.erste = a.f; var punkte = 0, zellen = [[[], []], [[], []], [[], []]], sicherFalsch = [], ratenRichtig = [], geaendert = 0, alle3 = false;
      st.karten.forEach(function (k, i) {
        var ok = a.a[i] === k.richtig, ok0 = a.f[0][i] === k.richtig, z0 = a.f[1][i], diff = a.f[0][i] !== a.a[i] || z0 !== a.z[i]; if (ok) punkte++; if (diff) geaendert++;
        zellen[z0][ok0 ? 0 : 1].push(i + 1); if (z0 >= 1) alle3 = true;
        if (z0 >= 1 && !ok0) sicherFalsch.push(i + 1); if (z0 === 0 && ok0) ratenRichtig.push(i + 1);
        k.li.className = 'ws-frage ' + (ok ? 'ws-gut' : 'ws-schlecht'); k.chip.textContent = ok ? '✓ Richtig' : '✗ Nicht richtig';
        k.opt.forEach(function (o) {
          var v = Number(o.input.value), meine = v === a.a[i], es = v === k.richtig; o.label.classList.remove('ws-gut', 'ws-schlecht');
          if (es) { o.label.classList.add('ws-gut'); o.marke.textContent = meine ? '✓ Ihre Antwort, richtig' : '✓ richtig'; } else if (meine) { o.label.classList.add('ws-schlecht'); o.marke.textContent = '✗ Ihre Antwort'; } else o.marke.textContent = '';
        });
        k.urteil.textContent = ok ? '' : 'Richtig ist: «' + k.texte[k.richtig] + '».';
        k.eins.textContent = satz(ok0, z0, diff && (a.f[0][i] !== a.a[i]));
        k.erst.textContent = diff ? 'Erste Antwort: «' + k.texte[a.f[0][i]] + '» (' + STUFEN[z0] + '). Jetzt gewählt: «' + k.texte[a.a[i]] + '» (' + STUFEN[a.z[i]] + ').' : '';
        k.urteil.hidden = !k.urteil.textContent; k.erst.hidden = !diff; k.aus.hidden = false;
      });

      // Das Bild: zuerst die zwei Zeilen, die am meisten zeigen, dann alle Fragen nach Sicherheit und Ergebnis.
      var b = st.bild, kern = function (klasse, titel, text, leer) { var d = h.neu('div', null, 'ws-kern ' + (leer ? 'ws-leer' : klasse)); d.append(h.neu('strong', titel), h.neu('span', text)); return d; };
      var sf = sicherFalsch.map(function (nr) { return 'Frage ' + nr + ' (' + STUFEN[a.f[1][nr - 1]] + ')'; });
      var t1 = sicherFalsch.length ? sf.join(', ') + '. Hier passten Ihr Gefühl und die Sache nicht zusammen. Lesen Sie diese Begründungen zuerst.' : (alle3 ? 'Keine Frage. Wo Sie sich sicher waren, lagen Sie richtig.' : 'Keine Frage. Sie haben bei jeder Frage geraten.');
      var t2 = ratenRichtig.length ? nummern(ratenRichtig) + '. Hier wussten Sie mehr, als Sie sich zugetraut haben.' : 'Keine Frage.';
      var tab = h.neu('table', null, 'ws-matrix'), kopf = h.neu('tr'), cap = h.neu('caption', 'Alle Fragen nach Ihrer ersten Einschätzung und dem Ergebnis der ersten Antwort');
      [['Einschätzung', 'col'], ['richtig ✓', 'col'], ['falsch ✗', 'col']].forEach(function (c) { var t = h.neu('th', c[0]); t.scope = c[1]; kopf.appendChild(t); });
      var rumpf = h.neu('tbody'); [2, 1, 0].forEach(function (i) {
        var tr = h.neu('tr'), th = h.neu('th', STUFEN[i]); th.scope = 'row'; tr.appendChild(th);
        [0, 1].forEach(function (c) { var td = h.neu('td', zellen[i][c].length ? nummern(zellen[i][c]) : 'keine'); if (!zellen[i][c].length) td.className = 'ws-keine'; else if (c === 1 && i >= 1) td.className = 'ws-warn'; else if (c === 0 && i === 0) td.className = 'ws-ueb'; tr.appendChild(td); }); rumpf.appendChild(tr);
      });
      var kopfzeile = h.neu('thead'); kopfzeile.appendChild(kopf); tab.append(cap, kopfzeile, rumpf);
      b.replaceChildren(h.neu('h3', 'Ihre Selbsteinschätzung'), kern('ws-warn', 'Sicher und falsch', t1, !sicherFalsch.length), kern('ws-ueb', 'Unsicher und richtig', t2, !ratenRichtig.length), tab,
        h.neu('p', 'Gezählt wird Ihre erste Antwort, denn auf sie bezog sich Ihre Einschätzung.' + (geaendert ? ' Die Punkte zählen Ihre letzte Antwort.' : ''), 'kk-leise'));
      s.appendChild(b); b.hidden = false;
      return { punkte: punkte, von: n, text: punkte + ' von ' + n + ' richtig. ' + (sicherFalsch.length ? 'Sicher und falsch: ' + nummern(sicherFalsch) + '.' : 'Sicher und falsch: keine Frage.') + ' Unten sehen Sie Ihre Selbsteinschätzung.' };
    },

    alsText: function (s, a) {
      var st = zu(s);
      return st.karten.map(function (k, i) {
        var t = (i + 1) + '. ' + (a.a[i] >= 0 ? k.texte[a.a[i]] : '–') + ', ' + (a.z[i] >= 0 ? STUFEN[a.z[i]] : 'keine Einschätzung');
        if (a.f) { t += a.a[i] === k.richtig ? ', richtig' : ', falsch'; if (a.f[0][i] !== a.a[i] || a.f[1][i] !== a.z[i]) t += '; erste Antwort: ' + k.texte[a.f[0][i]] + ', ' + STUFEN[a.f[1][i]]; }
        return t;
      }).join('\n');
    },

    // Probe: Alle Fragen richtig, mit verschiedenen Einschätzungen
    loesen: function (s) {
      zu(s).karten.forEach(function (k, i) {
        k.opt.filter(function (o) { return Number(o.input.value) === k.richtig; })[0].input.click();
        k.stufen[2 - (i % 3)].input.click();
      });
    },
    // Probe: ein typischer Fall: bei der ersten Frage ganz sicher und falsch, bei der zweiten geraten und richtig
    falsch: function (s) {
      var mehr = [2, 0, 1, 2, 0];
      zu(s).karten.forEach(function (k, i) {
        var n = k.opt.length, v = i % 2 === 0 ? (k.richtig + 1) % n : k.richtig;
        k.opt.filter(function (o) { return Number(o.input.value) === v; })[0].input.click();
        k.stufen[mehr[i % 5]].input.click();
      });
    }
  });
})();
