# Commander-Schmiede

Web-App (PWA) für Windows und Android: Commander auswählen, passende Scryfall-Suchanfragen erhalten und mit einem Klick auf Scryfall öffnen.

- Commander-Suche mit Autovervollständigung über die Scryfall-API
- Suchanfragen nach Kategorien: Synergien aus dem Kartentext (Stärke, Marken, Spielsteine, Kreaturentypen, Schlüsselwörter …) und Grundbausteine (Ramp, Kartenvorteil, Removal, Board Wipes …)
- Jede Anfrage ist bearbeitbar, zeigt die Trefferzahl und öffnet direkt auf Scryfall
- Filter: Max. Preis, Game Changer ausschließen, nur Karten mit deutscher Ausgabe, Sortierung
- Installierbar (PWA) und ohne Build-Schritt: reine HTML/CSS/JS-Dateien

Die Regeln für die Suchanfragen stehen in `rules.js`.

Kartendaten und Bilder stammen von [Scryfall](https://scryfall.com). Inoffizielles Fan-Projekt, nicht mit Wizards of the Coast verbunden.

## Neue Version veröffentlichen

1. `APP_BUILD` in `app.js` und `build` in `version.json` um 1 erhöhen.
2. In `version.json` oben unter `changes` einen Eintrag mit Datum und Stichpunkten ergänzen (erscheint in der App als „Was ist neu“).
3. Cache-Namen in `sw.js` (`schmiede-vN`) erhöhen.
4. Die Versionsnummer `?v=N` in `index.html` (app.js, style.css), im Import in `app.js` (rules.js) und in `sw.js` (SHELL) anpassen.
