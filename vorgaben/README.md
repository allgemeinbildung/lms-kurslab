# vorgaben

Didaktische Regeln für H5P-Aktivitäten, eine Datei pro Unterrichtszweck. Wer eine Quelle
schreibt (Mensch, Skill, Agent), liest **`allgemein.md` und die Datei des Zwecks**. Bei
Widerspruch gilt die Zweckdatei, ausser bei den Punkten unter «Immer» in `allgemein.md`.

| Datei | Zweck | H5P-Typen |
|---|---|---|
| `allgemein.md` | gilt für alle: Zielgruppe, Sprache, Bloom, Bestehen, SCORM | — |
| `verstaendnis-pruefen.md` | Wissen und Verständnis abfragen, mit Rückmeldung pro Antwort | `H5P.MultiChoice`, `H5P.QuestionSet`, `H5P.TrueFalse` |
| `begriffe-sichern.md` | Fachbegriffe lernen: Glossar und Lückentext | `H5P.DragText` |
| `zusammenfassen.md` | Kernaussagen erkennen, Zusammenfassung Satz für Satz bauen | `H5P.Summary` |
| `interaktiver-film.md` | YouTube-Film mit Stopps, Kapitelmarken und Zusammenfassung | `H5P.InteractiveVideo` |
| `scorm-kurs.md` | SCORM-Kurs aus freiem HTML: Aufbau, Aufgaben per Attribut, eigene Übungen, Punkte | keine, ohne H5P |
| `interview.md` | vor jedem Kurs und jeder Einheit: Gespräch, Steckbrief, in Runden bauen | alle |
| `format-bauen.md`, `layout-bauen.md` | eigene Übungsformen und Gestaltungen für SCORM-Kurse | keine, ohne H5P |
| `beitragen.md` | etwas fürs gemeinsame Repo vorschlagen, ohne Vorkenntnisse | alle |
| `lektion-rahmen.md` | Einstieg, Inhaltsfragen, Recherche rund um einen Beitrag | `H5P.AdvancedText`, `H5P.Essay`, `H5P.MultiChoice` |

Der Kopf jeder Datei (YAML) hält die zählbaren Werte (Anzahl, Bloom-Stufen, Rückmeldung), damit
eine spätere Prüfung (CLI) sie lesen kann. Der Text darunter erklärt sie.

Änderungen an den Vorgaben gelten für alle. Bitte wie ein Rezept vorschlagen (`BEITRAGEN.md`).
