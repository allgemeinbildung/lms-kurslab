---
zweck: lektion-rahmen
typen: [H5P.AdvancedText, H5P.Essay, H5P.MultiChoice]
ausgangsmaterial: Skript eines Radio- oder TV-Beitrags, ein Text oder ein Thema
teile:
  aktivierung:
    fragen: 3
    nachfrage_lehrperson: 1 pro Frage
    einleitung_saetze: 3
    bewertet: nein
  inhalt:
    fragen: 7
    bloom: [1, 2]
    reflexion_offen: 2
    loesungen: ja
    bewertet: ja
  recherche:
    auftraege: 3
    bloom: [4, 5]
    suchtipps: 3 Suchanfragen mit Suchoperatoren pro Auftrag
    sozialform: zu zweit
    bewertet: nein
---

# Lektionsrahmen — Einstieg, Inhalt, Recherche

Rahmen um einen Beitrag, den die Klasse liest, hört oder bespricht. Drei Teile.

## A. Aktivierung (vor dem Beitrag)

Ziel: Lernende bringen eigene Meinung und Erfahrung ein, bevor sie den Beitrag kennen.

- **Drei einleitende Sätze** mit fetten Schlüsselwörtern, die das Thema grob umreissen, ohne
  Einzelheiten aus dem Beitrag vorwegzunehmen. Beginnt mit «In dieser Einheit …» oder «Das Thema …».
- **Drei Fragen**, die an Alltag und Meinung der Lernenden anknüpfen, direkt oder indirekt zum
  Thema. Sie sollen emotional und gedanklich packen.
- Zu jeder Frage **eine Nachfrage für die Lehrperson**, um das Gespräch weiterzuführen.
- In H5P: `H5P.AdvancedText` (nicht bewertet). Nachfragen gehören in Lehrpersonen-Material, nicht
  in die Ansicht der Lernenden.

## B. Inhaltsfragen (zum Beitrag)

Ziel: Lernende zeigen, dass sie den Inhalt verstanden haben.

- **Sieben Fragen**, die zusammen den ganzen Beitrag abdecken, Hauptpunkte, Fakten, Argumente.
- Stufe 1 (Fakten wiedergeben, Kernpunkte zusammenfassen) und Stufe 2 (Hauptgedanke, Ursache und
  Wirkung, in eigenen Worten erklären).
- **Lösungen** zu allen sieben Fragen.
- Dazu **zwei offene Reflexionsfragen**, die persönlich berühren («Wie fühlt es sich an …»,
  «Woran erinnert Sie …», «Denken Sie an die Zeit, als …»). Ziel ist ein Aha-Moment. Nicht bewertet.
- In H5P, Vorschlag: Inhaltsfragen als `H5P.MultiChoice` nach `verstaendnis-pruefen.md` oder als
  `H5P.Essay` mit Schlüsselwörtern aus der Lösung; Reflexion als `H5P.AdvancedText`.

## C. Recherche und Reflexion (nach dem Beitrag, zu zweit)

Ziel: Lernende gehen über den Beitrag hinaus und ziehen eigene Schlüsse.

- Zwei einleitende Sätze mit fetten Schlüsselwörtern zum Ziel der Aufträge.
- **Drei Aufträge** auf Stufe 4 (Analysieren: recherchieren, Zusammenhänge zerlegen) und 5
  (Beurteilen: aufgrund von Belegen urteilen). Mit externen Quellen.
- Pro Auftrag: was zu suchen ist, ein bis zwei verwandte Themen zum Nachdenken, und wie die Funde
  festgehalten werden (z. B. Grafik, Vergleich, kurze Stellungnahme).
- **Suchtipps** pro Auftrag: drei konkrete Suchanfragen mit Suchoperatoren.
- In H5P: `H5P.AdvancedText`, nicht bewertet. Abgabe läuft ausserhalb (Teams, OLAT-Aufgabe).

### Suchoperatoren

| Operator | Wirkung | Beispiel |
|---|---|---|
| `" "` | genaue Wortfolge | `"Verrechnungssteuer Rückerstattung"` |
| `OR` | das eine oder das andere | `Lehrlingslohn OR Lernendenlohn` |
| `AND` | beides | `Zinsen AND Steuererklärung` |
| `-` | ohne dieses Wort | `Steuer -Deutschland` |
| `*` | Platzhalter für ein Wort | `"Steuer auf * Zinsen"` |
| `( )` | Gruppe | `(Zinsen OR Dividenden) Verrechnungssteuer` |
| `define:` | Begriffserklärung | `define:Verrechnungssteuer` |
| `site:` | nur eine Website | `site:estv.admin.ch` |

## Bewertung im SCORM

Nur Teil B bringt Punkte. A und C sind Texte ohne Punkte; sie ändern die Bestehensgrenze nicht.
Wer den Lektionsrahmen als SCORM in OLAT gibt, rechnet die 60 % nur auf Teil B (und die übrigen
bewerteten Kapitel).
