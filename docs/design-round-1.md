# Design Round 1 — Visual identity and layout

Baseline: `3a0ca2b` (the first complete functional version). This is formal design round 1 of 3.

## What changed and why

| Baseline issue | Round 1 change |
| --- | --- |
| The homepage spent most of the first view on a large decorative hero. | Replaced it with the project name, concise description, three dataset statistics, and direct Explorer and Analysis actions. |
| Mobile navigation wrapped across rows and there was no current-section marker. | Made the header sticky, marked the current section, and added a compact mobile disclosure with keyboard Escape behavior. Q1–Q10 retain their individual anchors. |
| Explorer put all filters, KPIs, and a large map in one long column. | At desktop widths, basic and advanced filters share the left rail while four KPIs and a shorter map sit on the right. Explorer links lead directly to the map, comparison, or results. |
| Mobile users had to scroll through every field before seeing a result. | Kept market and year visible, made secondary fields expandable, showed a live filter summary, and moved to a two-column KPI grid. Advanced filters remain available at the same location. |
| Analysis, insights and methods used inconsistent panel shapes and spacing. | Unified light/dark colors, borders, type, spacing, and focus styling. Removed the gradient and large shadows. Hosted Inter locally with a system fallback. |

The bundled [Inter 4.1](https://github.com/rsms/inter/tree/v4.1) variable font and its [SIL Open Font License](../assets/Inter-OFL.txt) are in the assets directory.

## Before and after

Captures are genuine browser renderings after data and map load, with 1440 px desktop and 390 px mobile viewport widths. Section captures show the same content boundaries, so their heights may differ. Homepage captures retain the same 1000 px crop.

| View | Before | After |
| --- | --- | --- |
| Desktop home | [PNG](design-round-1/desktop-home-before.png) | [PNG](design-round-1/desktop-home-after.png) |
| Desktop Explorer | [PNG](design-round-1/desktop-explorer-before.png) | [PNG](design-round-1/desktop-explorer-after.png) |
| Mobile home | [PNG](design-round-1/mobile-home-before.png) | [PNG](design-round-1/mobile-home-after.png) |
| Mobile Explorer | [PNG](design-round-1/mobile-explorer-before.png) | [PNG](design-round-1/mobile-explorer-after.png) |
| Dark theme home | [PNG](design-round-1/dark-home-before.png) | [PNG](design-round-1/dark-home-after.png) |
| Dark theme Explorer | [PNG](design-round-1/dark-explorer-before.png) | [PNG](design-round-1/dark-explorer-after.png) |

## Validation and open items

- Existing Python and JavaScript verification and Chrome regression checks pass. Explorer still matches the independent CSV calculation in 17 cases.
- Tested light and dark at 1440, 768, 390 and 320 px, including compact navigation, opening mobile advanced filters, restored URL state, and the existing map, controls, sorting, and comparison tests. No page-level horizontal overflow or console errors under normal loading.
- Sampled computed contrast ratios in Chrome: body 13.22:1 / 15.20:1, auxiliary text 6.25:1 / 8.51:1, select text 14.18:1 / 11.26:1, select border against the panel 3.89:1 / 4.96:1, and primary button label 5.42:1 in both themes. Measurements are light / dark and do not constitute a full accessibility audit.
- Round 2 should focus on the pairing of means and medians in Q2, direct identification of the changed cities in Q3, labeled baselines in Q4, and readable mobile axis labels in Q9 and Q10.
- Some wide tables still require scrolling inside their containers on narrow screens. Resolve that in round 3 with a readable narrow layout that retains all values and sort access. P2 wording remains for the author to confirm.
