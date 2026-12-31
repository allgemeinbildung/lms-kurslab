(function () {
  'use strict';
  var h = Kurslab.hilfe, stufen = function (s) { return h.alle('.stufe', s); };
  Kurslab.typ('ampel', {
    knopf: 'Prüfen', max: 1,
    bereit: function (s, k) {
      var ul = s.querySelector('ul'); if (!ul) return h.befund('«' + k + '»: braucht <ul> mit den Stufen.');
      h.alle('li', ul).forEach(function (li, n) { var b = h.neu('button', li.textContent, 'stufe'); b.setAttribute('aria-pressed', 'false'); b.onclick = function () { stufen(s).forEach(function (x, i) { x.setAttribute('aria-pressed', String(i === n)); }); }; li.replaceChildren(b); });
    },
    lesen: function (s) { var n = stufen(s).findIndex(function (b) { return b.getAttribute('aria-pressed') === 'true'; }); return n < 0 ? null : n; },
    setzen: function (s, a) { stufen(s)[a].click(); },
    werten: function (s, a) { var ok = a === Number(s.getAttribute('data-richtig')) - 1; return { punkte: ok ? 1 : 0, von: 1, text: ok ? 'Richtig.' : 'Lesen Sie die Aussage nochmals.' }; },
    alsText: function (s, a) { return stufen(s)[a].textContent; },
    loesen: function (s) { stufen(s)[Number(s.getAttribute('data-richtig')) - 1].click(); },
    falsch: function (s) { stufen(s)[Number(s.getAttribute('data-richtig')) % 3].click(); }
  });
})();
