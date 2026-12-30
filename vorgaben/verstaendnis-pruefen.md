---
zweck: verstaendnis-pruefen
typen: [H5P.MultiChoice, H5P.QuestionSet, H5P.TrueFalse]
bloom: [1, 2, 3, 4]
einzelauswahl:
  anzahl: 10                # wenn nichts anderes verlangt
  optionen: 3               # 1 richtig, 2 sehr plausible falsche
  h5p: H5P.MultiChoice mit behaviour.type single
mehrfachauswahl:
  anzahl: 5                 # wenn nichts anderes verlangt
  optionen: mindestens 3
  h5p: H5P.MultiChoice mit behaviour.type multi
rueckmeldung:
  pro_antwort: ja           # jede Antwort, richtige und falsche
  richtig: «Richtig.» und 1 Satz, weiterführend
  falsch: 1 Satz, nennt die richtige Antwort und warum sie stimmt
  richtig_saetze_max: 2     # für die Prüfung
  falsch_saetze_max: 1
---

# Verständnis prüfen — Einzel- und Mehrfachauswahl

Lernende zeigen, dass sie Inhalte wissen, verstehen, anwenden und zerlegen können.

## Aufgabe

Aus dem Ausgangstext die Hauptinformationen herausziehen und daraus Fragen bauen, die mehrere
Bloom-Stufen prüfen (`allgemein.md`). Nicht nur Stufe 1: mindestens ein Drittel der Fragen auf
Stufe 3 oder 4, zum Beispiel als kurzer Fall aus dem Alltag der Lernenden.

## Einzelauswahl (eine richtige Antwort)

- Ohne andere Angabe **10 Fragen**.
- Drei Antworten: **eine richtige, zwei sehr plausible falsche**.
- In H5P als `H5P.MultiChoice` mit `behaviour.type: "single"`, nicht als `H5P.SingleChoiceSet`:
  nur MultiChoice hat Rückmeldung pro Antwort (`tipsAndFeedback.chosenFeedback`).
- Mehrere Fragen zusammen in ein `H5P.QuestionSet` (ohne `poolSize`).

## Mehrfachauswahl (eine oder mehrere richtige Antworten)

- Ohne andere Angabe **5 Fragen**.
- Mindestens drei Antworten, darunter **zwei sehr plausible falsche**; richtig dürfen mehrere sein.
- `behaviour.type: "multi"`. Die Frage sagt, dass mehrere Antworten stimmen können.
- Mehrfachauswahl heisst wirklich: mehr als eine kann stimmen. Sonst Einzelauswahl nehmen.

## Wahr/Falsch

`H5P.TrueFalse`, erlaubt für Stufe 1–2; Rückmeldung wie bei der Einzelauswahl.

## Rückmeldung

Jede Antwort bekommt eine Rückmeldung, die falschen besonders: Sie sagt, warum.

**Kurz**, für Einzel- und Mehrfachauswahl gleich:

- **richtige Antwort:** «Richtig.» und ein Satz mit einer weiterführenden Information, am besten aus dem Alltag. Beim Baustein
  «fragenset» steht dieser Satz in «warum»; «Richtig.» kommt von selbst.
- **falsche Antwort:** ein Satz, nennt die richtige Antwort und warum sie stimmt. Beim Baustein «fragenset» gilt «korrektur» für beide
  falschen Antworten.

Warum kurz: Rückmeldungen erscheinen unter jeder Antwort auf dem Handy. Wer mehr erklären will, setzt es als Text ins Kapitel.

## Beispiel (Form, nicht Inhalt)

```json
{
  "library": "H5P.MultiChoice",
  "params": {
    "question": "<p>…Frage…</p>",
    "answers": [
      { "text": "…", "correct": true,  "tipsAndFeedback": { "chosenFeedback": "Richtig. …Satz 1… …Alltagsbeispiel…" } },
      { "text": "…", "correct": false, "tipsAndFeedback": { "chosenFeedback": "…richtige Antwort und warum…" } },
      { "text": "…", "correct": false, "tipsAndFeedback": { "chosenFeedback": "…richtige Antwort und warum…" } }
    ],
    "behaviour": { "type": "single" }
  }
}
```
