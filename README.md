# LMS-Kurslab

Im Chat eine interaktive Lerneinheit bauen, sie gleich im Browser ansehen und als **SCORM 1.2 für OLAT** oder als **H5P** (Moodle, Lumi) speichern.
Läuft in Claude Code, Codex, Antigravity und OpenCode. Vor dem Speichern spielt das Werkzeug jede Einheit selbst durch und prüft Punkte und Neustart.

> **Keine Daten von Lernenden in den Chat:** keine Namen, Noten, Texte oder Fotos. Was Sie schreiben, geht an den Anbieter des Programms.

## Das brauchen Sie

- **Node 22 oder neuer:** <https://nodejs.org>, die Fassung mit «LTS». Danach das Chat-Programm neu starten.
- **Google Chrome oder Microsoft Edge**
- **Git:** <https://git-scm.com>. Ein GitHub-Konto braucht es nicht.
- rund 200 MB Platz; beim ersten Start Internet

## Installieren

Die Befehle gehören ins Terminal (Windows: PowerShell).

**Claude Code**
```
claude plugin marketplace add allgemeinbildung/lms-kurslab
claude plugin install lms-kurslab@lms-kurslab
```

**Codex**
```
codex plugin marketplace add allgemeinbildung/lms-kurslab
codex plugin add lms-kurslab@lms-kurslab
```

**Antigravity**
```
agy plugin install https://github.com/allgemeinbildung/lms-kurslab
```

**OpenCode** (PowerShell; der geklonte Ordner muss danach liegen bleiben)
```
git clone https://github.com/allgemeinbildung/lms-kurslab
npm ci --ignore-scripts --omit=dev --prefix lms-kurslab
opencode mcp add lms-kurslab --global -- node "$PWD\lms-kurslab\bin\start.mjs"
New-Item -ItemType Directory -Force "$HOME\.config\opencode\skills" | Out-Null
Copy-Item -Recurse -Force lms-kurslab\skills\lms-kurslab "$HOME\.config\opencode\skills"
```

Danach das Programm neu starten. Der erste Start lädt rund 100 MB und kann eine Minute dauern.

## Erste Einheit

Schreiben Sie in den Chat:

> Bauen Sie mit mir eine Kurzeinheit für OLAT zum Thema Franchise und Selbstbehalt, 30 Minuten, 2. Lehrjahr.

1. Beim ersten Mal fragt der Chat nach Ihrem Namen. Er steht als Autor*in in Ihren Einheiten.
2. Die **Werkstatt** öffnet sich im Browser. Klicken Sie sich durch. Jede Änderung erscheint von selbst. Was anders sein soll, sagen Sie im Chat oder gleich dort:
   - **Markieren:** Stelle wählen, Kommentar schreiben, einzeln oder gesammelt senden. Der Chat setzt ihn um und antwortet in der Leiste.
   - **Bearbeiten:** Texte, Fragen, Antworten und Rückmeldungen selbst ändern. Das braucht den Chat nicht und kostet kein Kontingent.
3. **SCORM speichern:** Knopf in der Werkstatt, oder im Chat darum bitten. Das dauert ein bis zwei Minuten.
4. **In OLAT:** Kursbaustein «SCORM 1.2», das Zip importieren, «Score übertragen», maximale Punktzahl **100**, Punkte zum Bestehen **60**.

Fachlich kontrollieren Sie: Das Werkzeug prüft Technik und Form, nicht ob der Inhalt stimmt.

## Ganzer Kurs aus freiem HTML (neu, in Erprobung)

> Bauen Sie mit mir einen SCORM-Kurs zum Thema Lohnabrechnung: Einstieg, zwei Lektionen, Schlusstest.

Der Chat fragt zuerst nach: Was sollen die Lernenden können, was verstehen sie oft falsch, was ist der Fall aus ihrem Alltag? Das hält er in einem Steckbrief fest, den Sie korrigieren. Dann baut er eine Seite, zeigt sie und fragt weiter.
Wollen Sie sofort etwas sehen, sagen Sie es.

