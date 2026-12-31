---
zweck: layout-bauen
typen: [HTML]
---

# Ein Layout bauen

Ein Layout gibt SCORM-Kursen ein gemeinsames Aussehen: Farben, Schrift, Logo, Kopf- und Fusszeile, Lage der Seitenauswahl. Es gilt mit `layout: <name>` in `kurs.yaml` oder über die Auswahl in der Werkstatt.
Für H5P-Einheiten gilt es nicht, dort gibt es Profile (`profile/<name>.yaml`).

## Zuerst klären

Gibt es Vorgaben der Schule zum Erscheinungsbild? Farben als Hex-Werte, Schrift und Logo daraus nehmen, nicht schätzen. Ohne Vorgabe von einem neutralen Layout ausgehen (`klar`, `randspalte`, `buehne`).
Das Logo braucht die Erlaubnis der Schule. **Layouts mit Logo oder Namen einer Schule bleiben privat** und gehören nicht ins öffentliche Repo.

## Ordner `layouts/<name>/`

```yaml
name: ABU-Team            # erscheint in der Werkstatt
zweck: Wofür, ein Satz
basis: schule             # freiwillig: baut darauf auf und ändert nur, was hier steht
farben:                   # Werte in Anführungszeichen; was fehlt, kommt aus der Basis oder dem Grundstil
  akzent: "#1f5f8b"       # Knöpfe, aktive Seite
  akzent-hell: "#e8f1f7"  # hervorgehobene Kästen
  # auch: akzent-text, text, leise, grund, flaeche, rand, gut, gut-hell, schlecht, schlecht-hell
schrift: "Segoe UI, system-ui, sans-serif"   # nur Schriften, die auf den Geräten sind
titelschrift: "Georgia, serif"
breite: 820               # Pixel, 480 bis 1400
ecken: 8                  # Pixel, 0 bis 32
kopf: Text oben           # neben dem Logo
fuss: Text ganz unten
logo: logo.svg            # oder logo.png im selben Ordner
logo_alt: Name der Schule
gesperrt: [logo, farben.akzent, css]   # was abgeleitete Layouts nicht ändern dürfen
```

`layout.css` ist freiwillig und kommt nach dem Grundstil `scorm/kurslab.css`. Nützlich: `.kk-kopf`, `main`, `main > h1`, `.kk-seiten` (Seitenauswahl), `.kk-blaettern` (Zurück und Weiter), `.aufgabe`, `.kasten`, `.kk-fuss`.

## Ebenen

Schule → Abteilung → Lehrperson, jede mit `basis` auf die vorige. Die Schule sperrt, was fest ist; die Abteilung setzt ihre Farbe; die Lehrperson ändert den Rest. Verstösse meldet das Werkzeug.
So gibt man es weiter: den Ordner des Layouts an Kolleg*innen schicken, sie legen ihn in ihren Ordner `layouts/`.

## Regeln

- Jede Farbe, auf der Text steht, braucht mindestens 4,5 zu 1 Kontrast. Das Werkzeug rechnet nach und lehnt sonst ab. Hausfarbe zu hell für Text: dunklere Stufe als `akzent`, die helle als `akzent-hell`.
- Auf 390 Pixel Breite ansehen, mit mehreren Seiten, mit einer gelösten und einer falsch gelösten Aufgabe.
- Nichts von aussen laden. Fokusrahmen und die Zeichen bei richtig und falsch nicht entfernen.
- Beim Speichern legt das Werkzeug eine Kopie in den Kurs. Neue Fassung übernehmen: `kurslab_kurs_auffrischen`.
