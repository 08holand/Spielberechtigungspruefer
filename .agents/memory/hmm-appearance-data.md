---
name: HMM season sources and appearances
description: Season-specific HMM ranking and appearance sources, including blank Karteikarte behavior.
---

The HMM player-specific `hmmkarteikarte.php` link can return HTTP 200 with only newlines, including when linked from the federation's own team results page. Do not interpret an empty response as zero appearances. The official `hmmeinzelspieler.php` team page contains the player's per-round results; count populated round cells and treat a missing player row as unavailable.

Season selection must route both ranking lists and appearance lookups to the selected year. The bundled ranking snapshot is only for 2026. Ranking lists through 2025 live under `/Archiv/hmm/hmm{year}/`; 2026 and newer seasons use `/hmm{year}/`. Team appearance results use the year query parameter and can still be served by the results endpoint for archived seasons.

The HMM season 2021 was canceled due to the COVID-19 pandemic; there are no ranking data for that year.

Archived team divisions can include a leading dash, such as `- A`, while the individual-results endpoint needs only the division letter.

**Why:** The 2024 rankings used this label format, which otherwise prevented the checker from finding any team results.

**How to apply:** Normalize the division label when building the results URL; retain the original label for display.

Archived ranking pages use different markup across years, including anchor IDs, named anchors, container IDs, and plain preformatted club sections.

**Why:** The parser previously treated older archive seasons as unavailable because it only searched for anchor IDs and missed the team headers embedded in legacy page sections.

**How to apply:** Parse team headers from the page's preformatted sections, keep roster state scoped to each club section, and verify each supported archive season against its source page.

Manual higher-league appearance inputs are evaluated as entered; do not require a blanket completeness-confirmation checkbox. Keep the separate §16 permit confirmation for late registrations.

**Why:** The user explicitly said these data do not need to be confirmed.

**How to apply:** Evaluate the §14 values without a global confirmation flag; retain explicit confirmation only for requirements such as the §16 late-registration permit.

An appearance for a different team in the same league (including parallel groups) blocks another assignment in that league.

**Why:** The user requires prior same- or parallel-league appearances to be included in eligibility checks.

**How to apply:** Compare the selected target team with the player's full-season team assignments; a different team in the same league is a §15 failure.

For §14 higher-league appearances, three or more appearances do not block eligibility when the third appearance happened in a later round than the current round and no higher-league appearance occurred in the same round.

**Why:** The user specified that a third appearance in a higher round should not retroactively block an earlier-round HMM match, provided no other higher-league game was played in the same round.

**How to apply:** Check the same-round higher-league flag first (always blocks), then allow three or more higher-league appearances when the user confirms the third appearance occurred in a later round.

**Why:** The direct card endpoint was blank for the supplied STP 6 example, while the official FC St. Pauli VI individual-results page showed six rounds for ranking 51. The previous 2025 ranking path guess was wrong; the federation's archive copy was confirmed under `/Archiv/hmm/hmm2025/`. The user requested season switching, Landesliga omitted as a target, and higher external appearances entered manually for §14.

**How to apply:** Keep the HMM roster league type separate from target options. Resolve rankings to the archive path for seasons through 2025 and the current season path from 2026 onward. Resolve each team to its HMM results page for the selected season, parse the player row, and keep unavailable distinct from zero. If a season's source is missing, report it unavailable rather than borrowing another year's data. Do not fetch external competitions; use the user-entered count and same-round confirmation for §14.
