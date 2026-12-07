# Market Explorer

Explorer uses the same decoded transactions as the questions, but maintains its own state. Its effective price range is always within $10,000 to $5,000,000 and both endpoints are included. The comparison and map tooltip inherit all filters except the geographic selection. Summary counts and medians are based on individual sales. Missing pairs of dates are excluded only from the Days on Market median, with the separate sample count displayed.

The map uses a small offline SVG basemap and keyboard-accessible HTML markers. Country outlines are from [Natural Earth 1:110m public-domain vector data, v5.1.2](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_admin_0_countries.geojson). It is a continental overview without road tiles. Markers originate at city median transaction coordinates. Leader lines connect offset markers back to their positions where needed to keep them selectable. The same-origin basemap is optional at runtime.

To regenerate just the basemap, pass the downloaded source GeoJSON to `python3 scripts/build_explorer_map.py /path/to/ne_110m_admin_0_countries.geojson`. No original transaction files are written by this script.

Explorer uses the query keys `mode`, `market`, `year`, `beds`, `minPrice`, `maxPrice`, `minDistance`, `maxDistance`, `basement`, `compare`, `a`, and `b`. Defaults are omitted. Invalid parameters fall back to valid defaults. The current anchor and unrelated parameters are preserved. Reset returns both the primary and comparison controls to their defaults. Theme preference lives separately in browser local storage.

Use the same local HTTP preview and browser command documented in [Part 2 browser verification](part2-browser.md). The browser command also runs Explorer checks and calls `explorer_reference.py` for its expected metrics. The browser suite verifies both the original questions and the Explorer.
