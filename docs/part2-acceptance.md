# Part 2 initial version acceptance

This checklist follows the requirements supplied for the assignment, whose total is 140 points. The repository does not contain the official rubric or its point breakdown. This records implementation and test evidence, not a predicted grade.

| Requirement | Initial version evidence | Status |
|---|---|---|
| Q1 | All 18 city medians, sorted bar chart and highest-city answer | Verified |
| Q2 | Raw means, medians, percentage gaps and Athens outlier interpretation | Verified |
| Q3 | All 18 ranking slopes, before/after table and movements | Verified |
| Q4 | Signed 2024–2025 changes, two yearly medians and declines | Verified |
| Q5 | University DOM medians, sample sizes, tied fastest and slowest | Verified |
| Q6 | University tax ratios, matched numerator and denominator, sample counts | Verified |
| Q7 | Exact bedrooms, matched counts and cheapest cities | Verified |
| Q8 | Arbitrary eligible price range, DOM counts and fastest cities | Verified |
| Q9 | City/year monthly line chart, peak ties and partial-year notes | Verified |
| Q10 | Campus, budget and minimum beds, matching distance histogram and median | Verified |
| P1 | English interpretation and independent Athens before/after table from the analysis module | Verified |
| P2 | English first-person reflection using the supplied project history | Completed, author review pending |
| Required Features | Explorer filters, KPIs, linked map, distance slider, basement states, URL sharing, A/B comparison, sorting, responsiveness, themes | Verified |
| Chart variety | Bars, slope chart, monthly line chart, histogram | Verified |
| Data and Methods | Formal citation, historical scope, analysis-specific samples, DOM, missing values, identity, tax and distance methods | Verified |
| GitHub and README | GitHub repository and Pages address, project overview and reproduction commands, local agent documented | README complete; Part 2 publication pending |
| Three documented design iterations | Reserved for separate work after initial version acceptance | Pending |

Evidence: run `python3 scripts/verify_part2.py` and the Chrome command in the README. Chrome checks the new articles as well as the earlier questions and Explorer. [Reference outputs](part2-reference.json) provide the numerical baseline.

## Proposed design rounds

1. **Mobile and access.** Review 320–390 px navigation, touch targets, keyboard flow and slider labels. Prototype stacked rows or a concise mobile view for the wide tables, which still scroll inside their containers.
2. **Visual hierarchy and chart clarity.** Compare desktop and mobile reading order. Refine axis labels, table and chart emphasis, legend placement, and theme contrast with screenshots and a repeatable review checklist.
3. **Task flow and final polish.** Test common flows such as finding Q1, sharing an Explorer view and comparing two markets. Refine copy, loading and empty states and check performance on a throttled connection before release.

For each round, record the observed issue, the before/after result and the validation evidence, then make a separate commit. The initial version is not a formal design round.