Statt fester Bausteine schreibt der Chat die Seiten selbst. Damit gehen auch Rechner, Simulationen, Fallstudien mit Entscheiden und Schlusstests mit gezogenen Fragen.

- **Mehrere Lektionen in einem Paket.** Sie erscheinen in OLAT als Menü; die Punkte zählt OLAT zusammen. Darum bleiben «Modul-Menü» und «Navigationsknöpfe» eingeschaltet.
- **Abläufe:** Lernpfad, Fallstudie, Ausprobieren, Beitrag verstehen, Selbsttest, dazu Ihre eigenen in `kursrezepte/`.
- **Formate:** fertige Übungsformen wie Budget verteilen, Dokument prüfen oder Chat-Geschichte. Fehlt eine, baut der Chat sie mit Ihnen, und sie steht danach in jedem Kurs bereit.
- **Layouts:** drei neutrale Gestaltungen, umschaltbar in der Werkstatt. Eigene für Schule, Abteilung oder sich selbst mit Farben, Schrift und Logo.
- **Freie Texte geben 1 Punkt** fürs Speichern. Sagen Sie im Chat, wenn es anders sein soll.
- **Antworten lesen:** Die Lernenden laden sie unten in jeder Lektion als Seite herunter und geben sie ab.
- **Werkstatt:** Markieren, Bearbeiten und «Als SCORM 1.2 speichern» gehen wie bei Einheiten. Antworten hinzufügen oder ganze Teile umbauen: als Kommentar.
- **Nicht möglich:** als .h5p speichern, benotete Prüfungen.

Beispiele: `kurse/musterkurs/`, und alle Formate einmal in `kurse/formate-schau/`.

## Eigenes Material und Filme

Schicken Sie im Chat einfach den Link oder den Pfad der Datei:

