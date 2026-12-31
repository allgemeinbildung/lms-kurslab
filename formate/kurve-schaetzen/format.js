(function () {
  'use strict';
  var h = Kurslab.hilfe, NS = 'http://www.w3.org/2000/svg', MINUS = '−', GROSS = 14, zustand = new WeakMap();

  // ---- Zahlen ----
  function zahl(t) { var x = String(t === null || t === undefined ? '' : t).replace(/[\s  ’']/g, '').replace(/−/g, '-').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : NaN; }
  function dezimal(t) { var m = /[.,](\d+)\s*$/.exec(h.knapp(t)); return m ? m[1].length : 0; }
  function dez(x) { var t = String(Number(x.toPrecision(10))).split('.')[1]; return t ? t.length : 0; }
  // Runde Schrittweiten (1, 2, 2,5, 5, 10 mal Zehnerpotenz); ab: nach unten runden
  function stufe(x, ab) {
    var p = Math.pow(10, Math.floor(Math.log(x) / Math.LN10)), f = x / p, l = [1, 2, 2.5, 5, 10], n = ab ? 1 : 10, i;
    if (ab) { for (i = 0; i < l.length; i++) if (l[i] <= f + 1e-9) n = l[i]; } else { for (i = l.length - 1; i >= 0; i--) if (l[i] >= f - 1e-9) n = l[i]; }
    return Number((n * p).toPrecision(10));
  }
  function fmt(v, nk) { var t = Math.abs(v).toFixed(nk), p = t.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '’'); return (v < 0 && Number(t) !== 0 ? MINUS : '') + p.join(','); }
  function mit(st, v) { return fmt(v, st.nk) + (st.einheit ? ' ' + st.einheit : ''); }
  function vz(v) { return v > 0 ? '+' : v < 0 ? MINUS : ''; }
  function begrenzen(st, v) { return Math.max(st.y0, Math.min(st.y1, v)); }
  function mittel(l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : 0; }

  // ---- Auswertung (nur aus Antwort und Daten der Aufgabe) ----
  function bewerten(st, a) {
    var z = a.map(function (v, i) {
      var r = st.rows[st.g + i], d = v - r.wert;
      return { label: r.label, roh: r.roh, est: v, real: r.wert, d: d, ok: Math.abs(d) <= st.tol[i] + 1e-9, rel: r.wert !== 0 ? d / Math.abs(r.wert) * 100 : null, norm: Math.abs(d) / st.tol[i] };
    });
    var gut = z.filter(function (x) { return x.ok; }).length, worst = z.reduce(function (m, x) { return x.norm > m.norm ? x : m; }, z[0]);
    var text = gut + ' von ' + z.length + ' Punkten liegen innerhalb der Toleranz (' + st.tolText + ').';
    if (worst.d === 0) text += ' Der Punkt «' + worst.label + '» stimmt genau.';
    else text += (gut < z.length ? ' Der grösste Irrtum' : ' Die grösste Abweichung') + ' ist bei «' + worst.label + '»: Sie haben ' + mit(st, worst.est) + ' angegeben, wirklich sind es ' + mit(st, worst.real) + ' (' + fmt(Math.abs(worst.d), st.nk) + (st.einheit ? ' ' + st.einheit : '') + (worst.d > 0 ? ' zu hoch' : ' zu tief') + ').';
    if (gut < z.length) text += hinweis(st, z);
    return { zeilen: z, punkte: gut, text: text };
  }
  // Ein Satz zum Denkfehler: Richtung, Krümmung oder durchgehend zu hoch oder zu tief
  function hinweis(st, z) {
    var start = st.rows[st.g - 1].wert, rn = z[z.length - 1].real - start, en = z[z.length - 1].est - start;
    if (rn !== 0 && en !== 0 && (rn > 0) !== (en > 0)) return ' Die wirkliche Linie ' + (rn > 0 ? 'steigt' : 'sinkt') + ' weiter, Ihre Linie ' + (en > 0 ? 'steigt' : 'sinkt') + '.';
    if (z.length >= 2) {
      var vr = [start].concat(z.map(function (x) { return x.real; })), ve = [start].concat(z.map(function (x) { return x.est; })), dr = [], de = [], i;
      for (i = 1; i < vr.length; i++) { dr.push(Math.abs(vr[i] - vr[i - 1])); de.push(Math.abs(ve[i] - ve[i - 1])); }
      var half = Math.floor(dr.length / 2), kr = mittel(dr.slice(dr.length - half)) / (mittel(dr.slice(0, half)) || 1e-9), ke = mittel(de.slice(de.length - half)) / (mittel(de.slice(0, half)) || 1e-9);
      if (kr > 1.15 && ke < kr * 0.85) return ' In Wirklichkeit wird die Veränderung von Punkt zu Punkt grösser: Die Linie wird steiler. Ihre Linie verläuft gleichmässiger.';
      if (kr < 0.87 && ke > kr * 1.15) return ' In Wirklichkeit wird die Veränderung von Punkt zu Punkt kleiner: Die Linie wird flacher. Ihre Linie verläuft gleichmässiger oder steiler.';
    }
    if (z.every(function (x) { return x.d > 0; })) return ' Ihre Linie liegt überall zu hoch.';
    if (z.every(function (x) { return x.d < 0; })) return ' Ihre Linie liegt überall zu tief.';
    return '';
  }

  // ---- Diagramm ----
  function zeichne(st) {
    var svg = st.svg, W = Math.max(280, Math.round(svg.parentNode.clientWidth || st.W || 320)), H = W < 520 ? 300 : 340;
    st.W = W; st.H = H; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var L = 54, R = 14, T = 30, B = 44, pw = W - L - R, ph = H - T - B, pad = 14, rows = st.rows, n = rows.length, g = st.g, u = st.u, i;
    var X = function (k) { return L + pad + (n === 1 ? 0 : k * (pw - 2 * pad) / (n - 1)); };
    var Y = function (v) { return T + (st.y1 - begrenzen(st, v)) / (st.y1 - st.y0) * ph; };
    var trenner = (X(g - 1) + X(g)) / 2, abstand = n > 1 ? (pw - 2 * pad) / (n - 1) : 60, zeigt = st.gezeigt, frisch = st.gezeigt && st.frisch;
    st.geo = { X: X, Y: Y, L: L, T: T, pw: pw, ph: ph, trenner: trenner };
    function el(tag, klasse, attr, text) { var e = document.createElementNS(NS, tag); if (klasse) e.setAttribute('class', klasse); for (var a in attr) e.setAttribute(a, attr[a]); if (text !== undefined) e.textContent = text; svg.appendChild(e); return e; }

    el('rect', 'k-feld', { x: trenner, y: T, width: L + pw - trenner, height: ph });
    for (var t = Math.ceil(st.y0 / st.ts - 1e-9) * st.ts; t <= st.y1 + st.ts * 1e-6; t += st.ts) {
      var ty = Y(t); el('line', 'k-gitter', { x1: L, x2: L + pw, y1: ty, y2: ty }); el('text', 'k-tick', { x: L - 8, y: ty + 4, 'text-anchor': 'end' }, fmt(t, dez(st.ts)));
    }
    el('line', 'k-achse', { x1: L, x2: L + pw, y1: T + ph, y2: T + ph });
    var lang = rows.reduce(function (m, r) { return Math.max(m, r.roh.length); }, 1), schritt = Math.max(1, Math.ceil((lang * 7 + 10) / abstand));
    for (i = 0; i < n; i += schritt) el('text', 'k-tick', { x: X(i), y: T + ph + 17, 'text-anchor': 'middle' }, rows[i].roh);
    if (st.achse) el('text', 'k-titel', { x: L + pw / 2, y: H - 7, 'text-anchor': 'middle' }, st.achse);
    el('text', 'k-titel', { x: 4, y: 16, 'text-anchor': 'start' }, (st.wertname || 'Wert') + (st.einheit ? ' in ' + st.einheit : ''));
    el('line', 'k-trenner', { x1: trenner, x2: trenner, y1: T, y2: T + ph });
    if (trenner - 8 - 52 > L) el('text', 'k-bereich', { x: trenner - 8, y: T + 15, 'text-anchor': 'end' }, 'gegeben');
    if (!zeigt) el('text', 'k-bereich', { x: trenner + 8, y: T + 15, 'text-anchor': 'start' }, 'Ihre Schätzung');

    // Wirkliche Werte erst nach dem Prüfen
    if (frisch) for (i = 0; i < u; i++) {
      var r = rows[g + i], tol = st.tol[i], v = st.vals[i];
      el('rect', 'k-toleranz', { x: X(g + i) - 7, y: Y(r.wert + tol), width: 14, height: Math.max(2, Y(r.wert - tol) - Y(r.wert + tol)) });
      if (v !== null) el('line', 'k-abstand', { x1: X(g + i), x2: X(g + i), y1: Y(v), y2: Y(r.wert) });
    }
    var daten = rows.slice(0, zeigt ? n : g).map(function (q, k) { return X(k) + ',' + Y(q.wert); });
    if (daten.length > 1) el('polyline', 'k-daten', { points: daten.join(' ') });
    var weg = [X(g - 1) + ',' + Y(rows[g - 1].wert)];
    for (i = 0; i < u && st.vals[i] !== null; i++) weg.push(X(g + i) + ',' + Y(st.vals[i]));
    if (weg.length > 1) el('polyline', 'k-schaetzung', { points: weg.join(' ') });
    for (i = 0; i < (zeigt ? n : g); i++) el('circle', 'k-pkt', { cx: X(i), cy: Y(rows[i].wert), r: 5 });
    for (i = 0; i < u; i++) {
      var cx = X(g + i), w = st.vals[i];
      if (w === null) { var oy = T + ph - 17; el('circle', 'k-offen', { cx: cx, cy: oy, r: 11 }); el('text', 'k-offen-text', { x: cx, y: oy + 5, 'text-anchor': 'middle' }, '?'); } else {
        var cy = Y(w); el('polygon', 'k-est', { points: cx + ',' + (cy - 8) + ' ' + (cx + 8) + ',' + cy + ' ' + cx + ',' + (cy + 8) + ' ' + (cx - 8) + ',' + cy });
        if (frisch) { var ok = Math.abs(w - rows[g + i].wert) <= st.tol[i] + 1e-9; el('text', ok ? 'k-marke k-ja' : 'k-marke k-nein', { x: Math.min(cx + 9, W - 17), y: cy - 8, 'text-anchor': 'start' }, ok ? '✓' : '✗'); }
      }
    }
    if (zeigt) {
      var rl = rows[n - 1].wert, ev = st.vals[u - 1], ex = X(n - 1) + 8, hoeher = ev !== null && ev > rl;
      var ky = function (y) { return Math.max(T + 28, Math.min(T + ph - 8, y)); };
      el('text', 'k-ende', { x: ex, y: ky(Y(rl) + (hoeher ? 22 : -14)), 'text-anchor': 'end' }, 'Wirklichkeit');
      if (ev !== null) el('text', 'k-ende k-ende-est', { x: ex, y: ky(Y(ev) + (hoeher ? -14 : 22)), 'text-anchor': 'end' }, 'Ihre Schätzung');
    }
    if (st.aktiv !== null && st.vals[st.aktiv] !== null) el('text', 'k-ende', { x: Math.max(L + 30, Math.min(W - R - 30, X(g + st.aktiv))), y: Y(st.vals[st.aktiv]) - 16, 'text-anchor': 'middle' }, mit(st, st.vals[st.aktiv]));
    // Unsichtbare, grosse Griffe: tippen und ziehen
    for (i = 0; i < u; i++) el('circle', 'k-griff', { cx: X(g + i), cy: st.vals[i] === null ? T + ph - 17 : Y(st.vals[i]), r: Math.max(12, Math.min(22, abstand / 2)), 'data-i': i });
  }

  // ---- Werte setzen: Diagramm, Regler und Zahlenfeld bleiben gleich ----
  function zaehlen(st) {
    var n = st.vals.filter(function (v) { return v !== null; }).length, t = n + ' von ' + st.u + ' Punkten festgelegt.' + (n === st.u ? ' Sie können jetzt prüfen.' : '');
    if (st.status.textContent !== t) st.status.textContent = t;
  }
  function setze(st, i, v, quelle, still) {
    st.vals[i] = v === null || v === undefined ? null : v;
    var z = st.eingabe[i], w = st.vals[i];
    if (quelle !== 'regler') z.regler.value = String(w === null ? st.start : w);
    if (quelle !== 'feld') z.feld.value = w === null ? '' : fmt(w, st.nk);
    if (w === null) z.regler.removeAttribute('data-gesetzt'); else z.regler.setAttribute('data-gesetzt', '');
    z.regler.setAttribute('aria-valuetext', w === null ? 'noch nicht festgelegt' : mit(st, w));
    if (!still && st.gezeigt && st.frisch) { st.frisch = false; st.ergebnis.replaceChildren(); }
    zaehlen(st); zeichne(st);
  }
  function ausY(st, i, y) {
    var g = st.geo, v = st.y1 - (y - g.T) / g.ph * (st.y1 - st.y0);
    st.geaendert = true;
    setze(st, i, Number(begrenzen(st, Math.round((v - st.y0) / st.schritt) * st.schritt + st.y0).toFixed(6)), 'zeichnen');
  }
  // Zwischenstand: Nach jeder Eingabe (nicht bei jedem Ziehen) geht der angefangene Stand weg, damit nach einem Neustart nichts fehlt.
  function sichern(st) { if (typeof st.fertig === 'function' && st.vals.some(function (v) { return v !== null; })) st.fertig({ t: st.vals.map(function (v) { return v === null ? null : Number(v.toFixed(4)); }) }); }
  function lesenSchaetzung(t) { var v = zahl(t); return isFinite(v) ? v : null; }

  function tabelleGegeben(st, titel) {
    var d = h.neu('details', null, 'k-gegeben'), t = h.neu('table', null, 'k-tabelle'), kopf = h.neu('tr'), tb = h.neu('tbody'), th;
    d.appendChild(h.neu('summary', 'Gegebene Werte als Tabelle'));
    t.appendChild(h.neu('caption', titel || 'Gegebene Werte'));
    [st.achse || 'Punkt', (st.wertname || 'Wert') + (st.einheit ? ' (' + st.einheit + ')' : '')].forEach(function (x) { th = h.neu('th', x); th.scope = 'col'; kopf.appendChild(th); });
    t.appendChild(h.neu('thead')).appendChild(kopf);
    st.rows.slice(0, st.g).forEach(function (r) { var tr = h.neu('tr'), z = h.neu('th', r.roh); z.scope = 'row'; tr.append(z, h.neu('td', fmt(r.wert, st.nk), 'k-z')); tb.appendChild(tr); });
    t.appendChild(tb); d.appendChild(t); return d;
  }
  function tabelleErgebnis(st, erg) {
    var rahmen = h.neu('div', null, 'k-tabellenrahmen'), t = h.neu('table', null, 'k-tabelle'), kopf = h.neu('tr'), tb = h.neu('tbody'), e = st.einheit ? ' (' + st.einheit + ')' : '';
    t.appendChild(h.neu('caption', 'Ihre Schätzung und der wirkliche Wert'));
    [st.achse || 'Punkt', 'Ihre Schätzung' + e, 'Wirklicher Wert' + e, 'Abweichung (Schätzung minus Wert)'].forEach(function (x) { var th = h.neu('th', x); th.scope = 'col'; kopf.appendChild(th); });
    t.appendChild(h.neu('thead')).appendChild(kopf);
    erg.zeilen.forEach(function (x) {
      var tr = h.neu('tr'), z = h.neu('th', x.label), ab = h.neu('td', null, 'k-abw ' + (x.ok ? 'k-ja' : 'k-nein')),
        wie = x.d === 0 ? 'genau' : vz(x.d) + fmt(Math.abs(x.d), st.nk) + (x.rel === null ? '' : ' (' + vz(x.d) + fmt(Math.abs(x.rel), 1) + ' %)'), wo = x.d === 0 ? '' : x.d > 0 ? 'zu hoch' : 'zu tief';
      z.scope = 'row'; ab.append(h.neu('b', x.ok ? '✓ innerhalb' : '✗ ausserhalb'), h.neu('span', wie)); if (wo) ab.appendChild(h.neu('span', wo, 'k-wo'));
      tr.append(z, h.neu('td', fmt(x.est, st.nk), 'k-z'), h.neu('td', fmt(x.real, st.nk), 'k-z'), ab); tb.appendChild(tr);
    });
    t.appendChild(tb); rahmen.appendChild(t); return rahmen;
  }

  // ---- Das Format ----
  Kurslab.typ('kurve-schaetzen', {
    knopf: 'Prüfen',
    max: function (s) { var st = zustand.get(s); return st ? st.u : 0; },
    bereit: function (s, k, fertig) {
      var tab = s.querySelector('table');
      if (!tab) return h.befund('«' + k + '»: braucht eine <table> mit den Werten (Spalte 1 Beschriftung, Spalte 2 Wert, gegebene Zeilen mit data-gegeben).');
      var fehler = [], kopf = [], rows = [], nk = 0;
      h.alle('tr', tab).forEach(function (tr) {
        var c = Array.prototype.slice.call(tr.children);
        if (!c.some(function (x) { return x.tagName === 'TD'; })) { if (!kopf.length) kopf = c.map(function (x) { return h.knapp(x.textContent); }); return; }
        var roh = h.knapp(c[0].textContent), w = c.length > 1 ? zahl(c[1].textContent) : NaN;
        if (c.length < 2 || !roh) return fehler.push('Jede Zeile braucht zwei Zellen: Beschriftung und Wert.');
        if (!isFinite(w)) fehler.push('Der Wert von «' + roh + '» ist keine Zahl («' + h.knapp(c[1].textContent) + '»). In die zweite Zelle gehört nur die Zahl, z. B. 2500 oder 2,5.');
        else nk = Math.max(nk, Math.min(2, dezimal(c[1].textContent)));
        rows.push({ roh: roh, label: /^-?\d+([.,]\d+)?$/.test(roh) && kopf[0] ? kopf[0] + ' ' + roh : roh, wert: w, gegeben: tr.hasAttribute('data-gegeben') });
      });
      var g = rows.filter(function (r) { return r.gegeben; }).length, u = rows.length - g;
      if (!g) fehler.push('Keine Zeile hat data-gegeben. Mindestens die erste Zeile muss gegeben sein (<tr data-gegeben>).');
      if (g && !u) fehler.push('Alle Zeilen sind gegeben. Mindestens eine Zeile ohne data-gegeben muss geschätzt werden.');
      if (rows.slice(0, g).some(function (r) { return !r.gegeben; })) fehler.push('Die gegebenen Zeilen (data-gegeben) müssen oben stehen, die zu schätzenden darunter.');
      if (rows.length > GROSS) fehler.push('Die Tabelle hat ' + rows.length + ' Zeilen, erlaubt sind ' + GROSS + '.');
      var tt = h.knapp(s.getAttribute('data-toleranz') || ''), tm = /^(\d+(?:[.,]\d+)?)\s*(%?)$/.exec(tt), tw = tm ? zahl(tm[1]) : NaN;
      if (!(tw > 0)) fehler.push('data-toleranz fehlt oder ist keine Zahl über 0. Beispiele: data-toleranz="5%" (Prozent vom wirklichen Wert) oder data-toleranz="100" (in der Einheit).');
      else if (tm[2] && rows.slice(g).some(function (r) { return r.wert === 0; })) fehler.push('data-toleranz in Prozent geht nicht, wenn ein zu schätzender Wert 0 ist. Geben Sie die Toleranz in der Einheit an, z. B. data-toleranz="100".');
      var skala = {};
      ['min', 'max'].forEach(function (a) { var t = s.getAttribute('data-skala-' + a); if (t !== null) { skala[a] = zahl(t); if (!isFinite(skala[a])) fehler.push('data-skala-' + a + ' ist keine Zahl.'); } });
      if (!fehler.length) {
        var werte = rows.map(function (r) { return r.wert; }), lo = Math.min.apply(null, werte), hi = Math.max.apply(null, werte), unten = skala.min !== undefined ? skala.min : lo >= 0 ? 0 : lo, oben = hi <= unten ? unten + 1 : hi, luft = (oben - unten) * 0.12;
        var ts = stufe((oben + luft - unten) / 6), y0 = skala.min !== undefined ? skala.min : lo >= 0 ? 0 : Math.floor((lo - (oben - unten) * 0.08) / ts) * ts, y1 = skala.max !== undefined ? skala.max : Math.ceil((oben + luft) / ts - 1e-9) * ts;
        if (!(y1 > y0)) fehler.push('data-skala-min und data-skala-max passen nicht zusammen.');
        else if (lo < y0 || hi > y1) fehler.push('Die Werte der Tabelle (' + lo + ' bis ' + hi + ') liegen nicht zwischen data-skala-min und data-skala-max (' + y0 + ' bis ' + y1 + ').');
        else {
          if (s.hasAttribute('data-nachkomma')) { var nn = Number(s.getAttribute('data-nachkomma')); if (nn >= 0 && nn <= 3 && nn === Math.round(nn)) nk = nn; else fehler.push('data-nachkomma ist eine ganze Zahl von 0 bis 3.'); }
          var proz = !!tm[2], tol = rows.slice(g).map(function (r) { return proz ? Math.abs(r.wert) * tw / 100 : tw; }), ts2 = Math.max(Math.pow(10, -nk), stufe(Math.min((y1 - y0) / 150, Math.min.apply(null, tol) / 3), true));
          nk = Math.max(nk, dez(ts2));
          var st = {
            k: k, s: s, rows: rows, g: g, u: u, nk: nk, y0: y0, y1: y1, ts: skala.min !== undefined || skala.max !== undefined ? stufe((y1 - y0) / 6) : ts, schritt: ts2, tol: tol,
            tolText: '± ' + (proz ? fmt(tw, 1).replace(/,0$/, '') + ' %' : fmt(tw, dez(tw)) + (s.getAttribute('data-einheit') ? ' ' + s.getAttribute('data-einheit') : '')),
            einheit: h.knapp(s.getAttribute('data-einheit') || ''), achse: h.knapp(s.getAttribute('data-achse') || '') || kopf[0] || '', wertname: kopf[1] || '',
            vals: rows.slice(g).map(function () { return null; }), eingabe: [], gezeigt: false, frisch: false, aktiv: null, tipp: null, W: 0, H: 0, geo: null, loesung: null, verschoben: false, fertig: fertig, geaendert: false
          };
          st.start = Math.round((begrenzen(st, rows[g - 1].wert) - y0) / ts2) * ts2 + y0;
          aufbauen(st, tab);
          return;
        }
      }
      fehler.forEach(function (f) { h.befund('«' + k + '»: ' + f); });
    },
    lesen: function (s) { var st = zustand.get(s); if (!st || st.vals.some(function (v) { return v === null; })) return null; return st.vals.map(function (v) { return Number(v.toFixed(4)); }); },
    leer: function (s) {
      var st = zustand.get(s), fehlt = st ? st.rows.slice(st.g).filter(function (r, i) { return st.vals[i] === null; }).map(function (r) { return r.label; }) : [];
      return fehlt.length ? 'Legen Sie zuerst alle Punkte fest. Es fehlt noch: ' + fehlt.join(', ') + '. Tippen Sie ins Diagramm oder benutzen Sie Regler und Zahlenfelder.' : 'Bitte legen Sie zuerst Ihre Schätzung fest.';
    },
    setzen: function (s, a) {
      var st = zustand.get(s), l = a && !Array.isArray(a) ? a.t : a; // angefangener Stand: { t: [Zahl oder null, …] }
      if (!st || !Array.isArray(l) || l.length !== st.u || l.some(function (v) { return v !== null && (typeof v !== 'number' || !isFinite(v)); })) throw new Error('alter Stand passt nicht');
      l.forEach(function (v, i) { setze(st, i, v, 'setzen', true); });
    },
    werten: function (s, a) {
      var st = zustand.get(s); if (!st || (Array.isArray(a) && a.length !== st.u)) return { punkte: 0, von: st ? st.u : 1, text: '' };
      if (!Array.isArray(a)) return { offen: true, text: '' }; // angefangen, noch nicht geprüft
      var erg = bewerten(st, a); st.gezeigt = true; st.frisch = true;
      st.ergebnis.replaceChildren(tabelleErgebnis(st, erg));
      var rm = s.querySelector('.rm'); if (!st.verschoben && rm) { rm.after(st.ergebnis); st.verschoben = true; }
      if (st.loesung && !st.loesung.isConnected) st.ergebnis.after(st.loesung);
      zeichne(st);
      return { punkte: erg.punkte, von: st.u, text: erg.text };
    },
    alsText: function (s, a) {
      var st = zustand.get(s); if (!st) return '–'; if (!Array.isArray(a)) return 'noch nicht geprüft';
      var erg = bewerten(st, a); return a.map(function (v, i) { return st.rows[st.g + i].label + ': ' + fmt(v, st.nk); }).join('; ') + (st.einheit ? ' ' + st.einheit : '') + ' (' + erg.punkte + ' von ' + st.u + ' innerhalb der Toleranz)';
    },
    // Probe: die wirklichen Werte in die Zahlenfelder tippen
    loesen: function (s) {
      var st = zustand.get(s); st.eingabe.forEach(function (z, i) { z.feld.value = String(st.rows[st.g + i].wert); z.feld.dispatchEvent(new Event('input', { bubbles: true })); });
    },
    // Probe: die gerade Fortsetzung der letzten gegebenen Strecke, die typische Annahme
    falsch: function (s) {
      var st = zustand.get(s), g = st.g, letzter = st.rows[g - 1].wert, stg = g > 1 ? letzter - st.rows[g - 2].wert : 0;
      var v = st.rows.slice(g).map(function (r, i) { return begrenzen(st, letzter + stg * (i + 1)); });
      if (v.every(function (x, i) { return Math.abs(x - st.rows[g + i].wert) <= st.tol[i]; })) { var l = st.u - 1, r = st.rows[g + l].wert, tol = st.tol[l] * 3; v[l] = r + tol <= st.y1 ? r + tol : r - tol; }
      st.eingabe.forEach(function (z, i) { z.feld.value = String(v[i]); z.feld.dispatchEvent(new Event('input', { bubbles: true })); });
    }
  });

  // Baut Diagramm, Regler und Tabellen; die Tabelle mit den wirklichen Werten verschwindet aus der Seite.
  function aufbauen(st, tab) {
    var s = st.s, k = st.k, titel = tab.querySelector('caption') ? h.knapp(tab.querySelector('caption').textContent) : '', lo = s.querySelector('.loesung'), i;
    if (lo) { st.loesung = lo; lo.remove(); }
    var anleitung = h.neu('p', 'Legen Sie fest, wie die Linie weitergeht: Tippen oder ziehen Sie im Diagramm, oder benutzen Sie die Regler und Zahlenfelder.', 'kk-leise k-hinweis'), kasten = h.neu('div', null, 'k-plot');
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Liniendiagramm' + (titel ? ': ' + titel : '') + '. Die gegebenen Werte stehen in der Tabelle darunter, Ihre Schätzung geben Sie mit den Reglern ein.');
    kasten.appendChild(svg); st.svg = svg;
    st.status = h.neu('p', null, 'k-status'); st.status.setAttribute('role', 'status'); st.ergebnis = h.neu('div', null, 'k-ergebnis');
    var liste = h.neu('ul', null, 'k-zeilen');
    for (i = 0; i < st.u; i++) (function (i) {
      var r = st.rows[st.g + i], id = 'kk-' + k + '-' + i, li = h.neu('li', null, 'k-zeile'), name = h.neu('label', r.label, 'k-name'), reg = h.neu('input', null, 'k-regler'), feld = h.neu('input', null, 'k-feld-zahl'), wert = h.neu('span', null, 'k-wert'), ein = h.neu('span', st.einheit, 'k-einheit');
      name.htmlFor = id + '-z'; reg.type = 'range'; reg.setAttribute('min', String(st.y0)); reg.setAttribute('max', String(st.y1)); reg.setAttribute('step', String(st.schritt)); reg.value = String(st.start); reg.setAttribute('aria-label', r.label + ' (Regler)'); reg.setAttribute('aria-valuetext', 'noch nicht festgelegt');
      feld.type = 'text'; feld.id = id + '-z'; feld.setAttribute('inputmode', 'decimal'); feld.autocomplete = 'off'; feld.placeholder = '?'; ein.id = id + '-e'; feld.setAttribute('aria-describedby', ein.id);
      reg.addEventListener('input', function () { setze(st, i, Number(reg.value), 'regler'); }); reg.addEventListener('change', function () { sichern(st); });
      feld.addEventListener('input', function () { var v = lesenSchaetzung(feld.value); if (v !== null) setze(st, i, v, 'feld'); else if (!feld.value.trim()) setze(st, i, null, 'feld'); });
      feld.addEventListener('change', function () {
        var v = lesenSchaetzung(feld.value);
        if (v === null) { feld.value = st.vals[i] === null ? '' : fmt(st.vals[i], st.nk); return; }
        var b = begrenzen(st, v); if (b !== v) st.status.textContent = 'Die Skala reicht von ' + fmt(st.y0, st.nk) + ' bis ' + fmt(st.y1, st.nk) + '. Ihr Wert wurde angepasst.';
        setze(st, i, Number(b.toFixed(st.nk)), 'neu'); sichern(st);
      });
      wert.append(feld, ein); li.append(name, reg, wert); liste.appendChild(li); st.eingabe.push({ regler: reg, feld: feld });
    })(i);
    var frag = document.createDocumentFragment(); frag.append(anleitung, kasten, st.status, liste, tabelleGegeben(st, titel), st.ergebnis);
    tab.replaceWith(frag); zustand.set(s, st);

    // Tippen und Ziehen im Diagramm; auf dem Handy zählt ein Tippen auf die Fläche erst beim Loslassen, damit Wischen die Seite weiter bewegt.
    function pos(e) { var r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * st.W / (r.width || st.W), y: (e.clientY - r.top) * st.H / (r.height || st.H) }; }
    function naechster(p) {
      var g = st.geo; if (p.x < g.trenner - 6 || p.y < g.T - 14 || p.y > g.T + g.ph + 14) return -1; var b = -1, d = 1e9;
      for (var j = 0; j < st.u; j++) { var q = Math.abs(g.X(st.g + j) - p.x); if (q < d) { d = q; b = j; } } return b;
    }
    function gesperrt() { return s.classList.contains('gesperrt'); }
    svg.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || gesperrt()) return;
      var griff = e.target.closest ? e.target.closest('.k-griff') : null, p = pos(e);
      if (e.pointerType === 'touch' && !griff) { st.tipp = { x: e.clientX, y: e.clientY, p: p }; return; }
      var j = griff ? Number(griff.getAttribute('data-i')) : naechster(p); if (j < 0) return;
      st.aktiv = j; try { svg.setPointerCapture(e.pointerId); } catch (x) { /* ohne Fangen geht es auch */ } ausY(st, j, p.y); e.preventDefault();
    });
    svg.addEventListener('pointermove', function (e) { if (st.aktiv !== null) ausY(st, st.aktiv, pos(e).y); });
    function ende(e) {
      var t = st.tipp; st.tipp = null;
      if (t && e.type === 'pointerup' && Math.abs(e.clientX - t.x) < 10 && Math.abs(e.clientY - t.y) < 10) { var j = naechster(t.p); if (j >= 0) ausY(st, j, t.p.y); }
      if (st.aktiv !== null) { st.aktiv = null; zeichne(st); }
      if (st.geaendert) { st.geaendert = false; sichern(st); }
    }
    svg.addEventListener('pointerup', ende); svg.addEventListener('pointercancel', ende);
    if (typeof ResizeObserver === 'function') new ResizeObserver(function () { var b = Math.max(280, Math.round(kasten.clientWidth || 0)); if (kasten.clientWidth && b !== st.W) zeichne(st); }).observe(kasten);
    zaehlen(st); zeichne(st);
  }
})();
