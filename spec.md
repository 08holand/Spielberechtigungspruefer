# Spec: HMM Spielberechtigung Checker

## Problem Statement

Chess players in the Hamburger Schachverband need to know whether they are eligible to play for a specific team in the Hamburger Mannschaftsmeisterschaft (HMM). This app checks HMM ranking and appearance data for the supported target leagues.

---

## Requirements

### Functional Requirements

#### Form Fields

1. **Ranglistennummer** — numeric input. The player's position number on their club's ranking list (e.g. `3` for the 3rd player of a team).
2. **Saison** — four-digit year input, default value `2026`. Ranking lists and appearance lookups use the selected season.
3. **Mannschaft** — dropdown of all 39 Hamburger Schachverband member clubs, default value: `FC St. Pauli von 1910 e.V., Schachabteilung`. Sorted alphabetically.
4. **Liga** — dropdown of the target league the player wants to play in. Values (per §11):
   - Stadtliga
   - Bezirksliga
   - Kreisliga
   - Kreisklasse
   - Basisklasse
5. **Zielmannschaft** — required dropdown of teams in the selected target league; no “Keine bestimmte Mannschaft” choice.

#### Data Source

- Player ranking list data is scraped from the selected season's ranking page. Seasons through 2025 use `/Archiv/hmm/hmm{year}/hmm{year}_ranglisten.htm`; seasons from 2026 onward use `/hmm{year}/hmm{year}_ranglisten.htm`.
- The bundled offline ranking copy is for 2026. Other seasons are fetched from their season-specific source and cached separately in memory.
- If the selected season's source is unavailable, the app must show that season as unavailable and must not silently use 2026 data.
- HMM 2021 was canceled due to the COVID-19 pandemic; show it as a canceled season rather than attempting to fetch ranking data.
- Team appearances use the selected season in the HMM results lookup.
- Data is fetched at app startup or on demand via a "Daten aktualisieren" button.
- The scraper runs server-side (Next.js API route or similar) to avoid CORS issues.

#### Eligibility Rules (§13–§16)

The app evaluates the following rules in order and returns a verdict with an explanation.

**§13 — Ranglisten (Ranking List Order)**
- A player must be registered in the ranking list of the selected club.
- The ranking list number determines the board order. A player may only play at their designated board position; no board swaps are permitted.
- The 1st team of a club holds positions 1–8 (+ up to 2 substitutes: 9, 10).
- The 2nd team holds positions 11–18 (+ 19, 20), and so on in increments of 10.
- Youth players (≤20 years at registration deadline) may extend a team's roster at positions 17 and 18.

**§14 — Einsätze in höheren Wettbewerben**
- Competitions above Landesliga are separate from the HMM and are not included in its result pages.
- The user enters the count of appearances in those leagues; three or more blocks a lower HMM appearance.
- The user confirms whether the player already appeared in a higher league in the same round; if so, the HMM appearance is blocked.
- Landesliga remains in roster data where needed, but is not offered as a target league.

