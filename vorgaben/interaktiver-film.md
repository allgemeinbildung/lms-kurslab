---
zweck: interaktiver-film
typen: [H5P.InteractiveVideo, H5P.MultiChoice, H5P.TrueFalse, H5P.DragText, H5P.MarkTheWords, H5P.DragQuestion, H5P.GoToQuestion, H5P.Summary]
bloom: [1, 2, 3]
stopp_sekunden: 60 bis 90    # ein Stopp pro Abschnitt
zusammenfassung: 1 Satz pro Minute Film   # je 3 Sätze zur Wahl, 1 stimmt
einblendungen: höchstens 1 pro Minute
filmlaenge: 2 bis 8 Minuten
---

# Interaktiver Film — ansehen, anhalten, antworten

Für YouTube-Filme. Filme von SRF laufen nur im Player des Senders: Dort «video» nehmen und ein «fragenset» darunter stellen.

## Vorgehen

1. Film nachschlagen: Länge, Kapitel, Transkript, Vorschlag für die Stopps.
2. **Nur mit Transkript** Fragen schreiben. Ohne Transkript die Lehrperson darum bitten.
3. **Stopps:** einer pro 60 bis 90 Sekunden. Der Stopp liegt am Ende eines Gedankens, nie mitten im Satz. Hat der Film Kapitel, liegt er am Ende eines Kapitels; kurze Kapitel zu
   einem Abschnitt bündeln.
   Die Frage betrifft nur, was seit dem letzten Stopp zu hören oder zu sehen war.
4. **Zusammenfassung:** ein Satz pro Minute Film, in der Reihenfolge des Films. Bei 2:43 sind es drei Gruppen zu je drei Sätzen, ein Satz pro Gruppe stimmt.
5. **Kapitelmarken:** die Kapitel von YouTube übernehmen, Titel auf zwei bis vier Wörter kürzen. Ohne Kapitel: drei bis sechs eigene bei Filmen ab 3 Minuten.

## Was wofür

| Element | Film | Gut für | Nicht für |
|---|---|---|---|
| Auswahlfrage | hält an | Kernaussage eines Abschnitts verstehen, Fall anwenden | Nebensachen, Jahreszahlen |
| Richtig/Falsch | hält an | verbreiteten Irrtum klären | mehrere Stopps nacheinander |
| `lueckentext` | hält an | zwei bis vier Begriffe oder Zahlen im Zusammenhang | lange Texte: der Platz im Bild ist klein |
| `markieren` | hält an | Signalwörter in einem kurzen Zitat finden | lange Texte |
| `zuordnen` | hält an | zwei Seiten vergleichen (tief/hoch, Pflicht/Recht), höchstens sechs kurze Wörter | mehr als drei Gruppen |
| `sprung` | hält an, ohne Punkte | selbst wählen: Stelle wiederholen oder weitergehen | Wissen prüfen |
| `zurueck` | springt | schwierige Stelle nach falscher Antwort nochmals ansehen | jede Frage |
| Einblendung `text` | läuft weiter | Begriff mit kurzer Erklärung, Zahl; Mundart auf Deutsch | was der Film gerade selbst gross zeigt |
| … mit `link` | läuft weiter | Quelle oder Vertiefung | Aufträge |
| … `tabelle` | läuft weiter | zwei bis vier Begriffe mit Betrag | mehr als drei Spalten |
| … `bild` | läuft weiter | Schema, das der Film nur beschreibt | Schmuck |
| … mit `anhalten: true` | hält an | Merksatz, den alle lesen sollen | jede Einblendung |
| Kapitelmarken | springt | wiederholen, Stelle finden | Filme unter 2 Minuten |
| Zusammenfassung | hält an | Kernaussagen am Schluss sichern | neue Inhalte |

## Einblendungen gestalten

- Sie stehen am linken Rand: höchstens ein Viertel der Breite und drei Viertel der Höhe. Das Bild bleibt frei. Das Werkzeug setzt den Platz selbst.
- Höchstens 160 Zeichen, besser 40 bis 80. Rund 17 Zeichen pro Zeile: kurze Wörter, keine Schachtelsätze.
- **Fett** (`**Franchise**`) steht genau einmal, für den Begriff. Danach eine neue Zeile (`<br>`) mit der Erklärung.
- *Kursiv* (`*pro Jahr*`) für das eine Wort, auf das es ankommt, für Beispiele und Fremdwörter. Nie ganze Sätze fett oder kursiv.
- Sieben bis zwölf Sekunden zeigen, genau dann, wenn der Film davon spricht. Nicht direkt vor einem Stopp, wenn sie die Antwort verrät.

Beispiel: `{ zeit: "1:52", bis: "1:59", text: "**Franchise**<br>300 bis 2500 Franken *pro Jahr*" }`

## Regeln

- Mindestens ein Stopp fragt nach Verstehen oder Anwenden, nicht nur nach Wiedergabe.
- Grössere Aufgaben (Schreiben, Zuordnen, Karteikarten) stehen unter dem Film.
- `vorspulen: false` nur, wenn alle den ganzen Film sehen müssen. Es ärgert, wer eine Stelle sucht.
- Rückmeldungen wie in `verstaendnis-pruefen`.
- Am Handy erscheinen die Aufgaben als Knopf im Bild. Den Lernenden sagen: Hält der Film an, auf den Knopf tippen; im Querformat geht es besser.
- Der Film läuft bei YouTube: Er braucht Internet, YouTube sammelt Daten und kann Werbung zeigen.
