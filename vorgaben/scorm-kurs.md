---
zweck: scorm-kurs
typen: [HTML]
bestehen_prozent: 60
freitext_punkte: 1          # die Lehrperson ändert es im Chat, siehe «Punkte»
---

# SCORM-Kurs — freies HTML, eine Seite pro Lektion

Sie schreiben das HTML selbst. Das Werkzeug legt die Laufzeit `kurslab.js` und den Grundstil `kurslab.css` bei, setzt Punkte, Knöpfe,
Seitenwechsel, Download der Antworten und das Manifest, und spielt das Paket vor dem Speichern durch.

**Nicht H5P nachbauen.** Zuerst fragen: Was sollen die Lernenden tun, und welche Form passt dazu? Die Attribute unten decken die üblichen
Übungen ab. Wo ein Rechner, eine Simulation, ein Entscheidungsweg oder eine bewegliche Grafik mehr zeigt, bauen Sie das als eigene Übung.

## Ordner

```
kurse/<thema>/
  kurs.yaml            titel, bestehen, freitext_punkte, lektionen: [{ datei, titel }]
  01-einstieg.html     eine Datei pro Lektion, Name aus kleinen Buchstaben, Ziffern, Bindestrich
  medien/              Bilder, Audio, Dateien
  eigenes.css, eigenes.js   nach Bedarf, mit <link> und <script src> am Ende des <body>
```

- Lektionen erscheinen im LMS als Menü. Jede hat ihren eigenen Lernstand (rund 4000 Zeichen). Richtwert: 10 bis 30 Minuten pro Lektion.
- Jede Lektion ist eine vollständige Seite: `<html lang="de">`, `<meta name="viewport" …>`, `<title>`, `<link rel="stylesheet" href="kurslab.css">`,
  ein `<main>` mit einem `<h1>`. `kurslab.js` nicht selbst einbinden.
- Von aussen kommt nichts: keine fremden Skripte, Schriften und Stile. Ausnahmen: YouTube über `data-film`, Hörbeiträge und Filme von SRF als `<audio>` oder `<iframe>`.
- **Nie auf eine andere Lektion verlinken** und nie in derselben Ansicht weg: Das beendet die Lektion. Andere Webseiten mit `target="_blank"`, Dateien mit `download`.
- Mehrere Seiten in einer Lektion: `<section data-seite="Titel">…</section>` hintereinander. Menü und «Weiter» kommen von selbst.

## Aufgaben

Jede Aufgabe hat einen kurzen Schlüssel, der in der Lektion einmalig ist, und eine Frage mit `class="frage"`. Knopf, Rückmeldung und Mischen kommen von selbst.
`class="loesung"` (Erklärung, Musterlösung) erscheint nach dem Prüfen. `data-gut` und `data-schlecht` ersetzen «Richtig.» und «Das stimmt noch nicht.».

```html
<section data-aufgabe="a1" data-typ="auswahl">
  <p class="frage">Was steht auf Ihrem Konto?</p>
  <label><input type="radio" data-richtig data-rm="Richtig. Die Abzüge sind schon weg."> Der Nettolohn</label>
  <label><input type="radio" data-rm="Falsch. Vom Bruttolohn gehen noch Abzüge weg."> Der Bruttolohn</label>
</section>

<section data-aufgabe="a2" data-typ="luecken">
  <p class="frage">Ergänzen Sie.</p>
  <p>Bruttolohn minus <input type="text" data-loesung="Abzüge|Sozialabzüge"> ergibt den Nettolohn.</p>
</section>
```

| `data-typ` | Aufbau | Punkte |
|---|---|---|
| `auswahl` | `<label><input type="radio">`, eine mit `data-richtig`; Rückmeldung je Antwort in `data-rm` | 1 |
| `mehrfach` | `<label><input type="checkbox">`, richtige mit `data-richtig`; `data-wertung="kprim"` (vier Aussagen, eine falsch gibt die Hälfte) oder `"einzeln"` (1 pro Aussage) | 1, alles muss stimmen |
| `luecken` | `<input type="text" data-loesung="a\|b">` im Text; `\|` trennt Varianten, Gross und Klein egal | 1 pro Lücke |
| `zuordnung` | Zeilen `<label>AHV <select data-loesung="Alter"></select></label>`, Auswahl in `data-optionen="Alter\|Unfall"` auf der Aufgabe | 1 pro Zeile |
| `reihenfolge` | `<ol>` mit den `<li>` in der richtigen Reihenfolge | 1 |
| `markieren` | `<p data-text>` mit `<b data-richtig>` um jedes gesuchte Wort | 1 pro Wort, falsche geben Abzug |
| `paare` | `<ul>`, in jedem `<li>` genau zwei `<span>` oder `<img alt>`; wird ein Memory | 1 fürs Lösen |
| `freitext` | `<textarea>`, `data-mindestens="80"` (Zeichen), Musterlösung in `class="loesung"` | 1 fürs Speichern |

