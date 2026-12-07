# Part 2 data and calculation module

Part 1 still reads its city-summary assets. Part 2 uses the original CSV to generate a separate static asset, `data/part2_transactions.json`. The versioned payload has a column list and one array per transaction. It includes every listing ID and every price, uses JSON null for missing numeric values and dates, and keeps house features as Yes, No or Unknown. Numeric values are not rounded during generation. City keys use city and state, and campus groupings use the original university field.

From the repository root, regenerate and check with Python 3 and Node.js. No third-party dependencies are needed:

```sh
python3 scripts/build_part2_data.py
python3 scripts/verify_part2.py
```

The Python verifier reads the CSV independently and compares its results with JavaScript on the generated asset. To deliberately refresh the saved reference after an approved change, run `python3 scripts/verify_part2.py --write-reference`. The reference file contains the nine baseline counts, every Q1–Q6 row, all Q7–Q10 test inputs and results, and the median coordinates of each city. Tests also cover price and budget boundaries, missing and zero DOM, basement states, empty samples, ties, and fixed-answer isolation.

In a later browser module, fetch the JSON using a relative URL, decode it with `decodeTransactions`, and pass the full transaction array to `createAnalysis`. Use `analysis.fixed` for Q1–Q6 and pass each question's inputs to `analysis.q7` through `analysis.q10`. The general filter and city centers are exposed separately for future views. Filter values are normalized inputs, such as numbers for years, prices, distances and bedroom counts. Q3 uses competition ranks (1, 1, 3) for ties. Its change is the raw rank minus the valid-price rank, so positive values represent a move up. Empty metric samples return null. Q9 returns twelve counts and an empty peak list in a year with no sales.

Q2, Q3's raw ranking, and Q9 have no price eligibility rule. The other price-based samples use an inclusive $10,000 to $5,000,000 range. Q6 uses the same eligible records for both sums. Q9 uses sale dates and calendar months. Q10's distance is straight-line mileage. Formatting, URL persistence, map rendering, and other interactive controls belong to the later UI phase.
