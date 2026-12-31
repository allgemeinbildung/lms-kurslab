---
zweck: beitragen
typen: [HTML, H5P]
---

# Etwas mit anderen teilen, ohne Vorkenntnisse

Eine Lehrperson hat ein Format, Layout oder Rezept, das andere brauchen können. Der Chat macht die Arbeit, die Lehrperson entscheidet und klickt am Schluss selbst.
Ein «Pull Request» ist ein Vorschlag: Er ändert nichts, bis ihn jemand geprüft und angenommen hat. Zurzeit nimmt nur Pietro Rossi an.

## Vorher

- Hat es mindestens eine Klasse gebraucht? Sonst zuerst ausprobieren.
- **Was öffentlich wird:** Dateien, Text und der Name des GitHub-Kontos, unter der MIT-Lizenz. Das sagen und das Ja abwarten.
- Nicht hinein gehören: Namen, Noten und Texte von Lernenden, Logo und Name einer Schule, Material von Verlagen und Zeitungen, fremder Code. Alle Dateien daraufhin durchlesen.
- Gibt es schon etwas Ähnliches? `kurslab_formate`, `kurslab_layouts`, `kurslab_kurs_rezepte`. Dann lieber jenes verbessern.

## Schritte im Browser, ohne Git

`kurslab_vorschlag` bereitet Ordner, Titel und Beschreibung vor. Danach der Lehrperson **einen Schritt auf einmal** geben und warten:

1. Bei <https://github.com> anmelden. Noch kein Konto: selbst eines anlegen, kostenlos; das macht nie der Chat.
2. Die genannte Seite zum Hochladen öffnen. GitHub sagt beim ersten Mal, dass es eine eigene Kopie («Fork») anlegt: bestätigen.
3. Den vorbereiteten Inhalt aus dem Ordner «zum-hochladen» in das Feld ziehen: bei Formaten und Layouts den **ganzen Ordner** mit dem Namen, bei Rezepten die Datei.
4. Titel und Beschreibung einfügen, dann «Propose changes».
5. Auf der nächsten Seite «Create pull request», nochmals «Create pull request». Fertig. Den Link im Chat einfügen.

Sieht die Seite anders aus als hier beschrieben: nach einem Bildschirmfoto fragen, nicht raten.

## Mit Git

Ist `gh` installiert und angemeldet (`gh auth status`) und will die Lehrperson nicht selbst klicken, darf der Chat es tun: Repo in einen neuen Ordner klonen, Zweig `beitrag-<name>`, nur diese Dateien, `npm ci`, `npm test`, dann
**Titel, Beschreibung und Dateiliste zeigen und auf ein ausdrückliches Ja warten**, erst danach `git push` und `gh pr create`. Nie auf `main`, nie selbst annehmen.

## Danach

Rückfragen kommen als Kommentar auf der Seite des Vorschlags. Die Lehrperson kopiert sie in den Chat, der Chat verbessert, nochmals hochladen auf demselben Zweig.
Nach dem Annehmen kommt es mit der nächsten Fassung zu allen. Bis dahin und auch bei einer Absage bleibt es in der eigenen Sammlung und geht weiter wie bisher.
Ist es angenommen, gilt das gemeinsame. Die eigene Fassung mit demselben Namen kann die Lehrperson dann löschen.

## Für die Person, die annimmt

Code lesen (`format.js` läuft in der Lektion mit Zugriff auf die Punkte), `node bin/lms-kurslab.mjs format-pruefen <name> --ziel <ordner>` und die Bilder ansehen, `npm test`, Lizenz und Inhalt. Dann annehmen und die Fassung erhöhen (`werkzeuge/fassung.mjs`).
