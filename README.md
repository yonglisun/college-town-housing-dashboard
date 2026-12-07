# College Town Housing Market Dashboard

An interactive website for comparing completed home sales near 11 university campuses across 18 U.S. cities. Use Market Explorer to narrow the transactions by location and property characteristics, or open Q1–Q10 to see the project's market analysis and methods.

**GitHub Pages:** [College Town Housing Market Dashboard](https://yonglisun.github.io/college-town-housing-dashboard/). Pages publishes from `main`. This Part 2 version is on the local `part2-development` branch and has not been published. The public URL may still show Part 1.

## Data and features

The dataset contains 35,442 historical sales collected in March 2026. Recorded closing dates run from March 27, 2023 through March 25, 2026. The first and last years are partial. The source describes completed sales, not live listings.

- **Market Explorer:** Combine market, closing year, exact bedrooms, price, straight-line campus distance, and basement filters. The linked map, median KPIs, city or campus comparison, and sortable table update from individual sales. Copy a link to save and share the current view.
- **Market Analysis (Q1–Q6):** Highest city median price, raw mean versus median, rank changes after price screening, university price changes from 2024 to 2025, time from listing to contract, and the aggregate property tax ratio.
- **Interactive Analysis (Q7–Q10):** Cheapest city by exact bedrooms, fastest city within a price range, monthly sales by city and year, and campus distance for a bedroom minimum and budget. Each question has its own controls.
- **Insights:** P1 explains the effect of extreme prices in Athens, GA. P2 reflects on using a coding agent and independent verification.
- The site includes light and dark themes, responsive layouts, and a Data and Methods section. The original Part 1 overview is still available.

## How the analysis works

Python converts the original CSV to `data/part2_transactions.json`, with one row per unique `listing_id`. It retains all sales, including repeated street addresses, preserves missing values, and keeps Unknown distinct from No. The browser uses native JavaScript modules to calculate medians and filter the static data. Charts use HTML/CSS and SVG, and the local Natural Earth basemap needs no external tile service. There is no backend or build step for GitHub Pages.

Market Explorer and applicable questions use eligible prices from $10,000 through $5,000,000, inclusive. Q2, the original-price ranking in Q3, and Q9 use unfiltered prices. Days on Market uses contract date minus listing date and requires both dates. Q6 divides annual tax totals by sale price totals for the same eligible transactions. The original Part 1 overview has its own $1,000 minimum for median sale price.

A separate Python verifier reads the source CSV and compares independent calculations with JavaScript. The [saved reference results](docs/part2-reference.json) include all Q1–Q6 market values and tested Q7–Q10 inputs. Chrome tests exercise the live page, including Explorer, sharing, themes, and mobile layouts. The five original dataset files are source inputs.

## Run and verify locally

From the repository root, use Python 3 and open the site via HTTP. No package installation is required for the website.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The Part 2 browser modules and JSON fetch require HTTP. To regenerate the Part 2 transaction asset or run checks:

```sh
python3 scripts/build_part2_data.py
python3 scripts/verify_part2.py
DASHBOARD_URL=http://127.0.0.1:4173 node scripts/check_part2_browser.mjs
```

The Chrome tests require Node.js 22 or later and Chrome. If no preview server is running, omit `DASHBOARD_URL` to let the test start one. See [browser verification](docs/part2-browser.md) for Chrome path configuration and [Explorer notes](docs/explorer.md) for the optional basemap regeneration command. Run `python3 scripts/build_dashboard_data.py` only when refreshing the original Part 1 summary assets.

## Data citation and development

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

Developed with a local Codex coding agent on a Mac. See the [agent log](AGENT_LOG.md) for the development and verification record.
