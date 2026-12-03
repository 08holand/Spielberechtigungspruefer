---
name: HMM season sources and appearances
description: Season-specific HMM ranking and appearance sources, including blank Karteikarte behavior.
---

The HMM player-specific `hmmkarteikarte.php` link can return HTTP 200 with only newlines, including when linked from the federation's own team results page. Do not interpret an empty response as zero appearances. The official `hmmeinzelspieler.php` team page contains the player's per-round results; count populated round cells and treat a missing player row as unavailable.

Season selection must route both ranking lists and appearance lookups to the selected year. The bundled ranking snapshot is only for 2026. A 2025 ranking URL following the 2026 path pattern returned 404; never silently use the 2026 snapshot for an unavailable season.

**Why:** The direct card endpoint was blank for the supplied STP 6 example, while the official FC St. Pauli VI individual-results page showed six rounds for ranking 51. The user requested season switching, Landesliga omitted as a target, and higher external appearances entered manually for §14.

**How to apply:** Keep the HMM roster league type separate from target options. Resolve each team to its HMM results page for the selected season, parse the player row, and keep unavailable distinct from zero. If a season's ranking source is missing, report it unavailable rather than borrowing another year's data. Do not fetch external competitions; use the user-entered count and same-round confirmation for §14.
