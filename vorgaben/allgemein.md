---
zweck: allgemein
zielgruppe: Lernende der Berufsfachschule, Schweiz, 15 bis 20 Jahre
sprache: wie die Ausgangsquelle; Deutsch in Sie-Form
schreibweise: ch            # ss statt Eszett, echte Umlaute, «» als Anführungszeichen, Fr. / Franken
bloom: [1, 2, 3, 4]         # Stufen siehe unten; Recherche in lektion-rahmen.md auch 5
bestehen_prozent: 60
scorm:
  deckblatt: nein
  reporting: ja
  zwischenstand: ja         # Punkte nach jeder Antwort
pool_size: nur ohne SCORM
zeitmarken: nur geprüft
metadaten:
  lizenz: CC BY-SA
  lizenz_version: "4.0"
---

# Allgemein — gilt für jede Aktivität

## Zielgruppe und Ton

- Lernende der Berufsfachschule in der Schweiz, 15 bis 20 Jahre, Allgemeinbildender Unterricht.
- Beispiele und Fallbeispiele stammen aus ihrem Alltag: Lehrbetrieb, Lohn, Wohnen, Handy,
  Freizeit, erste Steuererklärung. Keine Beispiele aus Studium oder Kaderleben.
- Klar und knapp. Ein Gedanke pro Satz.

## Sprache und Schreibweise

- Sprache der Ausgangsquelle. Deutsch immer in der **Sie-Form**: So spricht das Material die Lernenden an. Die Lehrperson wird im Gespräch mit «du» angesprochen.
- Schweizer Schreibweise: **ss** statt Eszett, echte Umlaute (ä ö ü, nie ae oe ue), Anführungszeichen
  «so», Beträge als «Fr. 200.–» oder «200 Franken», Daten als 12.12.2026.
- Quelle `language` auf `de` setzen.

## Bloom-Stufen

Die Fragen einer Aktivität verteilen sich über mehrere Stufen, nicht alle auf Stufe 1.

1. **Wissen:** wiedergeben, was gelernt oder geübt wurde.
2. **Verstehen:** das Gelernte in einem anderen Zusammenhang als dem, in dem es gelernt wurde.
3. **Anwenden:** Gelerntes in einer neuen Situation anwenden, die so noch nicht vorkam.
4. **Analysieren:** Modelle, Abläufe oder Fälle in Teile zerlegen, Aufbau und Zusammenhänge
   erkennen.
5. **Beurteilen:** aufgrund gefundener Belege urteilen (nur Recherche, `lektion-rahmen.md`).

Die Stufe steht nicht in der Aktivität, die Lernende sehen.

## Antworten

- **Kein «nur»** in Antwortmöglichkeiten. Statt «Nur Privatpersonen zahlen …» die falsche Aussage
  mit zusätzlichem falschem Inhalt formulieren: «Privatpersonen und Vereine zahlen …».
  (Grund: «nur» verrät die falsche Antwort.)
- Falsche Antworten sind plausibel: ein typischer Denkfehler, eine verwechselte Zahl, ein
  verwandter Begriff. Keine offensichtlichen Scherzantworten.
- Fachlich nichts erfinden. Was nicht in der Ausgangsquelle steht und nicht sicher ist, wird
  der Lehrperson gemeldet und nicht still übernommen.

## Immer (gilt auch gegen eine Zweckdatei)

Die Punkte zu Deckblatt, Zwischenstand und Zufallsauswahl betreffen H5P. Für Kurse aus freiem HTML gilt dort `scorm-kurs.md`.

- **Bestehen 60 %.**
- **SCORM ohne Deckblatt.** Interactive Book 1.15 bleibt mit Deckblatt nach einem Neustart in OLAT
  leer. Deckblatt nur für `.h5p` und Standalone ohne Lernstand.
- **SCORM meldet Punkte nach jeder Antwort** (Zwischenstand); das Werkzeug stellt es selbst ein.
- **Keine Zufallsauswahl** im Fragenset bei SCORM: alle Fragen zeigen. In der `.h5p` (Lumi, Moodle) ist sie erlaubt,
  damit nicht alle dieselben Fragen haben.
- **Zeitmarken** im Video nur, wenn sie an den Untertiteln geprüft sind. Ungeprüft: weglassen,
  auch in Rückmeldungen («ab 1:13 …»).
- Ein Paket zählt erst, wenn der Bau «In Ordnung» meldet.

## Metadaten

Den Namen der Lehrperson setzt das Werkzeug aus ihrem Profil (`profil.yaml`), die Lizenz ist CC BY-SA 4.0. In einer Einheit (YAML) steht
beides nicht. Nur eine einzelne H5P-Quelle (JSON) braucht die Felder selbst:

```json
"title": "…", "language": "de", "license": "CC BY-SA", "licenseVersion": "4.0",
"authors": [{ "name": "Vorname Name", "role": "Author" }]
```

Fremdmaterial (Video, Bild) behält seine eigene Lizenz und Quelle.
