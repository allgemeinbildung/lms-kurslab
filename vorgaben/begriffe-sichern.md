---
zweck: begriffe-sichern
typen: [H5P.DragText]
bloom: [1, 2]
glossar:
  begriffe: 10              # Schlüsselbegriffe und Fremdwörter aus dem Text
  tipp_pro_begriff: ja
lueckentext:
  woerter_min: 100          # Text länger als 100 Wörter
  luecken: 10
  tipp_pro_luecke: ja
rueckmeldung:
  pro_antwort: nein         # H5P.DragText: Tipp statt Rückmeldung
---

# Begriffe sichern — Glossar und Lückentext

Lernende verknüpfen Fachbegriffe mit ihrer Bedeutung (Glossar) und setzen
sie im Zusammenhang ein (Lückentext). Beides wird `H5P.DragText`: Wörter in Lücken ziehen.

## Form der Lücke

So liest es `H5P.DragText`: `*Wort:Tipp*`.

- Das Wort ist die richtige Lösung, der Tipp hilft, sie zu finden, ohne sie zu nennen.
- Der Tipp ist eine kurze Frage oder ein Hinweis («Wie heisst die Steuer, die die Bank abzieht?»).
- Ein Doppelpunkt im Wort selbst wird `&#58;` geschrieben (`*7&#58;45*`).

## Glossar

- **10 Schlüsselbegriffe und Fremdwörter** aus dem Text.
- Eine Zeile pro Begriff: Lücke mit Tipp, dann die Erklärung.

```text
*Verrechnungssteuer:Welche Steuer zieht die Bank direkt ab?*: Steuer von 35 % auf Zinsen über 200 Franken.
*Deklaration:Was tun Sie in der Steuererklärung mit dem Zinsertrag?*: Angabe der Einnahmen in der Steuererklärung.
```

(Beispielzeilen zeigen die Form; Inhalt kommt aus dem jeweiligen Text.)

## Lückentext

- Ein zusammenhängender Text, der den Inhalt zusammenfasst, **mehr als 100 Wörter**.
- **10 Lücken**, jede mit Tipp.
- Kurze Einheit (bis 20 Minuten) oder wenig Stoff: 5 bis 7 Lücken in 50 bis 80 Wörtern. Den Text nie mit Füllstoff strecken.
- Die Lücken treffen die Begriffe, die zählen, nicht Füllwörter.
- Wer es schwerer machen will: `distractors` mit falschen Wörtern in derselben Form `*Wort*`.

## Feld in der Quelle

```json
{
  "library": "H5P.DragText",
  "params": {
    "taskDescription": "Ziehen Sie die Begriffe an die richtige Stelle.",
    "textField": "…Text mit *Wort:Tipp* …"
  }
}
```
