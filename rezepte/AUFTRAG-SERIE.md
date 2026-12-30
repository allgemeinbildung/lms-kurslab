# Auftrag für eine Serie: eine Einheit pro Agent

Vorlage. Erst verwenden, wenn der Pilot freigegeben ist. Klammern ausfüllen, den Rest stehen lassen.

## Zuerst lesen
1. Pilot: `[einheiten/<pilot>/<pilot>.yaml]`, verbindlich für Aufbau, Ton und Umfang
2. `vorgaben/allgemein.md`, `node bin/lms-kurslab.mjs rezepte [rezept]`, `… bausteine <art>` für jeden verwendeten Baustein
3. Material: `[Transkript oder Text dieser Einheit]`

## Sie dürfen schreiben
- `einheiten/[slug]/` und Hilfsdateien in Ihrem **eigenen** Zwischenordner `[Pfad mit Slug]`
- Nicht: `lib/`, `bausteine/`, `rezepte/`, `profile/`, andere Einheiten. Kein Git, kein Veröffentlichen. Fehlt etwas, melden.

## Inhalt
- Nur was im Material steht. Transkripte aus Spracherkennung verhören Namen und Zahlen: jeden Namen und jede Zahl prüfen.
- Falsche Antworten dürfen echten Personen nichts Ehrenrühriges andichten. Politisch beide Seiten sachlich.
- Bilder: `node bin/lms-kurslab.mjs bilder suche|lade` (CC BY, CC BY-SA, CC0, Public domain); jedes Bild ansehen.
- Texte mit Komma oder Doppelpunkt in `{ … }` immer in Anführungszeichen.
- [Besonderheiten der Serie]

## Fertig, wenn
`node bin/lms-kurslab.mjs einheit einheiten/[slug]/[slug].yaml` mit «In Ordnung» endet, Sie die Bilder in `ausgabe/vN/bilder-h5p/`
angesehen und jede Frage nochmals gegen das Material gelesen haben.

## Bericht (höchstens 40 Zeilen)
Ergebnis · korrigierte Namen und Zahlen mit Quelle · Ungeprüftes · Bilder mit Lizenz · was an Werkzeug oder Auftrag fehlte
