# Fremde Teile und ihre Lizenzen

Der eigene Code in diesem Repo steht unter der [MIT-Lizenz](LICENSE), die Bilder unter den unten genannten Lizenzen. Alles andere lädt `npm ci` aus dem öffentlichen npm-Verzeichnis.

| Paket | Lizenz | Quellcode |
|---|---|---|
| `@missing-elements/h5p-runtime` | **GPL-3.0-only** | <https://github.com/missing-elements/h5p-toolkit>, `packages/runtime`; H5P-Kern: <https://github.com/h5p/h5p-php-library> |
| `@missing-elements/h5p-libraries` | je Bibliothek verschieden, siehe `libraries.txt` im Paket | dort je Bibliothek genannt |
| `@missing-elements/h5p-author`, `-embed`, `-verify`, `-offline-player`, `-normalize`, `-mcp`, `-mcp-app` | MIT | <https://github.com/missing-elements/h5p-toolkit> |
| `@hyzyla/pdfium` | MIT; darin PDFium und weitere Teile, siehe `THIRD_PARTY_NOTICES.md` im Paket (vor allem BSD-3-Clause und Apache-2.0) | <https://github.com/hyzyla/pdfium> |
| `zod` | MIT | <https://github.com/colinhacks/zod> |
| `parse5` | MIT | <https://github.com/inikulin/parse5> |
| `entities` | BSD-2-Clause | <https://github.com/fb55/entities> |
| `yaml` | ISC | <https://github.com/eemeli/yaml> |
| `@zip.js/zip.js` | BSD-3-Clause | <https://github.com/gildas-lormeau/zip.js> |
| `playwright-core`, `@modelcontextprotocol/server`, `@modelcontextprotocol/core`, `@opentelemetry/api` | Apache-2.0 | im jeweiligen Paket genannt |

H5P ist eine Marke der H5P Group AS. Dieses Projekt ist unabhängig und weder von der H5P Group noch von missing-elements geprüft oder unterstützt.

## In den erzeugten Paketen

**Einheiten aus H5P-Bausteinen:** SCORM-Zip und Standalone-Seite enthalten den Player aus `h5p-runtime` (GPL-3.0) und die benutzten H5P-Bibliotheken. Die Lizenztexte liegen bei:
`frame-assets/LICENSE.txt`, `frame-assets/NOTICE.txt` und `NOTICE.txt`. Sie nennen auch den Ort des Quellcodes. Beim Weitergeben nicht entfernen.
`npm test` prüft, dass sie im SCORM-Paket sind. Eine `.h5p`-Datei enthält die H5P-Bibliotheken, aber nicht den Player.

**SCORM-Kurse aus freiem HTML** enthalten weder diesen Player noch H5P-Bibliotheken. Mitgeliefert werden nur `kurslab.js` und `kurslab.css` aus diesem Repo (MIT).

## Bilder in den Beispielen

Urheber, Lizenz und Quelle stehen je Bild in der `.json`-Datei daneben (`einheiten/alle-bausteine/medien/`): Wikimedia Commons, CC BY 2.0 und CC BY-SA 4.0. `budget.pdf` und `budget.csv` sind eigenes Material, CC BY-SA 4.0.
