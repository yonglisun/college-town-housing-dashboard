# Part 2 browser verification

Open the existing site over HTTP. The Part 1 overview remains at the top, followed by Market Analysis (Q1–Q6) and Interactive Analysis (Q7–Q10). Each section has direct question links. Charts use HTML/CSS and inline SVG, so they need no network dependency besides the same-origin transaction JSON. The Q10 histogram and calculation share one eligibility function.

For a local preview from the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173/#market-analysis. To run the browser checks independently, stop the preview server first, or set DASHBOARD_URL to the running preview:

```sh
python3 scripts/verify_part2.py
node scripts/check_part2_browser.mjs
```

The browser script needs Node.js with a built-in WebSocket (Node 22 or newer) and Chrome. Override CHROME_BIN when Chrome is installed outside its default macOS path. It starts a temporary Chrome profile and, by default, a localhost-only Python HTTP server.

The script checks fixed chart values against the independent reference, then operates the actual interactive controls for three distinct Q7 cases, four Q8 cases, three Q9 cases, and four Q10 cases. Additional scenarios cover missing and reversed inputs, empty samples, an actual two-month tie in Carrboro, an actual two-city DOM tie, exact price endpoints, the partial coverage of 2023 and 2026, and fixed-answer isolation. The mobile reload checks the ten default charts, horizontal page overflow, and console errors. The desktop viewport is 1440 × 1000 and mobile emulation is 390 × 844.

Timings measure request through body read, JSON parsing and row decoding, and analysis/rendering through the next paint. Interaction timings include browser frame waits. The Python HTTP preview sends the JSON uncompressed, so these timings describe local Chrome rather than GitHub Pages or a mobile network.