- `data-fest`: Antworten nicht mischen (Zahlenreihen, «alle genannten»).
- `data-schritte` um mehrere Aufgaben: eine nach der andern. `data-ziehen="4"`: so viele zufällig aus dem Vorrat, je Person fest; alle Aufgaben im Vorrat geben gleich viele Punkte.
- `data-sperren` um Aufgaben: nur ein Versuch, für einen Schlusstest.
- Mehr als sechs Fragen am Stück immer mit `data-schritte`.

## Weitere Elemente, ohne Punkte

| Zweck | Aufbau |
|---|---|
| Lernkarten | `<div data-karten>`, jede Karte ein `<div>` mit zwei Elementen, Vorderseite und Rückseite |
| Bild mit Punkten | `<div data-bildpunkte><img alt="…"><div data-x="30" data-y="60" data-titel="…">Text</div>…</div>`, Stelle in Prozent |
| Entscheidungsweg | `<div data-szenen>` mit `<section data-szene="start">` und Knöpfen `<button data-zu="folge">`; die erste Szene ist der Anfang |
| Zeitstrahl | `<ol class="zeitstrahl">` |
| Aufklappen | `<details><summary>…</summary>…</details>` |
| Aufnahme | `<div data-aufnahme>`; die Datei wird heruntergeladen. In Erprobung: Ob das LMS das Mikrofon freigibt, ist offen |
| Hinweis | `<div class="kasten">`; hervorgehoben, zum Beispiel für Lernziele: `<div class="kasten wichtig">` mit einem `<h2>` |
| YouTube mit Fragen | `<div data-film="11-Zeichen-ID" data-titel="…">` und darin Aufgaben mit `data-bei="75"` (Sekunden). Der Film hält dort an. Es gilt die Vorgabe «interaktiver-film», Zeiten nur aus dem Transkript |

## Eigene Übungen

Im eigenen Skript am Ende des `<body>`, sofort beim Laden:

```js
const alt = Kurslab.aufgabe('budget', { frage: 'Budget im Gleichgewicht', max: 3 }); // alles anmelden, bevor geantwortet wird
if (alt) wiederherstellen(alt.antwort);                                             // null oder { antwort, punkte }
Kurslab.antwort('budget', { antwort: { miete: 900 }, punkte: 2 });                  // nach jedem Prüfen
```

- `antwort` ist kurz: Text, Zahl, Liste oder flaches Objekt. Sie steht so in der Datei der Lernenden. Passt ein alter Wert nicht, still übergehen.
- Mit Tastatur und auf dem Handy bedienbar, echte `<button>` und `<label>`, Ergebnis in einem Element mit `role="status"`. Ziehen mit der Maus nie als einziger Weg.
- Das Werkzeug kann eigene Übungen nicht lösen. Selbst in der Vorschau durchspielen und es der Lehrperson sagen.

## Punkte

- Jeder Punkt zählt im ganzen Kurs gleich viel; das LMS erhält Prozente (höchstens 100). Eine Lektion anders gewichten: `gewicht` bei **allen** Lektionen in `kurs.yaml`.
- **Freitext gibt 1 Punkt fürs Speichern,** nicht für den Inhalt. Wünscht die Lehrperson etwas anderes: `freitext_punkte: 0` (oder 2, 3 …) in `kurs.yaml` gilt für den
  ganzen Kurs, `data-max="2"` nur für diese Aufgabe. `data-max` geht bei jeder Aufgabe.
- Eine Lektion ohne Aufgaben gilt als erledigt, sobald alle Seiten offen waren.
- **Nichts Benotetes:** Die Punkte entstehen im Browser und die Lösungen stehen im Quelltext. Prüfungen gehören in einen OLAT-Test.
- Was Lernende schreiben, sieht die Lehrperson im LMS nicht. Dafür gibt es unten in jeder Lektion «Meine Antworten herunterladen» (Seite zum Drucken oder Abgeben).

## Gestaltung

- `kurslab.css` ist ein schlichter Grundstil. Farben über `:root { --akzent: … }` in einem eigenen `<style>`. Eine Lektion darf ganz anders aussehen; dann `kurslab.css` weglassen und auch
  die Zustände `.richtig`, `.falsch`, `[hidden]`, `.kk-…` gestalten.
- Ein Gedanke pro Abschnitt, Text höchstens 75 Zeichen breit, Kontrast mindestens 4,5 zu 1, nichts Wichtiges nur über Farbe.
- Alles passt auf 390 Pixel Breite ohne seitliches Schieben; grosse Tabellen in `<div style="overflow-x:auto">`.
- Bilder mit `alt`, Herkunft und Lizenz in `<figcaption>`. Sprache, Schreibweise und Regeln für Antworten: Vorgabe «allgemein».
