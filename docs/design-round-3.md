# Design Round 3 — Mobile usability and accessibility

Baseline: `20d4c10` (Design Round 2). This completes the three formal design iterations. The original source files, transaction JSON, question computations, reference answers and P2 wording are unchanged.

## Problems, changes, and evidence

| Baseline problem | Round 3 change and verification |
|---|---|
| Explorer and Q6 clipped columns on phones; all four site tables needed a narrow-screen treatment. | Render the same semantic table as labeled, stacked cards below 700 px. Keep row and column header associations. Chrome checked every row and its field count, plus each table and wrapper for horizontal overflow at 320, 390, 768 and 1440 px in both themes. |
| Desktop table headers were the only way to sort. | Added labeled mobile selectors for field and direction. Both feed the existing sort state, so changing the viewport preserves the selected order and `aria-sort`. |
| Key mobile controls and dense map markers benefited from larger targets. | Enlarged mobile controls and the slider thumbs, spaced markers without changing their geographic coordinates, and added a direct jump to KPIs. Chrome exercised tap, slider drag, A/B, sort, copy, dynamic question inputs and theme controls at the mobile viewport. |
| Loading and failure copy could be missed, and the empty state had no nearby action. | Added an Explorer loading panel, a retry button on request failure, and a reset button beside the empty message. No computed KPI is displayed while loading; a true empty result has zero sales and N/A medians. Verified with throttling and a deliberately blocked JSON request. The basemap failure remains isolated. |
| The Q9 graphic showed the full year, but exact month counts took individual point interactions. | Added a January–December disclosure listing all 12 counts. Partial years identify out-of-window months separately from observed months with no sales. |
| Accessibility needed an explicit release check. | Added a skip-to-main target, preserved visible keyboard focus, announced KPI and fetch status, retained accessible chart details and labels, validated reduced motion, and fixed KPI definition-list markup found by axe. Added a local SVG favicon. |

## Browser evidence

The table and UI screenshots use a 390 px viewport unless marked desktop (1440 px).

| View | Before | After |
|---|---|---|
| Explorer results and sorting | [PNG](design-round-3/mobile-results-before.png) | [PNG](design-round-3/mobile-results-after.png) |
| Q3 rank details | [PNG](design-round-3/mobile-q3-before.png) | [PNG](design-round-3/mobile-q3-after.png) |
| Q6 tax details | [PNG](design-round-3/mobile-q6-before.png) | [PNG](design-round-3/mobile-q6-after.png) |
| Filters and KPIs | [PNG](design-round-3/mobile-filters-before.png) | [PNG](design-round-3/mobile-filters-after.png) |
| Keyboard focus | [PNG](design-round-3/mobile-focus-before.png) | [PNG](design-round-3/mobile-focus-after.png) |
| Slow loading | [PNG](design-round-3/mobile-loading-before.png) | [PNG](design-round-3/mobile-loading-after.png) |
| Empty results | [PNG](design-round-3/mobile-empty-before.png) | [PNG](design-round-3/mobile-empty-after.png) |
| Dark Explorer | [PNG](design-round-3/mobile-dark-before.png) | [PNG](design-round-3/mobile-dark-after.png) |
| Desktop home | [PNG](design-round-3/desktop-home-before.png) | [PNG](design-round-3/desktop-home-after.png) |
| Desktop Explorer | [PNG](design-round-3/desktop-explorer-before.png) | [PNG](design-round-3/desktop-explorer-after.png) |

[Blocked-request and retry screenshot](design-round-3/mobile-error-after.png) · [Browser measurements and accessibility output](design-round-3/release-results.json)

## Tests and performance

The standard independent Python/JavaScript comparison and Chrome regressions passed, including nine data baselines, Q1–Q6, 15 dynamic cases and 17 Explorer cases. Normal browser operation produced no console errors. Checked both themes at 1440, 768, 390 and 320 px, the exact case and row associations of all four tables, mobile-to-desktop sorting, the first keyboard Tab and skip action, reduced motion rules, contrast samples and accessible control labels.

The optional Chrome release check found no automated axe violations in either theme after correcting definition list structure. Each theme returned two incomplete checks, ARIA prohibited attributes and contrast for some elements; these require manual review. No full assistive-technology or WCAG certification was performed.

Measured with cache disabled on localhost, using Chrome's device viewport emulation and an uncompressed HTTP server. The throttled case uses 150 ms latency, 1.6 Mbps down and 0.75 Mbps up with no simulated CPU slowdown. It is not a production GitHub Pages measurement.

| Metric | Local desktop | Local mobile viewport | Throttled mobile viewport |
|---|---:|---:|---:|
| Page first contentful paint | 92 ms | 60 ms | 1,092 ms |
| Transaction JSON request through download | 26.9 ms | 22.7 ms | 33,643.5 ms |
| JSON parse and row decode | 35.8 ms | 29.6 ms | 72 ms |
| Analysis ready, from navigation | 209.9 ms | 177.2 ms | 35,397.4 ms |
| Analysis rendered, from navigation | 231.1 ms | 197.7 ms | 35,420 ms |

Explorer filtered computation and DOM update took 7.4 ms median (35.4 ms maximum). Normal dynamic question input through the next two frames took 32.1 ms median (32.6 ms maximum across 21 observations). After the throttled load, mobile filter to paint took 29.8 ms and one update each of Q7–Q10 took 25–33.3 ms. All analysis executes locally after the asset has loaded.

Main resource sizes, before transport compression: transaction JSON 6,472,702 bytes; Inter font 352,240 bytes; browser JavaScript including legacy summary 90,726 bytes; CSS 41,563 bytes; HTML 14,563 bytes; basemap 10,717 bytes; favicon 263 bytes. The 6.47 MB JSON dominates slow loading. For a future production pass, verify transport compression and actual warm and cold loads on GitHub Pages before changing the data structure.

To reproduce the release checks with a running local preview, use the existing Chrome test command with `RELEASE_CHECK=1`. Optionally set `AXE_PATH` to a local axe-core 4.10.3 script and `RELEASE_SCREENSHOTS` to an existing output directory. The data checks are run separately with `python3 scripts/verify_part2.py`. Final rubric review and publishing are separate work.
