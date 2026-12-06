# HMM Check

## Starten

- Der Workflow **Start application** startet die App mit `npm run dev` auf Port 5000.
- `npm test` führt die Tests für Ranglistenparser und Spielberechtigungsregeln aus.
- `npm run build` prüft die TypeScript-Typen und erstellt den Produktionsbuild.

## Ranglistendaten und Grenzen

- Das Saisonfeld startet mit **2026**. Ranglisten und Einzelergebnisse werden anhand der gewählten Saison geladen. Ranglisten bis einschließlich 2025 liegen im Archiv unter `/Archiv/hmm/hmm{Jahr}/`; ab 2026 wird der aktuelle Saisonpfad `/hmm{Jahr}/` verwendet. Die Offline-Kopie ist nur für 2026 vorhanden.
- Die HMM-Saison 2021 wurde wegen der COVID-19-Pandemie abgesagt. Sie wird als abgesagte Saison ausgewiesen und nicht als fehlende oder gesperrte Quelle behandelt.
- Wenn eine Saisonquelle fehlt oder der Live-Abruf fehlschlägt, wird diese Saison als nicht verfügbar angezeigt. Es darf nicht stillschweigend auf 2026 zurückgegriffen werden.
- Die Prüfung lädt HMM-Saison-Einsätze automatisch. Die Ziel-Liga-Auswahl enthält fünf HMM-Ligen und lässt Landesliga aus. Oberliga, Bundesliga und weitere höhere Wettbewerbe sind getrennt von der HMM; ihre Einsätze werden manuell eingegeben und nach §14 geprüft.
- Ein angezeigtes Ergebnis ist eine Orientierung anhand des verzeichneten Ranglistenstands, keine verbindliche Entscheidung der Turnierleitung. In Zweifelsfällen gelten die offizielle Turnierordnung und die Auskunft des Hamburger Schachverbands.
- Die Vereinsauswahl enthält alle 40 Vereine aus der Vereinsspezifikation. Dort steht „39“, die aufgeführte Tabelle enthält jedoch 40 Einträge.
