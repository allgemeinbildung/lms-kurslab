(function () {
  'use strict';
  var h = Kurslab.hilfe, Z = new WeakMap(), SEITE = { a: 'links', b: 'rechts' }, MAXTEXT = 200;
  function stufen(n) { return n === 1 ? '1 Stufe' : n + ' Stufen'; }
  function weg(von, nach) { var d = nach - von; return d === 0 ? 'gleich geblieben' : stufen(Math.abs(d)) + ' nach ' + (d < 0 ? 'links' : 'rechts'); }
  function lage(st, i) { return 'Stufe ' + (i + 1) + ' von ' + st.n + (i === 0 ? ' (ganz links)' : i === st.n - 1 ? ' (ganz rechts)' : st.n % 2 && i === (st.n - 1) / 2 ? ' (Mitte)' : ''); }
  function el(tag, klasse, text) { return h.neu(tag, text, klasse); }
  function pruefe(st, a) {
    if (!a || !Array.isArray(a.p) || a.p.length < 1 || a.p.length > st.gesamt + 1 || a.p.some(function (x) { return typeof x !== 'number' || x % 1 !== 0 || x < 0 || x >= st.n; })) throw new Error('Der alte Stand passt nicht zur Aufgabe.');
    if (a.f === 1 && a.p.length !== st.gesamt + 1) throw new Error('Der alte Stand passt nicht zur Aufgabe.');
    return a;
  }
  function gewaehlt(st) { var r = st.radios.filter(function (x) { return x.checked; })[0]; return r ? Number(r.value) : -1; }

  // Knopftext und Hinweis folgen der gewählten Stufe
  function hinweis(s, leer) {
    var st = Z.get(s), m = st.a ? st.a.p.length : 0, i = gewaehlt(st); if (m > st.gesamt) return;
    var vor = m ? st.a.p[m - 1] : -1, letzte = m === st.gesamt;
    if (leer) { st.hinweis.textContent = 'Bitte wählen Sie zuerst eine Stufe auf der Linie.'; return; }
    if (i < 0) { st.hinweis.textContent = ''; st.weiter.textContent = 'Hier stehe ich'; return; }
    if (!m) { st.hinweis.textContent = 'Sie wählen ' + lage(st, i) + '.'; st.weiter.textContent = 'Hier stehe ich'; return; }
    st.hinweis.textContent = i === vor ? 'Sie bleiben auf ' + lage(st, i) + '.' : 'Sie wechseln von Stufe ' + (vor + 1) + ' auf Stufe ' + (i + 1) + ': ' + weg(vor, i) + '.';
    st.weiter.textContent = letzte ? 'Meinen Weg ansehen' : i === vor ? 'Ich bleibe hier' : 'Ich stehe jetzt hier';
  }

  function spur(st, von, nach) {
    var d = el('div', 'pb-spur'); d.setAttribute('aria-hidden', 'true'); d.style.setProperty('--n', String(st.n));
    for (var i = 0; i < st.n; i++) {
      var z = el('span', 'z'), lo = Math.min(von === null ? nach : von, nach), hi = Math.max(von === null ? nach : von, nach);
      if (i > lo && i < hi) z.classList.add('zwischen');
      if (i === nach) z.classList.add('nach'); else if (von !== null && i === von) z.classList.add('von');
      if (von !== null && von !== nach && (i === von || i === nach)) z.classList.add((i === von) === (nach < von) ? 'zurlinken' : 'zurrechten');
      d.appendChild(z);
    }
    return d;
  }
  function wegBauen(st, a) {
    var p = a.p, d = [], max = 0, i;
    for (i = 1; i < p.length; i++) { d.push(p[i] - p[i - 1]); max = Math.max(max, Math.abs(d[i - 1])); }
    st.wegliste.replaceChildren();
    p.forEach(function (x, j) {
      var li = el('li', 'pb-wegzeile'), kopf = el('p', 'pb-wegkopf'), arg = j ? st.folge[j - 1] : null;
      kopf.append(el('strong', null, j ? 'Argument ' + j + ': «' + arg.titel + '»' : 'Start'));
      if (j) kopf.append(el('span', 'kk-leise', ' · spricht für ' + SEITE[arg.fuer]));
      if (j && max > 0 && Math.abs(d[j - 1]) === max) kopf.append(el('span', 'pb-marke', 'Am stärksten bewegt'));
      li.append(kopf, spur(st, j ? p[j - 1] : null, x), el('p', 'pb-wegtext kk-leise', lage(st, x) + (j ? ': ' + weg(p[j - 1], x) : '')));
      st.wegliste.appendChild(li);
    });
    if (!max) { st.bewegt.textContent = 'Kein Argument hat Sie von Ihrem Platz bewegt. Sie sind auf ' + lage(st, p[0]) + ' geblieben.'; return; }
    var teile = [];
    d.forEach(function (x, j) {
      if (Math.abs(x) !== max) return; var arg = st.folge[j], gegen = (x < 0 ? 'a' : 'b') !== arg.fuer;
      teile.push('«' + arg.titel + '» (Argument ' + (j + 1) + ', spricht für ' + SEITE[arg.fuer] + '): ' + weg(p[j], p[j + 1]) + (gegen ? ', also von der Seite weg, für die es spricht' : ''));
    });
    st.bewegt.textContent = (teile.length > 1 ? 'Am stärksten bewegt haben Sie mehrere Argumente: ' : 'Am stärksten hat Sie bewegt: ') + teile.join('; ') + '. Insgesamt sind Sie von ' + lage(st, p[0]) + ' auf ' + lage(st, p[p.length - 1]) + ' gegangen.';
  }

  // Zeichnet die ganze Aufgabe aus der Antwort. Darf beliebig oft laufen.
  function zeichne(s, a, fokus) {
    var st = Z.get(s), m = a ? a.p.length : 0, fertig = !!(a && a.f === 1), schluss = m === st.gesamt + 1, arg = m >= 1 && m <= st.gesamt ? st.folge[m - 1] : null;
    st.a = a;
    st.kopf.textContent = fertig ? 'Geschafft' : schluss ? 'Ihr Weg' : arg ? 'Argument ' + m + ' von ' + st.gesamt : 'Zuerst: Ihre Haltung';
    st.segmente.forEach(function (x, j) { x.classList.toggle('ist', j < m); });
    st.karte.hidden = !arg; st.linieBox.hidden = m > st.gesamt; st.schluss.hidden = !schluss && !fertig;
    if (arg) {
      st.karte.className = 'pb-karte ' + (arg.fuer === 'a' ? 'pb-links' : 'pb-rechts');
      st.fuer.textContent = 'Spricht für ' + SEITE[arg.fuer]; st.titel.textContent = arg.titel; st.text.textContent = arg.text;
    }
    if (m <= st.gesamt) {
      st.wo.textContent = m ? 'Wo stehen Sie jetzt? Sie können bleiben oder sich neu einordnen.' : 'Wo stehen Sie? Legen Sie sich fest, bevor Sie ein Argument hören.';
      st.radios.forEach(function (r, i) { r.checked = m > 0 && a.p[m - 1] === i; r.parentNode.classList.toggle('vorher', m > 0 && a.p[m - 1] === i); });
      hinweis(s);
    }
    if (schluss || fertig) {
      wegBauen(st, a); st.warum.hidden = fertig; st.begruendung.hidden = !fertig;
      st.begruendung.textContent = a.t ? 'Ihre Begründung: «' + a.t + '»' : 'Sie haben keine Begründung geschrieben.';
    }
    if (fokus) { var ziel = schluss || fertig ? st.wegtitel : arg ? st.karte : null; if (ziel) { ziel.tabIndex = -1; ziel.focus(); } }
  }

  Kurslab.typ('position-beziehen', {
    max: 1, neutral: true,
    bereit: function (s, k, fertig) {
      var ok = true, mangel = function (t) { h.befund('«' + k + '»: ' + t); ok = false; };
      var n = s.hasAttribute('data-stufen') ? Number(s.getAttribute('data-stufen')) : 9;
      if (!(n >= 5 && n <= 11 && n % 1 === 0)) { mangel('data-stufen ist eine ganze Zahl von 5 bis 11, hier steht «' + s.getAttribute('data-stufen') + '».'); n = 9; }
      var pol = {};
      ['a', 'b', 'mitte'].forEach(function (x) { var e = s.querySelector('[data-pol="' + x + '"]'); pol[x] = e ? h.knapp(e.textContent) : ''; if (!pol[x] && x !== 'mitte') mangel('braucht <p data-pol="' + x + '"> mit der Haltung der ' + (x === 'a' ? 'linken' : 'rechten') + ' Seite.'); });
      var quellen = h.alle('[data-fuer]', s), roh = { a: [], b: [] };
      quellen.forEach(function (li, i) {
        var f = li.getAttribute('data-fuer'), titel = h.knapp(li.getAttribute('data-titel')), text = h.knapp(li.textContent);
        if (f !== 'a' && f !== 'b') return mangel('Argument ' + (i + 1) + ' braucht data-fuer="a" (links) oder data-fuer="b" (rechts), hier steht «' + f + '».');
        if (!titel) mangel('Argument ' + (i + 1) + ' braucht data-titel mit einem Kurztitel.'); else if (titel.length > 60) mangel('Der Titel von Argument ' + (i + 1) + ' ist länger als 60 Zeichen.');
        if (!text) mangel('Argument ' + (i + 1) + ' hat keinen Text.');
        roh[f].push({ fuer: f, titel: titel, text: text });
      });
      var ca = roh.a.length, cb = roh.b.length;
      if (ca !== cb) mangel('Die Seiten sind nicht fair: links (data-fuer="a") hat ' + ca + ' Argumente, rechts (data-fuer="b") hat ' + cb + '. Beide Seiten brauchen gleich viele.');
      else if (!ca) mangel('braucht Argumente: <li data-fuer="a" data-titel="…"> und <li data-fuer="b" data-titel="…">.');
      else if (ca > 5) mangel('Höchstens 5 Argumente je Seite, hier sind es ' + ca + '.');
      else for (var i = 0; i < ca; i++) {
        var la = roh.a[i].text.length, lb = roh.b[i].text.length;
        if (Math.max(la, lb) > 2 * Math.min(la, lb) && Math.abs(la - lb) > 60) mangel('Das ' + (i + 1) + '. Argument ist auf einer Seite mehr als doppelt so lang wie auf der anderen (' + la + ' und ' + lb + ' Zeichen). Die Seiten sollen gleich stark wirken.');
      }
      var start = s.getAttribute('data-start'); if (start !== null && start !== 'a' && start !== 'b') mangel('data-start ist «a» oder «b», hier steht «' + start + '».');
      if (!ok) return;

      // Reihenfolge: abwechselnd, je Person fest, welche Seite beginnt
      var erste = start || h.mischen(['a', 'b'], k)[0], zweite = erste === 'a' ? 'b' : 'a', folge = [];
      for (var r = 0; r < ca; r++) folge.push(roh[erste][r], roh[zweite][r]);
      h.alle('[data-pol],[data-fuer]', s).forEach(function (e) { e.hidden = true; if (/^(OL|UL)$/.test(e.parentNode.tagName) && e.parentNode !== s) e.parentNode.hidden = true; });

      var st = { k: k, n: n, pol: pol, folge: folge, gesamt: folge.length, a: null, fertig: fertig }, id = 'pb-' + k;
      st.kopf = el('p', 'pb-kopf'); st.segmente = [];
      var fort = el('div', 'pb-fortschritt'); fort.setAttribute('aria-hidden', 'true');
      for (var j = 0; j <= st.gesamt; j++) { var sg = el('span'); st.segmente.push(sg); fort.appendChild(sg); }
      st.karte = el('div', 'pb-karte'); st.fuer = el('p', 'pb-fuer kk-leise'); st.titel = el('p', 'pb-titel'); st.text = el('p', 'pb-text'); st.karte.append(st.fuer, st.titel, st.text);
      // Die Linie
      st.linieBox = el('div', 'pb-linienbox'); st.wo = el('p', 'pb-wo'); st.wo.id = id + '-wo';
      var pole = el('div', 'pb-pole'), links = el('div', 'pb-pol'), rechts = el('div', 'pb-pol pb-rechts');
      links.append(el('span', 'kk-leise', 'Links'), el('strong', null, pol.a)); rechts.append(el('span', 'kk-leise', 'Rechts'), el('strong', null, pol.b)); pole.append(links, rechts);
      var linie = el('div', 'pb-linie'); linie.setAttribute('role', 'radiogroup'); linie.setAttribute('aria-labelledby', st.wo.id); linie.style.setProperty('--n', String(n)); st.radios = [];
      for (var x = 0; x < n; x++) {
        var lab = el('label', 'pb-stufe'), inp = h.neu('input'), pkt = el('span', 'pb-punkt'), nr = el('span', 'pb-nr', String(x + 1));
        inp.type = 'radio'; inp.name = id; inp.value = String(x);
        inp.setAttribute('aria-label', lage({ n: n }, x).replace(/ \((ganz links|ganz rechts|Mitte)\)/, '') + (x === 0 ? ', ganz links: ' + pol.a : x === n - 1 ? ', ganz rechts: ' + pol.b : n % 2 && x === (n - 1) / 2 ? ', Mitte' + (pol.mitte ? ': ' + pol.mitte : '') : ''));
        pkt.setAttribute('aria-hidden', 'true'); nr.setAttribute('aria-hidden', 'true'); lab.append(inp, pkt, nr); linie.appendChild(lab); st.radios.push(inp);
      }
      linie.addEventListener('change', function () { hinweis(s); });
      st.hinweis = el('p', 'pb-hinweis kk-leise'); st.hinweis.setAttribute('role', 'status');
      st.weiter = el('button', 'pb-weiter', 'Hier stehe ich');
      st.weiter.onclick = function () {
        var i = gewaehlt(st); if (i < 0) return hinweis(s, true);
        var a = { p: (st.a ? st.a.p.slice() : []).concat([i]) }; zeichne(s, a, true); fertig(a);
      };
      st.linieBox.append(st.wo, pole, linie);
      if (pol.mitte && n % 2) st.linieBox.append(el('p', 'pb-mitte kk-leise', 'Mitte (Stufe ' + ((n + 1) / 2) + '): ' + pol.mitte));
      st.linieBox.append(st.hinweis, st.weiter);
      // Rückblick und Abschluss
      st.schluss = el('div', 'pb-schluss'); st.wegtitel = el('h3', 'pb-wegtitel', 'Ihr Weg'); st.bewegt = el('p', 'pb-bewegt'); st.wegliste = el('ol', 'pb-weg');
      st.warum = el('div', 'pb-warum'); var fl = el('label', null, 'Warum stehen Sie jetzt dort? Ein Satz genügt (freiwillig, höchstens ' + MAXTEXT + ' Zeichen).'), ta = el('textarea'), zl = el('p', 'pb-zaehler kk-leise', '0 von ' + MAXTEXT + ' Zeichen');
      ta.id = id + '-warum'; fl.htmlFor = ta.id; ta.maxLength = MAXTEXT; ta.rows = 3; st.ta = ta;
      ta.addEventListener('input', function () { zl.textContent = ta.value.length + ' von ' + MAXTEXT + ' Zeichen'; });
      st.abschluss = el('button', 'pb-abschluss', 'Abschliessen');
      st.abschluss.onclick = function () {
        var a = { p: st.a.p.slice(), f: 1 }, t = ta.value.trim().slice(0, MAXTEXT); if (t) a.t = t; zeichne(s, a, false); fertig(a);
      };
      st.warum.append(fl, ta, zl, st.abschluss); st.begruendung = el('p', 'pb-begruendung'); st.begruendung.hidden = true;
      st.schluss.append(st.wegtitel, st.bewegt, st.wegliste, st.warum, st.begruendung); st.schluss.hidden = true; st.karte.hidden = true;
      var buehne = el('div', 'pb-buehne'); buehne.append(st.kopf, fort, st.karte, st.linieBox, st.schluss);
      var frage = s.querySelector('.frage'); if (frage) frage.after(buehne); else s.prepend(buehne);
      Z.set(s, st); zeichne(s, null, false);
    },
    lesen: function (s) { var st = Z.get(s); return st && st.a && st.a.p.length ? st.a : null; },
    setzen: function (s, a) { var st = Z.get(s); if (!st) throw new Error('Die Aufgabe ist nicht aufgebaut.'); zeichne(s, pruefe(st, a), false); },
    werten: function (s, a) {
      var st = Z.get(s); pruefe(st, a); var m = a.p.length;
      if (a.f !== 1) return { offen: true, text: m <= st.gesamt ? 'Zwischenstand gespeichert: Sie haben ' + (m - 1) + ' von ' + st.gesamt + ' Argumenten gehört.' : 'Alle Argumente sind durch. Schliessen Sie unten ab.' };
      return { punkte: 1, von: 1, text: 'Fertig. Sie sind den ganzen Weg gegangen. Ihre Haltung wird nicht bewertet.' };
    },
    alsText: function (s, a) {
      var st = Z.get(s); if (!st || !a || !Array.isArray(a.p)) return '–';
      var z = ['Links: ' + st.pol.a + ' | Rechts: ' + st.pol.b];
      a.p.forEach(function (x, i) { var g = st.folge[i - 1]; z.push(i && g ? 'Nach Argument ' + i + ' (spricht für ' + SEITE[g.fuer] + ', «' + g.titel + '»): ' + lage(st, x) + ', ' + weg(a.p[i - 1], x) : 'Start: ' + lage(st, x)); });
      if (a.f !== 1) z.push('(nicht abgeschlossen)'); if (a.t) z.push('Begründung: ' + a.t);
      return z.join('\n');
    },
    loesen: function (s) {
      var st = Z.get(s); if (!st) throw new Error('Die Aufgabe ist nicht aufgebaut.');
      st.radios[Math.floor(st.n / 2)].click(); st.weiter.click();
      for (var i = 0; i < st.gesamt; i++) {
        var jetzt = st.a.p[st.a.p.length - 1], neu = i % 3 === 0 ? jetzt + 1 : i % 3 === 1 ? jetzt : jetzt - 2;
        st.radios[Math.max(0, Math.min(st.n - 1, neu))].click(); st.weiter.click();
      }
      st.ta.value = 'Beide Seiten haben gute Gründe.'; st.ta.dispatchEvent(new Event('input', { bubbles: true })); st.abschluss.click();
    },
    falsch: function (s) {
      // Eine typische Lücke: Jemand legt sich fest, hört ein Argument und hört dann auf.
      var st = Z.get(s); if (!st) throw new Error('Die Aufgabe ist nicht aufgebaut.');
      st.radios[1].click(); st.weiter.click(); st.radios[2].click(); st.weiter.click();
    }
  });
})();
