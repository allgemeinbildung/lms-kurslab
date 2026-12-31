# So reichst du ein Rezept ein

Ein Rezept enthält Kapitel und Bausteine, aber keinen Inhalt. Geeignet ist ein Ablauf, den du mit mindestens einer Klasse gebraucht hast.
Einreichen ist freiwillig und braucht ein kostenloses GitHub-Konto. Das Rezept ist danach öffentlich, unter der MIT-Lizenz.

1. **Speichern:** Im Chat «Speichere diese Einheit als Rezept». Die Datei liegt danach im Ordner deiner Einheiten unter `rezepte/<name>.yaml`.
2. **Ansehen:** Die Datei mit einem Texteditor öffnen. Stehen Name und Zweck so da, dass eine Kollegin sie ohne dich versteht? Keine Namen von Klassen oder Personen.
3. **Hochladen:** Auf GitHub in diesem Repo den Ordner `rezepte` öffnen, «Add file» → «Upload files», Datei hineinziehen.
4. **Vorschlagen:** «Create a new branch … and start a pull request» wählen. Kurz schreiben: für welche Klasse, wie lange, was gut ging.
5. Jemand liest das Rezept, lässt `npm test` laufen und übernimmt es. Mit der nächsten Fassung haben es alle.

So sieht ein Rezept aus:

```yaml
name: Kurzeinheit zu einem Beitrag
zweck: Eine Lektion rund um einen Hör- oder Filmbeitrag, rund 30 bis 45 Minuten
kapitel:
  - titel: Einstieg
    bausteine:
      - art: einstieg
        anzahl: { fragen: 3 }      # wird geprüft
      - art: karteikarten
        wahlfrei: true             # darf fehlen
  - titel: Beitrag und Fragen
    bausteine:
      - art: fragenset
        vorgabe: { zu: hoeren }    # steht schon im Gerüst
```

**Heisst dein eigenes Rezept gleich wie ein gemeinsames,** gilt das gemeinsame. Deine Datei kannst du dann löschen oder umbenennen.

**Wer übernimmt:** `npm test` prüft, ob es jeden Baustein gibt. Danach die Fassung erhöhen (`node werkzeuge/fassung.mjs …`), sonst kommt das Rezept bei
niemandem an.
