---
name: HMM appearance data
description: How to retrieve HMM 2026 player appearances when individual Karteikarte links are blank.
---

The HMM 2026 player-specific `hmmkarteikarte.php` link can return HTTP 200 with only newlines, including when linked from the federation's own team results page. Do not interpret an empty response as zero appearances. The official `hmmeinzelspieler.php` team page contains the player's per-round results and is a working source for the count; count populated round cells and treat a missing player row as unavailable.

**Why:** The direct card endpoint was blank for the supplied STP 6 example, while the official FC St. Pauli VI individual-results page showed six rounds for ranking 51. The user wants Landesliga omitted as a target and higher external appearances entered manually for §14.

**How to apply:** Keep the HMM roster league type separate from the target options. Resolve each team to its HMM results page, parse the player row, and keep unavailable distinct from zero. Do not fetch external competitions; use the user-entered appearance count and same-round confirmation for §14.