- **YouTube-Film mit Fragen darin:** Der Film hält alle 60 bis 90 Sekunden für eine Frage an, am Schluss bauen die Lernenden eine Zusammenfassung. Hat der Film Kapitel,
  übernimmt sie der Chat zum Springen. Dafür braucht er das Transkript: auf YouTube «Mehr» → «Transkript anzeigen», alles markieren und in den Chat kopieren. Ist auf
  Ihrem Gerät das Programm [yt-dlp](https://github.com/yt-dlp/yt-dlp) installiert, holt er es selbst.
  Dazu gehen Lückentext, Zuordnen, kurze Einblendungen am Rand und Sprünge. Beispiel mit allem: `einheiten/film-franchise/`.
- **Film oder Hörbeitrag von SRF** (auch RTS, RSI, RTR): wird eingebettet, die Fragen stehen darunter. Fragen im Film gehen nur mit YouTube. Untertitel liest der Chat selbst, wenn es
  welche gibt. Alle Filme bleiben beim Anbieter; YouTube kann Werbung zeigen.
- **PDF zeigen:** Pfad der Datei und die Seiten, zum Beispiel «Seiten 1 und 2 aus C:Users…Arbeitsblatt.pdf». Die Seiten erscheinen als Bild, der Text lässt sich
  darunter aufklappen. Höchstens 10 Seiten.
- **Herunterladen lassen:** das PDF (nur die gezeigten Seiten, damit keine Lösungen mitgehen, oder das ganze), Word, Excel, PowerPoint und andere. Das geht **im
  SCORM-Paket**. In Moodle und Lumi sieht H5P keinen Download vor: Dort die Datei daneben legen oder eine Webadresse angeben.
- **Rechte:** Der Chat fragt, von wem das Material ist. Seiten aus Lehrmitteln und Zeitungen sind geschützt. Keine Dateien mit Angaben über Lernende.

## Wo liegen meine Einheiten?

- **Claude Code, OpenCode:** in der Regel im Ordner, in dem Sie das Programm geöffnet haben.
- **Codex, Antigravity:** in `lms-kurslab` in Ihrem Benutzerordner (`C:\Users\<Name>\lms-kurslab`), wenn das Programm keinen Projektordner nennt.
- Einen festen Ordner geben Sie mit der Umgebungsvariable `KURSLAB_ARBEITSORDNER` vor.

Der Chat nennt den Pfad bei jedem Speichern. Darin liegen `einheiten/`, Ihre eigenen Rezepte in `rezepte/` und Ihr Name in `profil.yaml`.

## Rezepte

Ein Rezept ist ein bewährter Ablauf: Kapitel und Bausteine, ohne Inhalt. Der Chat macht es aus einer fertigen Einheit («Speichern Sie das als Rezept»).

- **Eigene Rezepte bleiben auf Ihrem Gerät,** in `rezepte/` neben Ihren Einheiten. Niemand sonst sieht sie.
- **Weitergeben:** Datei einer Kollegin schicken; sie legt sie in ihren Ordner `rezepte/`.
- **Für alle:** Wenige Beispiele sind eingebaut. Wer eines beitragen will: [So reichen Sie ein Rezept ein](REZEPT-EINREICHEN.md).
- **Eigene Gestaltung für eine Serie** (Farbe, Name, Kartenrücken): `profile/<name>.yaml` neben Ihren Einheiten, in der Einheit `profil: <name>`.

## Ihre Sammlung: Formate, Layouts, Rezepte

Was Sie mit dem Chat bauen, gehört Ihnen und bleibt auf Ihrem Gerät: `formate/`, `layouts/`, `rezepte/` und `kursrezepte/` neben Ihren Kursen. «Zeigen Sie meine Sammlung» listet alles auf. Sichern Sie den Ordner wie andere Unterlagen.

- **An eine Kollegin geben:** den Ordner des Formats oder Layouts schicken; sie legt ihn in ihren Ordner. Formate sind kleine Programme: nur von Personen übernehmen, denen Sie vertrauen.
- **Für alle:** Sagen Sie «Ich möchte das teilen». Der Chat führt Sie durch, ohne Vorkenntnisse: [Etwas beitragen](BEITRAGEN.md).
- **Fertige Kurse ändern sich nie von selbst.** Jeder gespeicherte Kurs hält seine eigene Kopie.

## Aktualisieren und entfernen

| | Aktualisieren | Entfernen |
|---|---|---|
| Claude Code | `claude plugin marketplace update lms-kurslab`, dann `claude plugin update lms-kurslab@lms-kurslab` | `claude plugin uninstall lms-kurslab@lms-kurslab` |
| Codex | `codex plugin marketplace upgrade lms-kurslab`, dann `codex plugin add lms-kurslab@lms-kurslab` | `codex plugin remove lms-kurslab@lms-kurslab` |
| Antigravity | den Befehl zum Installieren nochmals ausführen | `agy plugin uninstall lms-kurslab` |
| OpenCode | im Ordner `git pull` und `npm ci --ignore-scripts --omit=dev`, Skill neu kopieren, `opencode service restart` | Eintrag in `~/.config/opencode/opencode.json` und Ordner löschen |

Antigravity vorher ganz schliessen, sonst meldet die Installation «plugin is in use».

Das Werkzeug legt den Player für die Vorschau in `.cache/lms-kurslab` in Ihrem Benutzerordner ab (37 MB). Nach dem Entfernen darf er weg. Ihre Einheiten bleiben.

## Wenn etwas nicht geht

- **Der Chat reagiert nicht auf einen Kommentar:** Schreiben Sie im Chat «Kommentare holen». Fragt Claude Code oder Antigravity, ob es `warten.mjs` ausführen darf: Ja, so weckt Ihr Klick den Chat.
- **Die Werkzeuge fehlen im Chat:** Programm ganz schliessen und neu starten. `node --version` muss 22 oder mehr zeigen.
- **Was fehlt auf meinem Gerät?** Im Ordner des Werkzeugs `node bin/lms-kurslab.mjs system`.
- **Bildersuche meldet «too busy»:** Wikimedia ist überlastet, in einer Minute nochmals versuchen.
- **OLAT zeigt «Nicht bestanden» während der Arbeit:** normal, es zählt der Stand am Schluss.
- **In OLAT ist das Menü links verschwunden:** Seite neu laden (F5). Das ist ein Fehler von OLAT, wenn sich die Fensterbreite kurz ändert. «Weiter» und «Zurück» oben gehen auch ohne Menü.
- **Beim Wechsel der Lektion bleibt OLAT kurz weiss:** ein bis drei Sekunden warten, nicht nochmals klicken.
- **Nach einem Neustart fehlen die letzten Antworten:** Die Einheit ist zu gross für SCORM 1.2. Der Bericht sagt es vorher; Einheit teilen.

## Weitergeben

- **Ihre Einheiten** stehen unter CC BY-SA 4.0 mit Ihrem Namen. Fremde Bilder behalten ihre Lizenz; der Nachweis steckt im Paket.
- **Beiträge von SRF und YouTube** sind nur verlinkt. Beiträge und Transkripte nicht herunterladen und nicht weitergeben.
- **Der Player in jedem Paket aus H5P-Bausteinen** steht unter GPL-3.0. Die Lizenztexte liegen im Paket und müssen dort bleiben. Einzelheiten: [NOTICE.md](NOTICE.md).
- **Dieses Werkzeug** steht unter der [MIT-Lizenz](LICENSE): benutzen, ändern und weitergeben ist erlaubt, der Lizenztext bleibt dabei. Ohne Garantie.

## Für alle, die am Werkzeug bauen

```
npm ci
npm test                                                # braucht Chrome oder Edge und Internet
node bin/lms-kurslab.mjs --help                            # alles auch ohne Chat
node bin/lms-kurslab.mjs einheit einheiten/alle-bausteine/alle-bausteine.yaml   # jeder Baustein einmal, durchgespielt
node werkzeuge/fassung.mjs 0.3.1                        # vor jeder Verteilung, sonst kommt nichts an
```

| Ordner | Inhalt |
|---|---|
| `bausteine/` | Felder, Prüfung und Übersetzung nach H5P; jede exportierte Konstante ist ein Baustein |
| `rezepte/`, `vorgaben/`, `profile/` | Abläufe, didaktische Regeln, Standardwerte |
| `scorm/`, `kursrezepte/`, `kurse/` | Kurse aus freiem HTML: Laufzeit und Grundstil, Abläufe, Beispiele |
| `formate/`, `layouts/` | Übungsformen und Gestaltungen für Kurse, ein Ordner pro Stück |
| `lib/`, `bin/` | Prüfen, Bauen, Durchspielen, Werkstatt, MCP-Server; `bin/start.mjs` ist der Start als Plugin |
| `einheiten/` | Beispiele: Musterkoffer, Hitzefrei, Kostenbeteiligung, Film mit Fragen |
| `skills/` | Anleitung für den Chat, für alle Programme dieselbe |
| `.claude-plugin/`, `.codex-plugin/` mit `codex.mcp.json`, `.agents/`, `.antigravity-plugin/` mit `mcp_config.json` | Beschreibung für jedes Programm |

**Neues Format:** `vorgaben/format-bauen.md`, dann `node bin/lms-kurslab.mjs format-pruefen <name> --ziel <ordner>` und in `kurse/formate-schau/` aufnehmen.

**Neuer Baustein:** Konstante in `bausteine/` mit `erprobung: true` · Spieler in `lib/spielen.mjs` · bei Punkten das Maximum in `lib/scorm.mjs` (alles richtig
muss 100 geben) · in den Musterkoffer aufnehmen · `node werkzeuge/fixtures.mjs`, `npm test` · einmal in OLAT importieren, dann `erprobung` entfernen.