**§15 — Einsatz von Ersatzspielern in der Stadtliga bis zur letzten Spielklasse**
- A substitute player from a lower-ranked team or reserve list may be used in a higher-ranked team.
- Each such player must be inserted according to their ranking list number.
- A player from a lower class or the reserve list may be used as a substitute in a higher class **at most 3 times total**.
- No player may be fielded for multiple teams playing in the same class or parallel classes.
- Reserve players (§13 Abs. 2) may play in the lowest-ranked team without limit, but only 3 times in higher-ranked teams.
- Special rule when multiple teams of the same club play in the same or parallel classes (and are the club's last teams): substitute eligibility is calculated as if the teams were in different classes according to their numerical order.

**§16 — Nachmeldungen (Late Registrations)**
- Each club may register one player per team with an "a-number" (e.g. `2a`), provided a preliminary play permit has been requested from the Landesturnierleiter, or the player holds a valid DSB play permit.
- The a-number player is inserted directly behind the player with the same base number (e.g. `2a` behind `2`).
- An a-number player is only eligible for the specific team they were registered for.
- If a player on a Stadtliga–Kreisklasse team dies during the season, the club may register one additional a-number player below the deceased player's position.
- Any number of reserve players may be added at any time; they are appended to the end of the ranking list.
- Late registrations must be submitted no later than the day of the player's first appearance.

#### Verdict Output

After submitting the form, the app displays:

- ✅ **Spielberechtigt** — the player is eligible, with a brief explanation of which rules were checked.
- ❌ **Nicht spielberechtigt** — the player is not eligible, with a specific reason citing the relevant paragraph (e.g. "§15: Ersatzeinsätze überschreiten das Limit").
- ⚠️ **Eingeschränkt spielberechtigt** — eligible with conditions (e.g. "§15: Darf höchstens noch 1× als Ersatzspieler eingesetzt werden").

The explanation is shown in German.

---

## Acceptance Criteria

1. The form renders with all required fields; Saison defaults to `2026` and Mannschaft defaults to `FC St. Pauli von 1910 e.V., Schachabteilung`.
2. The Mannschaft dropdown lists all 39 Hamburger Schachverband member clubs, sorted alphabetically.
3. The target-Liga dropdown lists the 5 supported HMM league levels and omits Landesliga.
4. A specific Zielmannschaft is required; submitting with a valid ranking number, club, target league, and team returns a verdict within 3 seconds.
5. The verdict applies §§13–§16; §14 uses the manually entered external-league count and same-round confirmation.
6. If the player's Ranglistennummer is not found in the selected club's ranking list, the app shows an appropriate error message.
7. The scraper parses the selected season's ranking list page and extracts player positions and team assignments; unavailable seasons never fall back to another season's data.
8. A "Daten aktualisieren" button allows the user to re-fetch the latest ranking list data.
9. The app is in German (labels, verdicts, error messages).
10. The app is responsive and usable on mobile.

---

## Implementation Approach

1. **Project setup** — Initialize a React + TypeScript app (Vite or Next.js). If Next.js: use API routes for the scraper to avoid CORS.
2. **HMM scraper** — Write a server-side scraper that fetches and parses the selected season's ranking page. Extract per-club ranking lists: player name, Ranglistennummer, team number, and league. Cache each season independently with a timestamp.
3. **Data model** — Define TypeScript types: `Club`, `Player`, `RankingEntry`, `EligibilityResult`.
4. **Club list** — Hard-code the 39 Hamburger Schachverband clubs (from `vereine.htm`) as a static array for the dropdown.
5. **Eligibility engine** — Implement a pure function `checkEligibility(player, targetLeague, allData): EligibilityResult` that applies §13–§16 rules in sequence.
6. **Form component** — Build the form with season, Ranglistennummer, Mannschaft, Liga, and Zielmannschaft fields, validation, and submit handler.
7. **Result component** — Display the verdict (✅/❌/⚠️) with the German explanation text.
8. **Styling** — Clean, minimal UI. Use Hamburger Schachverband colors (green/white) as accent.
9. **Testing** — Unit tests for the eligibility engine covering key rule scenarios from each paragraph.
10. **Integration** — Wire form → scraper API → eligibility engine → result display.

---

## Hamburger Schachverband Club List (39 clubs)

| Kürzel | Name |
|--------|------|
| ALT | Altonaer Schachklub v. 1873 e. V. |
| BAR | Stadtpark Barrio 1996 e. V. |
| BBK | Barmbeker Schachklub von 1926 e. V. |
| BGD | Bergedorfer Schachverein von 1909 e. V. |
| BIL | Spvg. Billstedt-Horn v. 1891 e. V., Schachabteilung |
| BLA | Schachvereinigung Blankenese von 1923 e. V. |
| BSC | Bille Schach-Club von 1924 e. V. |
| BSG | TSG Bergedorf von 1860 e. V. |
| BSK | Bramfelder Schachklub von 1947 e. V. |
| BST | Bergstedter Schachklub von 1962 |
| CON | Wandsbeker TSV Concordia e. V. |
| DIA | Schachverein Diagonale Harburg e. V. |
| DIO | Schachclub Diogenes von 1977 e. V. |
| FAR | Schach-Club Farmsen e. V. |
| FBK | Schachgrp. Süderelbe im TV Fischbek v. 1921 e. V. |
| GEH | Hamburger Gehörlosen Sportverein v. 1904 e. V. |
| GHD | SV Großhansdorf, Schachabteilung |
| HBG | Schachclub Schwarz-Weiß Harburg e. V. |
| HSK | Hamburger Schachklub von 1830 e. V. |
| KSP | Schachclub Königsspringer Hamburg v. 1984 e. V. |
| LGH | Langenhorner Schachfreunde von 1928 e. V. |
| LUP | Sportverein Lurup v. 1923 e. V., Schachabteilung |
| MAT | Schachklub Marmstorf im SV Grün-Weiß Harburg e. V. |
| MUE | Mümmelmannsberger SV v. 1974 e. V., Schachabteilung |
| NIE | Niendorfer TSV v. 1919 e. V., Schachabteilung |
| PIN | Pinneberger Schachclub von 1932 e. V. |
| ROE | SC Rösselsprung e. V. |
| SAS | Schachfreunde Sasel von 1947 e. V. |
| SFR | Schachfreunde Hamburg von 1934 e. V. |
| SKJ | Schachklub Johanneum Eppendorf e. V. |
| SSH | Schachclub Schachelschweine e. V. |
| STE | SC Sternschanze v. 1911 e. V. |
| STP | FC St. Pauli von 1910 e. V., Schachabteilung *(default)* |
| SVE | SV Eidelstedt von 1880 e. V. |
| UNE | Schachklub Union Eimsbüttel von 1871 e. V. |
| VDF | Volksdorfer Schachklub von 1948 e. V. |
| WDF | Walddörfer SV v. 1924 e. V. |
| WED | Schachfreunde Wedel e. V. |
| WEI | Schachklub Weisse Dame Hamburg |
| WIC | SGM Wichernschule |
