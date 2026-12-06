# Design Round 2 — Chart readability and analytical presentation

Baseline: `ab6a73b` (Design Round 1). This is formal design round 2 of 3.

## Changes and evidence

| View | Baseline issue | Round 2 treatment |
|---|---|---|
| Q1 | The leading city relied chiefly on teal emphasis. | Add a Highest label, align price labels and sample counts, and provide a labeled zero-based scale for all 18 cities. |
| Q2 | Mean and median relied on color and vertical order. | Name both series in the legend and next to the value, use solid and patterned bars, and label the largest gap. Keep all 18 cities and their gaps. |
| Q3 | Rank changes were visible but the changed cities could not be identified on the plot. | Label Athens, Madison and State College directly with movement arrows. Keep all 18 ranks and the full table. |
| Q4 | The central zero was unlabeled, and yearly prices and sample sizes were hidden in native hover text. | Label 0% and signed changes, emphasize the largest gain and both declines, and show the two prices and sample sizes per region. |
| Q5 | Endpoint highlights were only conveyed by color and the accompanying answer. | Add Fastest to each of the four ties and Slowest to the last region. Keep complete-date sample counts visible. |
| Q6 | The aggregate nature of the ratio was clearer in the footnote than the chart heading. | Name the two totals in the title, label highest and lowest, retain four-decimal percentages and the complete sums table. |
| Q7/Q8 | Leading cities lacked written chart-level markers. | Mark every leading city, keep sample counts beside values, and show N/A rather than a false zero bar for empty groups. |
| Q9 | A fixed SVG view box wasted desktop width and shrank the whole drawing on mobile. | Lay out the figure at the actual width, stagger compact month labels, mark tied peaks with diamonds, and visually separate months outside the sample. |
| Q10 | The histogram used a fixed narrow drawing; the median was easily missed. | Draw at the actual width, retain 2-mile bins and a zero baseline, and name the median and sample count next to the dashed reference line. |
| Explorer | Median price chart scale and map symbol meanings were implicit. | Add a zero-based price scale and labels, include a map key and visible city hints, and distinguish a selected city with a check. Leader lines still connect displaced labels with the original marker coordinates. Comparison cards use the same number hierarchy and units. |
| Insights | Full-width cards left unused space on desktop. | Pair the articles on wide screens, keep one column on mobile, and align Athens comparison values. Article text was not changed. |

Bar details can be opened with a tap or by focusing the native disclosure. The slope chart, monthly points and histogram bins expose an inline reading when focused, hovered, or tapped. The existing computation, sample rules, reference file, and data assets are unchanged. Only display labels are rounded.

## Browser screenshots

Desktop width 1440 px and mobile width 390 px, with all default data loaded. The dark Q4 pair uses the dark theme on both sides.

| View | Before | After |
|---|---|---|
| Q2 | [PNG](design-round-2/q2-before.png) | [PNG](design-round-2/q2-after.png) |
| Q3 | [PNG](design-round-2/q3-before.png) | [PNG](design-round-2/q3-after.png) |
| Q4 | [PNG](design-round-2/q4-before.png) | [PNG](design-round-2/q4-after.png) |
| Q5 | [PNG](design-round-2/q5-before.png) | [PNG](design-round-2/q5-after.png) |
| Desktop Q9/Q10 | [PNG](design-round-2/desktop-q9-q10-before.png) | [PNG](design-round-2/desktop-q9-q10-after.png) |
| Mobile Q9/Q10 | [PNG](design-round-2/mobile-q9-q10-before.png) | [PNG](design-round-2/mobile-q9-q10-after.png) |
| Dark Q4 | [PNG](design-round-2/dark-q4-before.png) | [PNG](design-round-2/dark-q4-after.png) |
| Insights | [PNG](design-round-2/insights-before.png) | [PNG](design-round-2/insights-after.png) |

## Verification and next round

- Run `python3 scripts/verify_part2.py` and the existing Chrome command in the README. Compare the nine baselines, fixed questions, dynamic results, and 17 Explorer cases against the saved or independently calculated references.
- Chrome checks the named series, rank annotations, divergence baseline, tied winners, exact-value detail interactions, and chart label bounds. At 1440, 768, 390, and 320 px in both themes, SVG plots use their measured widths without shrinking desktop labels.
- Some wide tables still need in-container horizontal scrolling on small phones. Round 3 should replace that interaction with a readable narrow format while preserving all data and sorting, then recheck keyboard and mobile navigation across the complete workflow.
