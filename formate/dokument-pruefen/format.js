(function () {
  'use strict';
  var h = Kurslab.hilfe, Z = new WeakMap();

  function stellen(s) { return h.alle('[data-stelle]', s); }
  function haken(st) { return st.querySelector('input.ds-haken'); }
  function istFehler(st) { return st.hasAttribute('data-fehler'); }
  function kurz(t, n) { t = h.knapp(t); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + ' …' : t; }
  // Der lesbare Inhalt einer Stelle, ohne Kontrollkästchen und ohne Urteilsmarken
  function inhalt(st) {
    var q = st.cloneNode(true);
    h.alle('.ds-urteil,input', q).forEach(function (x) { x.remove(); });
    return st.tagName === 'TR' ? h.alle('th,td', q).map(function (c) { return h.knapp(c.textContent); }).filter(Boolean).join(', ') : h.knapp(q.textContent);
  }
  function anzahlFehler(s) { return stellen(s).filter(istFehler).length; }

  function zaehlerZeigen(s) {
    var z = Z.get(s), st = stellen(s), n = st.filter(function (x) { var i = haken(x); return i && i.checked; }).length, f = anzahlFehler(s);
    z.zaehler.textContent = (s.getAttribute('data-anzahl') === 'verdeckt' ? '' : (f === 1 ? 'Es steckt 1 Fehler im Dokument. ' : 'Es stecken ' + f + ' Fehler im Dokument. ')) + 'Markiert: ' + n + (n === 1 ? ' Stelle.' : ' Stellen.');
  }
  // Das Urteil wegräumen: Klassen, Marken, Anmerkungen
  function abraeumen(s) {
    var z = Z.get(s);
    stellen(s).forEach(function (x) { ['ds-gefunden', 'ds-uebersehen', 'ds-zuviel', 'ds-ok'].forEach(function (c) { x.classList.remove(c); }); var i = haken(x); if (i) i.removeAttribute('aria-describedby'); });
    h.alle('.ds-urteil', s).forEach(function (b) { b.remove(); });
    z.notizen.replaceChildren(); z.notizen.hidden = true; z.tisch.classList.remove('ds-geprueft');
  }
  function aenderung(s, x) {
    var z = Z.get(s), i = haken(x); x.classList.toggle('ds-markiert', i.checked); zaehlerZeigen(s);
    if (z.geprueft) { // Wer nach dem Prüfen etwas ändert, denkt nochmals nach: Das Urteil verschwindet, bis er wieder prüft.
      z.geprueft = false; abraeumen(s);
      var rm = s.querySelector('.rm'), l = s.querySelector('.loesung'); if (rm) { rm.textContent = ''; rm.className = 'rm'; } if (l) l.hidden = true;
    }
  }
  function klicken(s, x) { // so wie eine Person mit der Maus: auf den sichtbaren Text
    var ziel = x.tagName === 'TR' ? x.cells[0] : x.querySelector('.ds-text'); ziel.click();
  }

  Kurslab.typ('dokument-pruefen', {
    knopf: 'Prüfen',
    max: function (s) { return anzahlFehler(s); },
    bereit: function (s, k) {
      var dok = s.querySelector('[data-dokument]'), st = stellen(s), titel = dok ? h.knapp(dok.getAttribute('data-dokument')) : '';
      if (!dok || !titel) return h.befund('«' + k + '»: braucht ein Element mit data-dokument="Titel des Dokuments" um das ganze Dokument.');
      if (st.some(function (x) { return !dok.contains(x); })) h.befund('«' + k + '»: Alle Stellen (data-stelle) müssen im Element mit data-dokument stehen.');
      if (st.length < 3) return h.befund('«' + k + '»: braucht mindestens drei Stellen (data-stelle), hier sind es ' + st.length + '.');
      var fehler = st.filter(istFehler).length;
      if (!fehler) return h.befund('«' + k + '»: Mindestens eine Stelle braucht data-fehler.');
      if (fehler === st.length) h.befund('«' + k + '»: Auch Stellen ohne Fehler müssen anklickbar sein (data-stelle ohne data-fehler), sonst genügt «alles markieren».');
      st.forEach(function (x, n) {
        if (istFehler(x) && !h.knapp(x.getAttribute('data-grund'))) h.befund('«' + k + '»: Die Stelle «' + kurz(x.textContent, 40) + '» hat data-fehler, aber kein data-grund (was ist falsch, wie heisst es richtig?).');
        if (st.some(function (y) { return y !== x && x.contains(y); })) h.befund('«' + k + '»: Die Stelle «' + kurz(x.textContent, 40) + '» enthält eine weitere Stelle. Stellen dürfen nicht ineinander stehen.');
        if (x.querySelector('a,button,input,select,textarea')) h.befund('«' + k + '»: Die Stelle «' + kurz(x.textContent, 40) + '» enthält ein Bedienelement (Link, Knopf oder Feld).');
        if (x.tagName === 'TR' && !x.cells.length) h.befund('«' + k + '»: Eine Tabellenzeile mit data-stelle hat keine Zellen.');
      });

      var tisch = h.neu('div', null, 'ds-tisch'), hinweis = h.neu('p', 'Klicken oder tippen Sie jede Stelle an, die Sie ändern würden. Auch Stellen ohne Fehler lassen sich markieren: Das kostet dann einen Punkt.', 'ds-hinweis');
      dok.before(hinweis); hinweis.after(tisch); tisch.appendChild(dok); dok.setAttribute('role', 'group'); dok.setAttribute('aria-label', titel);
      var zaehler = h.neu('p', null, 'ds-zaehler'), notizen = h.neu('div', null, 'ds-notizen');
      zaehler.setAttribute('role', 'status'); notizen.hidden = true; tisch.after(zaehler); zaehler.after(notizen);
      Z.set(s, { tisch: tisch, zaehler: zaehler, notizen: notizen, geprueft: false });

      st.forEach(function (x, n) {
        var i = h.neu('input', null, 'ds-haken'), id = 'ds-' + k + '-' + n; i.type = 'checkbox'; x.classList.add('ds-stelle'); x.setAttribute('data-nr', n);
        if (x.tagName === 'TR') { i.setAttribute('aria-label', inhalt(x)); x.cells[0].prepend(i); }
        else {
          var t = h.neu('span', null, 'ds-text'); t.id = id; while (x.firstChild) t.appendChild(x.firstChild);
          i.setAttribute('aria-labelledby', id); x.append(i, t);
        }
        i.addEventListener('change', function () { aenderung(s, x); });
        x.addEventListener('click', function (ev) {
          if (ev.target === i || i.disabled) return; // ein Klick auf das Kästchen selbst schaltet es schon um
          var auswahl = window.getSelection && window.getSelection(); if (auswahl && !auswahl.isCollapsed && x.contains(auswahl.anchorNode)) return; // Text markieren ist kein Klick
          i.checked = !i.checked; i.focus({ preventScroll: true }); i.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
      zaehlerZeigen(s);
    },
    lesen: function (s) {
      var a = []; stellen(s).forEach(function (x, n) { var i = haken(x); if (i && i.checked) a.push(n); });
      return a.length ? a : null;
    },
    leer: function () { return 'Markieren Sie zuerst mindestens eine Stelle, die Sie ändern würden.'; },
    setzen: function (s, a) {
      var st = stellen(s); if (!Array.isArray(a) || a.some(function (n) { return !(n >= 0 && n < st.length); })) throw new Error('Stand passt nicht zum Dokument');
      st.forEach(function (x, n) { var i = haken(x), an = a.indexOf(n) >= 0; i.checked = an; x.classList.toggle('ds-markiert', an); }); zaehlerZeigen(s);
    },
    werten: function (s, a) {
      var z = Z.get(s), st = stellen(s), f = 0, gut = 0, zu = 0, nr = 0, liste = h.neu('ol', null, 'ds-liste'), k = s.getAttribute('data-aufgabe');
      abraeumen(s);
      st.forEach(function (x, n) {
        var m = a.indexOf(n) >= 0, fe = istFehler(x), grund = h.knapp(x.getAttribute('data-grund')), art = fe ? (m ? 'gefunden' : 'uebersehen') : (m ? 'zuviel' : 'ok');
        x.classList.toggle('ds-markiert', m); if (fe) f++; if (m && fe) gut++; if (m && !fe) zu++; x.classList.add('ds-' + art);
        if (art === 'ok' && !grund) return;
        nr++;
        var wort = { gefunden: 'Gefunden', uebersehen: 'Übersehen', zuviel: 'Zu Unrecht markiert', ok: 'In Ordnung' }[art], zeichen = art === 'gefunden' ? '✓ ' : art === 'ok' ? '' : '✗ ';
        var b = h.neu('span', null, 'ds-urteil'); b.setAttribute('data-art', art); b.append(h.neu('b', String(nr)), ' ' + zeichen + (art === 'zuviel' ? 'zu Unrecht' : wort));
        (x.tagName === 'TR' ? x.cells[0] : x).append(b);
        var li = h.neu('li', null, 'ds-notiz'), kasten = h.neu('div'); li.id = 'ds-' + k + '-notiz-' + nr; li.setAttribute('data-art', art);
        kasten.append(h.neu('span', zeichen + wort + ': ', 'ds-art'), h.neu('span', '«' + kurz(inhalt(x), 70) + '»', 'ds-zitat'), h.neu('p', grund || 'Hier ist nichts falsch.', 'ds-grund'));
        li.appendChild(kasten); liste.appendChild(li); haken(x).setAttribute('aria-describedby', li.id);
      });
      var summe = 'Gefunden: ' + gut + ' von ' + f + (zu ? '. Zu Unrecht markiert: ' + zu + ' (je ein Punkt Abzug)' : '. Nichts zu Unrecht markiert') + '.';
      z.notizen.append(h.neu('p', 'Das Urteil der Fachperson', 'ds-titel'), liste); z.notizen.hidden = false; z.tisch.classList.add('ds-geprueft'); z.geprueft = true;
      return { punkte: Math.max(0, gut - zu), von: f, text: summe };
    },
    alsText: function (s, a) {
      var st = stellen(s), t = a.filter(function (n) { return st[n]; }).map(function (n) { return '«' + kurz(inhalt(st[n]), 60) + '»'; });
      return t.length ? t.join('; ') : '(nichts markiert)';
    },
    loesen: function (s) { stellen(s).forEach(function (x) { if (istFehler(x) !== haken(x).checked) klicken(s, x); }); },
    falsch: function (s) {
      // Eine typische Fehlleistung: einen Fehler gefunden, dafür zwei richtige Stellen für falsch gehalten
      var st = stellen(s), fe = st.filter(istFehler), ok = st.filter(function (x) { return !istFehler(x); });
      st.forEach(function (x) { if (haken(x).checked) klicken(s, x); });
      klicken(s, fe[0]); ok.slice(0, 2).forEach(function (x) { klicken(s, x); });
    }
  });
})();
