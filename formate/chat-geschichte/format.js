(function () {
  'use strict';
  var h = Kurslab.hilfe, ZUSTAND = new WeakMap(), MAXSCHRITTE = 250;

  // ---- Gespräch lesen und prüfen ----
  function zahl(t) { var w = String(t).trim(), n = Number(w.replace(',', '.')); return w === '' || !isFinite(n) ? null : n; }

  function lesenModell(s, k) {
    var m = { stationen: Object.create(null), reihenfolge: [], start: null, max: 0, beste: [], schlechte: [], ok: false }, elemente = h.alle('[data-station]', s);
    if (!elemente.length) { h.befund('«' + k + '»: braucht Stationen (<section data-station="start">).'); return m; }
    elemente.forEach(function (el) {
      var id = (el.getAttribute('data-station') || '').trim();
      if (!id) return h.befund('«' + k + '»: Eine Station hat keinen Namen (data-station).');
      if (m.stationen[id]) return h.befund('«' + k + '»: Die Station «' + id + '» kommt zweimal vor.');
      var st = { id: id, nachrichten: [], knoepfe: [] };
      h.alle('p', el).forEach(function (p) { var t = h.knapp(p.textContent); if (t) st.nachrichten.push({ text: t, hinweis: p.hasAttribute('data-hinweis') }); });
      if (!st.nachrichten.length) h.befund('«' + k + '», Station «' + id + '»: braucht mindestens eine Nachricht (<p>).');
      var knoepfe = h.alle('button', el);
      if (knoepfe.length > 9) h.befund('«' + k + '», Station «' + id + '»: höchstens neun Antworten, hier sind es ' + knoepfe.length + '.');
      knoepfe.forEach(function (b, n) {
        var text = h.knapp(b.textContent), ziel = (b.getAttribute('data-zu') || '').trim(), p = b.hasAttribute('data-punkte') ? zahl(b.getAttribute('data-punkte')) : 0;
        if (!text) h.befund('«' + k + '», Station «' + id + '»: Antwort ' + (n + 1) + ' hat keinen Text.');
        if (!ziel) h.befund('«' + k + '», Station «' + id + '»: Die Antwort «' + text + '» hat kein Ziel (data-zu).');
        if (p === null) { h.befund('«' + k + '», Station «' + id + '»: data-punkte bei «' + text + '» ist keine Zahl: «' + b.getAttribute('data-punkte') + '».'); p = 0; }
        st.knoepfe.push({ text: text, zu: ziel, punkte: h.rund(p), rm: h.knapp(b.getAttribute('data-rm') || '') });
      });
      m.stationen[id] = st; m.reihenfolge.push(id);
    });
    m.start = m.stationen.start;
    if (!m.start) { h.befund('«' + k + '»: Es fehlt die Station «start» (<section data-station="start">).'); return m; }
    m.ok = true; analysieren(m, k); return m;
  }

  // Erreichbarkeit, Sackgassen, Schleifen mit Punkten und das Maximum (beste Punktsumme aller Wege)
  function analysieren(m, k) {
    var ids = m.reihenfolge, kanten = [];
    ids.forEach(function (id) {
      m.stationen[id].knoepfe.forEach(function (b, n) {
        if (b.zu && !m.stationen[b.zu]) h.befund('«' + k + '», Station «' + id + '»: Die Antwort «' + b.text + '» führt zu «' + b.zu + '», diese Station gibt es nicht.');
        else if (b.zu) kanten.push({ von: id, nach: b.zu, nr: n, p: b.punkte });
      });
    });
    var da = {}, rueck = {}, enden = ids.filter(function (id) { return !m.stationen[id].knoepfe.length; });
    da.start = true; for (var changed = true; changed;) { changed = false; kanten.forEach(function (e) { if (da[e.von] && !da[e.nach]) { da[e.nach] = true; changed = true; } }); }
    enden.forEach(function (id) { rueck[id] = true; });
    for (changed = true; changed;) { changed = false; kanten.forEach(function (e) { if (rueck[e.nach] && !rueck[e.von]) { rueck[e.von] = true; changed = true; } }); }
    ids.forEach(function (id) {
      if (!da[id]) h.befund('«' + k + '»: Zur Station «' + id + '» führt keine Antwort, man erreicht sie nie.');
      else if (!rueck[id]) h.befund('«' + k + '»: Die Station «' + id + '» ist eine Sackgasse: Von dort führt kein Weg zu einem Ende (einer Station ohne Antworten).');
    });
    if (!enden.some(function (id) { return da[id]; })) { h.befund('«' + k + '»: Kein Ende erreichbar. Ein Ende ist eine Station ohne Antworten.'); return; }
    if (!rueck.start) return;
    var knoten = ids.filter(function (id) { return da[id] && rueck[id]; }), nutz = kanten.filter(function (e) { return da[e.von] && rueck[e.von] && da[e.nach] && rueck[e.nach]; });
    // Längster Weg nach Bellman-Ford; ändert sich nach genug Durchgängen noch etwas, gibt es eine Schleife mit Pluspunkten.
    function suche(vorzeichen) {
      var dist = { start: 0 }, vor = {}, letzter = null, schleife = false;
      for (var i = 0; i <= knoten.length; i++) {
        letzter = null;
        nutz.forEach(function (e) { if (dist[e.von] === undefined) return; var c = dist[e.von] + vorzeichen * e.p; if (dist[e.nach] === undefined || c > dist[e.nach] + 1e-9) { dist[e.nach] = c; vor[e.nach] = e; letzter = e.nach; } });
        if (letzter === null) break; if (i === knoten.length) schleife = true;
      }
      if (schleife) {
        var x = letzter; for (var j = 0; j < knoten.length; j++) x = vor[x].von;
        var z = [x], y = vor[x].von; while (y !== x && z.length < 30) { z.push(y); y = vor[y].von; } z.push(x); return { schleife: z.reverse() };
      }
      var best = null; enden.forEach(function (id) { if (dist[id] !== undefined && (best === null || dist[id] > dist[best])) best = id; });
      var weg = [], c = best; while (c !== 'start' && weg.length <= knoten.length) { var e = vor[c]; weg.unshift(e.nr); c = e.von; }
      return { wert: dist[best], weg: weg };
    }
    // Zur Not (Schleife mit Minuspunkten): kürzester Weg zum nächsten Ende
    function kurz() {
      var wege = { start: [] }, reihe = ['start'];
      for (var i = 0; i < reihe.length; i++) { var id = reihe[i]; if (enden.indexOf(id) >= 0) return wege[id]; nutz.forEach(function (e) { if (e.von === id && !wege[e.nach]) { wege[e.nach] = wege[id].concat([e.nr]); reihe.push(e.nach); } }); }
      return [];
    }
    var gut = suche(1);
    if (gut.schleife) { h.befund('«' + k + '»: Schleife mit Punkten (' + gut.schleife.map(function (x) { return '«' + x + '»'; }).join(' → ') + '): Wer sie wiederholt, sammelt beliebig viele Punkte. Geben Sie in der Schleife 0 oder weniger Punkte.'); return; }
    m.max = h.rund(gut.wert); m.beste = gut.weg;
    if (!(m.max > 0)) { h.befund('«' + k + '»: Auf keinem Weg gibt es Punkte. Setzen Sie data-punkte bei den guten Antworten.'); return; }
    var schlecht = suche(-1); m.schlechte = schlecht.schleife ? kurz() : schlecht.weg;
  }

  // Der Weg ist eine Ziffernfolge: je Entscheid die Nummer der Antwort in der Station (ab 0, in der Reihenfolge im HTML)
  function ablauf(m, pfad) {
    pfad = String(pfad === null || pfad === undefined ? '' : pfad);
    if (!/^\d*$/.test(pfad)) throw new Error('Der gespeicherte Weg passt nicht zum Gespräch.');
    var st = m.start, schritte = [], summe = 0;
    for (var i = 0; i < pfad.length; i++) {
      var n = Number(pfad.charAt(i)), kn = st.knoepfe[n]; if (!kn || !m.stationen[kn.zu]) throw new Error('Der gespeicherte Weg passt nicht zum Gespräch.');
      schritte.push({ von: st, nr: n, knopf: kn }); summe += kn.punkte; st = m.stationen[kn.zu];
    }
    return { schritte: schritte, station: st, ende: st.knoepfe.length === 0, punkte: h.rund(summe) };
  }

  // ---- Anzeige ----
  function reduziert() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function mitZeit(st) { return !reduziert() && st.tempo !== 'sofort'; }
  function rollen(st, el) { try { el.scrollIntoView({ block: 'nearest', behavior: reduziert() ? 'auto' : 'smooth' }); } catch (e) { /* ohne Scrollen */ } }

  function blase(st, n, neuDa) {
    var b;
    if (n.art === 'hinweis') { b = h.neu('div', n.text, 'cg-hinweis'); }
    else {
      b = h.neu('div', null, 'cg-blase ' + (n.art === 'ich' ? 'cg-ich' : 'cg-gegen'));
      b.append(h.neu('span', (n.art === 'ich' ? 'Sie' : st.name) + ': ', 'cg-nur-sr'), h.neu('span', n.text, 'cg-text'));
    }
    if (neuDa) b.classList.add('cg-neu-da');
    st.verlauf.appendChild(b); if (neuDa) rollen(st, b); return b;
  }
  function tippen(st) {
    var t = h.neu('div', null, 'cg-blase cg-gegen cg-tippt'); t.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) t.appendChild(h.neu('span', null, 'cg-punkt')); st.verlauf.appendChild(t); rollen(st, t); return t;
  }
  function abbrechen(st) {
    st.gen++; if (st.timer) clearTimeout(st.timer); st.timer = null; st.weiter = null; st.eil = false;
    if (st.tipp) { st.tipp.remove(); st.tipp = null; }
  }
  // Zeigt die Nachrichten der Reihe nach, mit kurzem «schreibt …»; danach wird «danach» gerufen. Ein neuer Aufruf bricht den alten ab.
  function spielen(st, liste, danach) {
    abbrechen(st); var g = st.gen, i = 0;
    (function schritt() {
      st.timer = null; st.weiter = null; if (g !== st.gen) return;
      if (i >= liste.length) return danach();
      var n = liste[i++];
      if (n.hinweis) { blase(st, { art: 'hinweis', text: n.text }, true); return schritt(); }
      if (st.eil || !mitZeit(st)) { blase(st, { art: 'gegen', text: n.text }, true); return schritt(); }
      st.tipp = tippen(st);
      st.weiter = function () { if (st.tipp) { st.tipp.remove(); st.tipp = null; } blase(st, { art: 'gegen', text: n.text }, true); schritt(); };
      st.timer = setTimeout(st.weiter, Math.min(900, 380 + n.text.length * 8));
    })();
  }
  // Alles Wartende sofort zeigen (Probe und «loesen»)
  function sofort(st) { if (!st.timer) return; clearTimeout(st.timer); var f = st.weiter; st.timer = null; st.eil = true; try { f(); } finally { st.eil = false; } }

  function aktuell(st) { return ablauf(st.m, st.pfad); }
  function fokusFrei(st) { var a = document.activeElement; return !a || a === document.body || st.box.contains(a); }

  function zeigeWahl(st, fokus) {
    var l = aktuell(st), stn = l.station;
    st.wahl.replaceChildren(st.titel); st.aus.hidden = true; st.kopfKnopf.hidden = !st.pfad.length;
    if (l.ende) { st.wahl.hidden = true; return; }
    if (st.pfad.length >= MAXSCHRITTE) { st.titel.textContent = 'Dieses Gespräch ist sehr lang geworden. Beginnen Sie bitte von vorn.'; st.wahl.hidden = false; return; }
    st.titel.textContent = 'Wie antworten Sie?';
    var liste = stn.knoepfe.map(function (b, n) { return { b: b, n: n }; });
    if (!st.fest) liste = h.mischen(liste, st.k + '-' + stn.id);
    liste.forEach(function (x) {
      var b = h.neu('button', x.b.text, 'cg-antwort'); b.setAttribute('data-nr', String(x.n)); b.onclick = function () { waehlen(st, x.n); }; st.wahl.appendChild(b);
    });
    st.wahl.hidden = false; if (fokus) rollen(st, st.wahl); // beim Öffnen der Lektion nie von selbst nach unten springen
    if (fokus && fokusFrei(st)) { var erste = st.wahl.querySelector('button'); if (erste) erste.focus(); }
  }

  function urteil(station, kn) {
    var ps = station.knoepfe.map(function (b) { return b.punkte; }), hoch = Math.max.apply(null, ps), tief = Math.min.apply(null, ps);
    if (hoch === tief) return null;
    var x = kn.punkte === hoch ? { klasse: 'cg-gut', text: '✓ Beste Wahl' } : kn.punkte === tief ? { klasse: 'cg-schlecht', text: '✗ Weniger gut' } : { klasse: 'cg-mittel', text: 'Teilweise gut' };
    x.hoch = hoch; return x;
  }
  // Auswertung der eigenen Wahlen; darf beliebig oft laufen
  function fuelle(st) {
    var l = aktuell(st); if (!l.ende) return;
    var liste = h.neu('ol', null, 'cg-liste'), bewertet = 0, beste = 0;
    l.schritte.forEach(function (sc, i) {
      var u = urteil(sc.von, sc.knopf), li = h.neu('li', null, 'cg-eintrag' + (u ? ' ' + u.klasse : ''));
      var kopf = (i + 1) + '. Entscheid' + (u ? ': ' + u.text : ''), punkte = u ? ' (' + h.komma(sc.knopf.punkte) + ' von ' + h.komma(u.hoch) + ' Punkten)' : '';
      li.appendChild(h.neu('p', kopf + punkte, 'cg-urteil'));
      li.appendChild(h.neu('p', 'Ihre Antwort: «' + sc.knopf.text + '»', 'cg-zitat'));
      if (sc.knopf.rm) li.appendChild(h.neu('p', sc.knopf.rm, 'cg-erkl'));
      if (u) {
        bewertet++; if (u.klasse === 'cg-gut') beste++;
        else { var b = sc.von.knoepfe.reduce(function (a, x) { return x.punkte > a.punkte ? x : a; }); li.appendChild(h.neu('p', 'Mehr Punkte hätte diese Antwort gegeben: «' + b.text + '»', 'cg-besser')); }
      }
      liste.appendChild(li);
    });
    var teile = [h.neu('h4', 'Auswertung', 'cg-aus-titel')];
    teile[0].tabIndex = -1; st.ausTitel = teile[0];
    teile.push(h.neu('p', bewertet ? beste + ' von ' + bewertet + ' Entscheiden waren die beste Wahl. Das Gespräch ist zu Ende.' : 'Das Gespräch ist zu Ende.', 'cg-summe'), liste);
    var nochmals = h.neu('button', 'Nochmals von vorn', 'cg-nochmals'); nochmals.onclick = function () { neustart(st); };
    teile.push(nochmals, h.neu('p', 'Ihre Punkte für diese Aufgabe werden dann neu gezählt.', 'kk-leise'));
    st.aus.replaceChildren.apply(st.aus, teile);
  }
  function zeigeAus(st, fokus) {
    st.wahl.hidden = true; st.kopfKnopf.hidden = true; st.aus.hidden = false;
    if (fokus) { rollen(st, st.aus); if (st.ausTitel && fokusFrei(st)) st.ausTitel.focus({ preventScroll: true }); }
  }

  function waehlen(st, n) {
    if (st.pfad.length >= MAXSCHRITTE) return;
    var kn = aktuell(st).station.knoepfe[n]; if (!kn) return;
    st.pfad += String(n); var ziel = st.m.stationen[kn.zu], ende = !ziel.knoepfe.length;
    blase(st, { art: 'ich', text: kn.text }, true); st.wahl.hidden = true; st.wahl.replaceChildren(st.titel); st.kopfKnopf.hidden = false;
    st.verlauf.focus({ preventScroll: true });
    // Mitten im Gespräch wird jede Wahl sofort gemerkt; das Ende erst, wenn die letzten Worte stehen: Die Punkte verraten sonst zu früh, wie es ausgeht.
    if (!ende) st.fertig(st.pfad);
    spielen(st, ziel.nachrichten, function () { if (ende) { st.fertig(st.pfad); fuelle(st); zeigeAus(st, true); } else zeigeWahl(st, true); });
  }

  // Zeigt das Gespräch bis zu diesem Weg, ohne Verzögerung (Start, gespeicherter Stand, Neustart)
  function aufbauen(st, pfad) {
    var l = ablauf(st.m, pfad); abbrechen(st); st.pfad = String(pfad || ''); st.verlauf.replaceChildren();
    var schreib = function (liste) { liste.forEach(function (n) { blase(st, { art: n.hinweis ? 'hinweis' : 'gegen', text: n.text }, false); }); };
    schreib(st.m.start.nachrichten);
    l.schritte.forEach(function (sc) { blase(st, { art: 'ich', text: sc.knopf.text }, false); schreib(st.m.stationen[sc.knopf.zu].nachrichten); });
    if (l.ende) { fuelle(st); zeigeAus(st, false); } else zeigeWahl(st, false);
  }
  function neustart(st) {
    aufbauen(st, ''); st.fertig(''); st.verlauf.focus({ preventScroll: true }); var erste = st.wahl.querySelector('button'); if (erste) erste.focus();
  }

  function klickWeg(s, weg) {
    var st = ZUSTAND.get(s); sofort(st); if (st.pfad) neustart(st);
    weg.forEach(function (n) {
      sofort(st); var b = h.alle('.cg-antwort', st.wahl).filter(function (x) { return x.getAttribute('data-nr') === String(n); })[0];
      if (!b) throw new Error('Die Antwort ' + (n + 1) + ' wird an dieser Stelle nicht angeboten.'); b.click();
    });
    sofort(st);
  }

  Kurslab.typ('chat-geschichte', {
    max: function (s) { var st = ZUSTAND.get(s); return st ? st.m.max : 0; },
    bereit: function (s, k, fertig) {
      var m = lesenModell(s, k), stationen = h.alle('[data-station]', s), name = h.knapp(s.getAttribute('data-gegenueber') || '');
      if (!name) { h.befund('«' + k + '»: braucht data-gegenueber (Name der Person, mit der geschrieben wird).'); name = 'Gegenüber'; }
      var st = { k: k, m: m, name: name, gen: 0, pfad: '', fertig: fertig, fest: s.hasAttribute('data-fest'), tempo: s.getAttribute('data-tempo') || '', timer: null, weiter: null, tipp: null, eil: false, ausTitel: null };
      ZUSTAND.set(s, st); if (!m.ok) return;
      var rolle = h.knapp(s.getAttribute('data-rolle') || ''), wort = name.split(/\s+/), kuerzel = (s.getAttribute('data-kuerzel') || wort[wort.length - 1].charAt(0)).toUpperCase();
      var box = h.neu('div', null, 'cg'), kopf = h.neu('div', null, 'cg-kopf'), avatar = h.neu('span', kuerzel, 'cg-avatar'), wer = h.neu('span', null, 'cg-wer');
      avatar.setAttribute('aria-hidden', 'true'); wer.append(h.neu('b', name)); if (rolle) wer.append(h.neu('span', rolle, 'cg-rolle'));
      var neu = h.neu('button', 'Von vorn', 'cg-neu'); neu.setAttribute('aria-label', 'Gespräch von vorn beginnen'); neu.hidden = true; neu.onclick = function () { neustart(st); };
      kopf.append(avatar, wer, neu);
      var verlauf = h.neu('div', null, 'cg-verlauf'); verlauf.setAttribute('role', 'log'); verlauf.setAttribute('aria-label', 'Gespräch: ' + name); verlauf.tabIndex = -1;
      var wahl = h.neu('div', null, 'cg-wahl'), titel = h.neu('p', 'Wie antworten Sie?', 'cg-wahl-titel'); titel.id = 'cg-titel-' + k; wahl.setAttribute('role', 'group'); wahl.setAttribute('aria-labelledby', titel.id);
      var aus = h.neu('div', null, 'cg-aus'); aus.hidden = true;
      box.append(kopf, verlauf, wahl, aus); stationen[0].before(box); stationen.forEach(function (x) { x.remove(); });
      st.box = box; st.verlauf = verlauf; st.wahl = wahl; st.titel = titel; st.aus = aus; st.kopfKnopf = neu;
      aufbauen(st, '');
    },
    lesen: function (s) { var st = ZUSTAND.get(s); return st && st.pfad ? st.pfad : null; },
    setzen: function (s, antwort) { var st = ZUSTAND.get(s); aufbauen(st, antwort); },
    werten: function (s, antwort) {
      var st = ZUSTAND.get(s), l = ablauf(st.m, antwort);
      if (!l.ende) { var lo = s.querySelector('.loesung'); if (lo) lo.hidden = true; return { offen: true, text: '' }; }
      var summe = Math.max(0, l.punkte), max = st.m.max;
      return { punkte: Math.min(summe, max), von: max, text: 'Sie haben ' + h.komma(summe) + ' von ' + h.komma(max) + ' Punkten erreicht.' + (summe >= max ? ' Das ist der beste Weg.' : '') };
    },
    alsText: function (s, antwort) {
      var st = ZUSTAND.get(s); try { return ablauf(st.m, antwort).schritte.map(function (sc, i) { return (i + 1) + '. ' + sc.knopf.text; }).join('\n') || '(noch keine Antwort)'; } catch (e) { return String(antwort); }
    },
    loesen: function (s) { klickWeg(s, ZUSTAND.get(s).m.beste); },
    falsch: function (s) { klickWeg(s, ZUSTAND.get(s).m.schlechte); }
  });
})();
