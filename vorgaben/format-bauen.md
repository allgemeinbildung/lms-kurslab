---
zweck: format-bauen
typen: [HTML]
---

# Ein Format bauen

Ein Format ist eine wiederverwendbare Übungsform für SCORM-Kurse: `data-typ="<name>"`. Es enthält kein Thema. Der Inhalt steht im HTML der Lektion,
das Verhalten im Format. Punkte, Prüfknopf, Rückmeldung, Lernstand, Sperre, Download und Meldung ans LMS macht die Laufzeit.

**Zuerst fragen, ob es ein neues Format braucht.** `kurslab_formate` und die festen Typen in «scorm-kurs» ansehen. Eine Übung, die nur in einem Kurs vorkommt, bleibt eine eigene Übung.

## Ordner `formate/<name>/`

| Datei | Inhalt |
|---|---|
| `format.yaml` | `name`, `zweck` (ein Satz), `einsatz` (wann ja, wann besser etwas anderes), `stufe` (Bloom), `punkte`, `tastatur` (wie ohne Maus), `aufbau` (alle Attribute, für den Chat), `felder` (freiwillig: Attribut → Bezeichnung in der Werkstatt) |
| `format.js` | meldet das Format an |
| `format.css` | freiwillig; jeder Selektor enthält `[data-typ=<name>]` |
| `beispiel.html` | eine vollständige Aufgabe aus dem ABU, nur `<section data-aufgabe=… data-typ="<name>">…</section>`. Vorlage für den Chat und Testfall |

## `format.js`

```js
(function () {
  'use strict';
  var h = Kurslab.hilfe; // alle(sel, el), neu(tag, text, klasse), knapp(t), komma(n), rund(n), mischen(liste, name), befund(text)
  Kurslab.typ('ampel', {
    knopf: 'Prüfen',                                    // weglassen, wenn die Übung selbst merkt, dass sie fertig ist: dann fertig(antwort) rufen
    max: 1,                                             // Zahl oder function (s) { return … }
    // neutral: true,                                   // Meinungen: kein Richtig und Falsch, dem LMS nicht als Einzelantwort gemeldet
    bereit: function (s, k, fertig) { … },              // einmal: Bedienelemente aus dem HTML bauen; Fehler im Aufbau mit h.befund melden
    lesen: function (s) { return antwort; },            // null: noch nichts getan
    setzen: function (s, antwort) { … },                // gespeicherten Stand zeigen
    werten: function (s, antwort) { return { punkte: 1, von: 1, text: 'Rückmeldung' }; }, // auch nach einem Neustart: nur aus antwort rechnen
    alsText: function (s, antwort) { return 'lesbar'; },// für Download und LMS
    loesen: function (s) { … },                         // Probe: volle Punktzahl eingeben, über die Bedienelemente (click, value + Event); darf ein Promise sein
    falsch: function (s) { … },                         // Probe: eine typische falsche Antwort eingeben
    // leer: function (s) { return 'Was zuerst zu tun ist'; }
  });
})();
```

- `s` ist die Aufgabe (`<section>`), `k` ihr Schlüssel. Zustand gehört ins DOM oder in ein `WeakMap` pro `s`, nie in eine gemeinsame Variable: Das Format steht oft zweimal auf einer Seite. Ids mit `k` bilden.
- **Antwort:** klein, höchstens 600 Zeichen als JSON. Nummern statt Texte. Alles, was `werten` und `setzen` brauchen, steht darin.
- **Zwischenstand** bei mehreren Schritten: `fertig(antwort)` nach jedem Schritt, und `werten` gibt `{ offen: true, text: '' }`, bis alles getan ist. So geht nichts verloren, und es gibt noch keine Punkte.
- `werten` läuft auch beim Wiederherstellen und mehrmals. Es darf nichts doppelt einfügen.
- `class="frage"` und `class="loesung"` gehören der Laufzeit: Die Lösung erscheint nach dem Prüfen von selbst.
- Beim Öffnen nie selbst scrollen oder den Fokus setzen, erst nach einer Eingabe.
- `mischen(liste, k)` mischt je Person fest. Nie `Math.random`.
- Verboten: Netz, `eval`, `new Function`, `innerHTML`, `localStorage`, direkte Aufrufe ans LMS. Die Prüfung lehnt sie ab.
- Passt ein alter Stand nicht mehr zum Aufbau, darf `setzen` werfen; dann beginnt die Aufgabe von vorn.

## Gestaltung

- Farben nur aus den Variablen des Layouts: `--akzent`, `--akzent-text`, `--akzent-hell`, `--text`, `--leise`, `--grund`, `--flaeche`, `--rand`, `--gut`, `--gut-hell`, `--schlecht`, `--schlecht-hell`; Ecken `--ecken`, `--ecken-klein`; Schrift erben.
  `--akzent` als Fläche nur mit `--akzent-text` darauf. Text auf den hellen Farben ist `--text`.
- Kommt ohne seitliches Schieben mit 340 Pixeln aus. Bedienelemente mindestens 44 Pixel hoch.
- Richtig und falsch nie nur mit Farbe: auch Zeichen oder Wort.
- Bewegung nur unter `@media (prefers-reduced-motion: no-preference)`.

## Barrierefreiheit

- Alles geht mit Tastatur allein, mit echten `<button>`, `<input>`, `<select>`. Ziehen ist höchstens ein zweiter Weg.
- Jedes Bedienelement hat einen Namen. Was sich ändert, steht in einem Element mit `role="status"` oder `aria-live="polite"`.
- Eine Grafik (SVG) hat `role="img"` und `aria-label` oder ist `aria-hidden` und steht daneben als Text oder Tabelle.
- Kein Zeitdruck.

## Didaktik

- Das Format zwingt zum Denken, bevor es zeigt: zuerst festlegen, dann vergleichen.
- Die Rückmeldung nennt den Denkfehler oder den Grund, nicht nur richtig oder falsch. Texte an die Lernenden in Sie-Form, Schweizer Schreibweise.
- Zahlen im Beispiel sind erfunden und so angeschrieben, oder sie sind belegt.

## Prüfen

`kurslab_format_pruefen` (oder `node bin/lms-kurslab.mjs format-pruefen <name> --ziel <ordner>` mit Bildern): löst das Beispiel falsch und richtig, startet neu, stellt es zweimal auf eine Seite,
prüft Bedienelemente, jedes Layout und das fertige Paket. Danach selbst auf den Bildern ansehen und einmal nur mit der Tastatur durchspielen: Ob eine Übung gut ist, sieht keine Prüfung.
