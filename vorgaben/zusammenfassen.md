---
zweck: zusammenfassen
typen: [H5P.Summary]
bloom: [1, 2]
gruppen: 6 bis 8            # je Gruppe eine Kernaussage
aussagen_pro_gruppe: 3      # 1 richtig, 2 plausible falsche
tipp_pro_gruppe: ja
rueckmeldung:
  pro_antwort: nein         # H5P.Summary kennt keine Rückmeldung pro Aussage
---

# Zusammenfassen — Kernaussagen erkennen

Lernende bauen eine Zusammenfassung Satz für Satz: In jeder Gruppe wählen sie
die richtige Aussage. Die richtigen Aussagen hintereinander gelesen ergeben die Zusammenfassung.

## Vorgehen

1. Die Hauptpunkte des Textes bestimmen.
2. **6 bis 8 richtige Sätze**, die den Inhalt zusammenfassen, in der Reihenfolge des Textes.
3. Zu jedem richtigen Satz **zwei plausible falsche** Alternativen.
4. Eine Gruppe prüft einen Punkt.

## Feld in der Quelle

In jeder Gruppe steht der richtige Satz **zuerst**, H5P mischt selbst.

```json
{
  "library": "H5P.Summary",
  "params": {
    "intro": "<p>Wählen Sie jeweils die richtige Aussage.</p>",
    "summaries": [
      { "summary": ["…richtig…", "…falsch…", "…falsch…"], "tip": "…Hinweis…" }
    ]
  }
}
```

## Hinweise

- Einen Tipp pro Gruppe setzen (`tip`): Er hilft beim zweiten Versuch.
- Kein «nur» in den falschen Aussagen (`allgemein.md`).
- Bei mehr als 8 Kernaussagen: auf zwei Summary-Aufgaben verteilen.
